// Acesso ao painel: senha + código do autenticador, sessões guardadas no servidor e registro de atividade.
import { cookies, headers } from 'next/headers';
import crypto from 'node:crypto';
import { db, kvGet, kvSet, tx } from './sqlite';
import { checkTotp, newTotpSecret, otpauthUrl } from './totp';
import { clearHits, clientIp, hit, unhit } from './ratelimit';
import { alertOwner, deviceOf } from './telegram';

const COOKIE = 'as_admin';
const MAX_AGE = 60 * 60 * 8; // 8h
const IS_PROD = process.env.NODE_ENV === 'production';
const WINDOW = 10 * 60_000;
export const MIN_PASSWORD = 10;

type Security = {
  pw?: { salt: string; hash: string; changedAt: number };
  totp?: { secret: string; lastStep: number; enabledAt: number };
  pending?: { secret: string; at: number };
  recovery?: string[]; // hashes dos códigos de recuperação ainda não usados
};
const load = async (): Promise<Security> => (await kvGet<Security>('security')) ?? {};
const store = (s: Security) => kvSet('security', s);
/** Lê e grava na mesma transação, para duas telas abertas não desfazerem uma a outra. */
const edit = (fn: (s: Security) => Security) => tx(async () => store(fn(await load())));

const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
const scrypt = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('hex');
const same = (a: string, b: string) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

const WEAK = ['admin123', 'senha12345', '1234567890', '0123456789', 'password12', 'achadinhoshow'];
export function passwordProblem(pw: string): string | null {
  if (pw.length < MIN_PASSWORD) return `Use pelo menos ${MIN_PASSWORD} caracteres.`;
  if (pw.length > 200) return 'A senha é longa demais.';
  if (WEAK.includes(pw.toLowerCase()) || /^(.)\1+$/.test(pw)) return 'Esta senha é fácil de adivinhar. Escolha outra.';
  return null;
}

// Senha: a trocada no painel tem prioridade; senão ADMIN_PASSWORD. "admin123" só existe em desenvolvimento.
function envPassword(): string | null {
  const p = process.env.ADMIN_PASSWORD;
  if (IS_PROD) return p && !passwordProblem(p) ? p : null;
  return p || 'admin123';
}
export const hasUsablePassword = async () => !!envPassword() || !!(await load()).pw;
const ownPassword = (s: Security) => !!s.pw || (!!process.env.ADMIN_PASSWORD && !passwordProblem(process.env.ADMIN_PASSWORD));

async function passwordOk(pw: string) {
  const s = await load();
  if (s.pw) return same(scrypt(pw, s.pw.salt), s.pw.hash);
  const env = envPassword();
  return !!env && same(pw, env);
}

/* ───────────── Registro de atividade ───────────── */

/** Ações no painel que o dono recebe no Telegram. */
const SENSITIVE: Record<string, string> = {
  secret: '🔑 Chave alterada no painel', password: '🔑 Senha do painel trocada', 'totp-off': '🔑 Autenticador desligado',
  'recovery-used': '🔑 Entraram com código de recuperação', 'backup-download': '🔑 Cópia de segurança baixada',
};

export async function audit(kind: string, detail = '', ip = '') {
  const last = await db.get<{ id: number; at: number; kind: string; detail: string; ip: string }>('SELECT id, at, kind, detail, ip FROM audit ORDER BY id DESC LIMIT 1');
  // repetição em sequência vira contador, para tentativas em massa não apagarem o histórico
  if (last && last.kind === kind && last.detail === detail && last.ip === ip && Date.now() - last.at < 30 * 60_000) {
    await db.run('UPDATE audit SET n = n + 1, at = ? WHERE id = ?', Date.now(), last.id);
  } else {
    await db.run('INSERT INTO audit (at, kind, detail, ip) VALUES (?, ?, ?, ?)', Date.now(), kind, detail.slice(0, 200), ip);
    await db.run('DELETE FROM audit WHERE id <= (SELECT MAX(id) FROM audit) - 1000');
  }
  const title = SENSITIVE[kind];
  if (title) alertOwner({ kind: 'login', key: `${kind}:${detail}`.slice(0, 80), title, lines: [detail, 'Se não foi você, troque a senha do painel agora.', `IP ${ip}`] });
}
export async function auditHere(kind: string, detail = '') { await audit(kind, detail, clientIp(await headers())); }
export const auditList = (limit = 60) => db.all('SELECT id, at, kind, detail, ip, n FROM audit ORDER BY id DESC LIMIT ?', limit);

/* ───────────── Conferência de senha e código ───────────── */

export type Check = { ok: true } | { ok: false; status: number; error: string; need?: 'code' };
const LOCKED: Check = { ok: false, status: 429, error: 'Muitas tentativas. Aguarde 10 minutos.' };

async function knownIp(ip: string) {
  return !!(await db.get("SELECT 1 AS x FROM audit WHERE kind = 'login' AND ip = ? AND at > ? LIMIT 1", ip, Date.now() - 30 * 86_400_000));
}

/** Confere senha e, se ligado, o código do autenticador (ou um de recuperação). Conta as falhas por IP e no total. */
export async function verify(password: string, code: string, ip: string): Promise<Check> {
  const byIp = 'pw:' + ip;
  // conta antes de conferir: cem tentativas ao mesmo tempo também esbarram no limite
  if (await hit(byIp, WINDOW) > 8) return LOCKED;
  // limite geral: trocar de IP não dá tentativas infinitas. Quem já entrou deste IP não é afetado.
  if (await hit('pw:*', WINDOW) > 40 && !(await knownIp(ip))) return LOCKED;
  if (password.length > 500 || !(await passwordOk(password))) {
    await audit('login-fail', 'senha incorreta', ip);
    return { ok: false, status: 401, error: 'Senha incorreta.' };
  }
  await unhit(byIp);
  await unhit('pw:*');
  if ((await load()).totp) {
    const c = code.trim().toUpperCase().replace(/[\s-]/g, '');
    if (!c) return { ok: false, status: 401, need: 'code', error: 'Digite o código do aplicativo autenticador.' };
    // só chega aqui quem acertou a senha: o limite vale para todos os IPs juntos
    if (await hit('code:*', WINDOW) > 8) return LOCKED;
    // conferir e marcar como usado numa transação: o mesmo código não entra duas vezes
    const used = await tx(async () => {
      const s = await load();
      if (!s.totp) return { ok: true, left: -1 };
      const step = checkTotp(s.totp.secret, c, s.totp.lastStep);
      if (step !== null) { await store({ ...s, totp: { ...s.totp, lastStep: step } }); return { ok: true, left: -1 }; }
      const recovery = s.recovery ?? [];
      const rest = recovery.filter((x) => x !== sha(c));
      if (rest.length === recovery.length) return { ok: false, left: -1 };
      await store({ ...s, recovery: rest });
      return { ok: true, left: rest.length };
    });
    if (!used.ok) {
      await audit('login-fail', 'código incorreto', ip);
      return { ok: false, status: 401, need: 'code', error: 'Código incorreto ou vencido. Use o que está aparecendo agora no aplicativo.' };
    }
    if (used.left >= 0) await audit('recovery-used', `${used.left} códigos restantes`, ip);
    await clearHits('code:*');
  }
  await clearHits(byIp);
  return { ok: true };
}

/* ───────────── Sessões ───────────── */

async function token() { return (await cookies()).get(COOKIE)?.value || ''; }

export async function login(password: string, code: string): Promise<Check> {
  const h = await headers();
  const ip = clientIp(h);
  const res = await verify(password, code, ip);
  const from = [`IP ${ip}`, `Aparelho: ${deviceOf(h.get('user-agent') || '')}`];
  if (!res.ok) {
    if (res.status === 429) alertOwner({ kind: 'login', key: 'bloqueio', title: '🔴 Entrada no painel bloqueada', lines: ['Muitas tentativas seguidas. Bloqueado por 10 minutos.', ...from] });
    else if (!res.need) alertOwner({ kind: 'login', key: 'senha', title: '⚠️ Tentativa de entrar no painel', lines: ['Senha errada.', ...from] });
    else if (code.trim()) alertOwner({ kind: 'login', key: 'codigo', title: '🔴 Senha certa, código errado', lines: ['Se não foi você, troque a senha do painel agora.', ...from] });
    return res;
  }
  alertOwner({ kind: 'login', key: 'entrou:' + ip, minutes: 1, title: '🔓 Entraram no painel', lines: ['Se não foi você, troque a senha e desconecte os aparelhos em Segurança.', ...from] });
  const t = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  await db.run('DELETE FROM sessions WHERE expires_at < ?', now);
  await db.run('INSERT INTO sessions (hash, created_at, expires_at, last_seen, ip, ua) VALUES (?, ?, ?, ?, ?, ?)', sha(t), now, now + MAX_AGE * 1000, now, ip, (h.get('user-agent') || '').slice(0, 300));
  (await cookies()).set(COOKIE, t, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE, secure: IS_PROD });
  await audit('login', '', ip);
  return { ok: true };
}

export async function logout() {
  const t = await token();
  if (t && await db.run('DELETE FROM sessions WHERE hash = ?', sha(t))) await auditHere('logout');
  (await cookies()).delete(COOKIE);
}

/** Sessão válida? Usar SEMPRE com await: sem ele a conferência nunca barra ninguém. */
export async function isAdmin(): Promise<boolean> {
  const t = await token();
  if (!t) return false;
  const h = await headers();
  // chamada disparada por outro site usando o cookie do lojista
  if (h.get('sec-fetch-site') === 'cross-site' && h.get('sec-fetch-mode') !== 'navigate') return false;
  const hash = sha(t);
  const s = await db.get<{ expires_at: number; last_seen: number }>('SELECT expires_at, last_seen FROM sessions WHERE hash = ?', hash);
  const now = Date.now();
  if (!s || s.expires_at < now) return false;
  if (now - s.last_seen > 60_000) await db.run('UPDATE sessions SET last_seen = ? WHERE hash = ?', now, hash);
  return true;
}

export async function sessionList() {
  const mine = sha(await token());
  const rows = await db.all<{ hash: string; created_at: number; last_seen: number; ip: string; ua: string }>('SELECT hash, created_at, last_seen, ip, ua FROM sessions WHERE expires_at > ? ORDER BY last_seen DESC', Date.now());
  return rows.map((r) => ({ id: r.hash.slice(0, 16), createdAt: r.created_at, lastSeen: r.last_seen, ip: r.ip, ua: r.ua, current: r.hash === mine }));
}
export async function endSession(id: string) {
  return db.run('DELETE FROM sessions WHERE substr(hash, 1, 16) = ? AND hash <> ?', id, sha(await token()));
}
export async function endOtherSessions() {
  return db.run('DELETE FROM sessions WHERE hash <> ?', sha(await token()));
}

/* ───────────── Autenticador e senha ───────────── */

export async function securityStatus() {
  const s = await load();
  return { totp: !!s.totp, totpSince: s.totp?.enabledAt ?? null, recoveryLeft: s.recovery?.length ?? 0, ownPassword: ownPassword(s), passwordChangedAt: s.pw?.changedAt ?? null };
}
export async function startTotp(issuer: string) {
  const secret = newTotpSecret();
  await edit((s) => ({ ...s, pending: { secret, at: Date.now() } }));
  return { secret, url: otpauthUrl(secret, issuer) };
}
function newRecovery() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => A[crypto.randomInt(A.length)]).join(''));
  return { hashes: codes.map(sha), shown: codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`) };
}
export const confirmTotp = (code: string): Promise<string[] | null> => tx(async () => {
  const s = await load();
  if (!s.pending || Date.now() - s.pending.at > 15 * 60_000) return null;
  const step = checkTotp(s.pending.secret, code.replace(/\s/g, ''));
  if (step === null) return null;
  const r = newRecovery();
  await store({ ...s, pending: undefined, totp: { secret: s.pending.secret, lastStep: step, enabledAt: Date.now() }, recovery: r.hashes });
  return r.shown;
});
export const disableTotp = () => edit((s) => ({ ...s, totp: undefined, recovery: undefined, pending: undefined }));
export async function renewRecovery() { const r = newRecovery(); await edit((s) => ({ ...s, recovery: r.hashes })); return r.shown; }
export async function setPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = scrypt(pw, salt);
  await edit((s) => ({ ...s, pw: { salt, hash, changedAt: Date.now() } }));
}
