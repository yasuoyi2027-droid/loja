// Acesso ao painel: senha + código do autenticador, sessões guardadas no servidor e registro de atividade.
import { cookies, headers } from 'next/headers';
import crypto from 'node:crypto';
import { kvGet, kvSet, sql } from './sqlite';
import { checkTotp, newTotpSecret, otpauthUrl } from './totp';
import { blocked, clearHits, clientIp, hit } from './ratelimit';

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
const load = (): Security => kvGet<Security>('security') ?? {};
const store = (s: Security) => kvSet('security', s);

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
export const hasUsablePassword = () => !!load().pw || !!envPassword();
export const hasOwnPassword = () => !!load().pw || (!!process.env.ADMIN_PASSWORD && !passwordProblem(process.env.ADMIN_PASSWORD));

function passwordOk(pw: string) {
  const s = load();
  if (s.pw) return same(scrypt(pw, s.pw.salt), s.pw.hash);
  const env = envPassword();
  return !!env && same(pw, env);
}

/* ───────────── Registro de atividade ───────────── */

export function audit(kind: string, detail = '', ip = '') {
  const db = sql();
  const last = db.prepare('SELECT id, at, kind, detail, ip FROM audit ORDER BY id DESC LIMIT 1').get() as { id: number; at: number; kind: string; detail: string; ip: string } | undefined;
  // repetição em sequência vira contador, para tentativas em massa não apagarem o histórico
  if (last && last.kind === kind && last.detail === detail && last.ip === ip && Date.now() - last.at < 30 * 60_000) {
    db.prepare('UPDATE audit SET n = n + 1, at = ? WHERE id = ?').run(Date.now(), last.id);
  } else {
    db.prepare('INSERT INTO audit (at, kind, detail, ip) VALUES (?, ?, ?, ?)').run(Date.now(), kind, detail.slice(0, 200), ip);
    db.prepare('DELETE FROM audit WHERE id <= (SELECT MAX(id) FROM audit) - 1000').run();
  }
}
export async function auditHere(kind: string, detail = '') { audit(kind, detail, clientIp(await headers())); }
export const auditList = (limit = 60) => sql().prepare('SELECT id, at, kind, detail, ip, n FROM audit ORDER BY id DESC LIMIT ?').all(limit);

/* ───────────── Conferência de senha e código ───────────── */

export type Check = { ok: true } | { ok: false; status: number; error: string; need?: 'code' };
const LOCKED: Check = { ok: false, status: 429, error: 'Muitas tentativas. Aguarde 10 minutos.' };

function knownIp(ip: string) {
  return !!sql().prepare("SELECT 1 FROM audit WHERE kind = 'login' AND ip = ? AND at > ? LIMIT 1").get(ip, Date.now() - 30 * 86_400_000);
}

/** Confere senha e, se ligado, o código do autenticador (ou um de recuperação). Conta as falhas por IP e no total. */
export function verify(password: string, code: string, ip: string): Check {
  const byIp = 'pw:' + ip;
  if (blocked(byIp, 8)) return LOCKED;
  // limite geral: trocar de IP não dá tentativas infinitas. Quem já entrou deste IP não é afetado.
  if (blocked('pw:*', 40) && !knownIp(ip)) return LOCKED;
  if (password.length > 500 || !passwordOk(password)) {
    hit(byIp, WINDOW);
    hit('pw:*', WINDOW);
    audit('login-fail', 'senha incorreta', ip);
    return { ok: false, status: 401, error: 'Senha incorreta.' };
  }
  const s = load();
  if (s.totp) {
    const c = code.trim().toUpperCase().replace(/[\s-]/g, '');
    if (!c) return { ok: false, status: 401, need: 'code', error: 'Digite o código do aplicativo autenticador.' };
    // só chega aqui quem acertou a senha: o limite vale para todos os IPs juntos
    if (blocked('code:*', 8)) return LOCKED;
    const step = checkTotp(s.totp.secret, c, s.totp.lastStep);
    const rec = step === null ? (s.recovery ?? []).indexOf(sha(c)) : -1;
    if (step !== null) { s.totp.lastStep = step; store(s); }
    else if (rec >= 0) { s.recovery!.splice(rec, 1); store(s); audit('recovery-used', `${s.recovery!.length} códigos restantes`, ip); }
    else {
      hit('code:*', WINDOW);
      audit('login-fail', 'código incorreto', ip);
      return { ok: false, status: 401, need: 'code', error: 'Código incorreto ou vencido. Use o que está aparecendo agora no aplicativo.' };
    }
    clearHits('code:*');
  }
  clearHits(byIp);
  return { ok: true };
}

/* ───────────── Sessões ───────────── */

async function token() { return (await cookies()).get(COOKIE)?.value || ''; }

export async function login(password: string, code: string): Promise<Check> {
  const h = await headers();
  const ip = clientIp(h);
  const res = verify(password, code, ip);
  if (!res.ok) return res;
  const t = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const db = sql();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO sessions (hash, created_at, expires_at, last_seen, ip, ua) VALUES (?, ?, ?, ?, ?, ?)').run(sha(t), now, now + MAX_AGE * 1000, now, ip, (h.get('user-agent') || '').slice(0, 300));
  (await cookies()).set(COOKIE, t, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE, secure: IS_PROD });
  audit('login', '', ip);
  return { ok: true };
}

export async function logout() {
  const t = await token();
  if (t && sql().prepare('DELETE FROM sessions WHERE hash = ?').run(sha(t)).changes) await auditHere('logout');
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
  const s = sql().prepare('SELECT expires_at, last_seen FROM sessions WHERE hash = ?').get(hash) as { expires_at: number; last_seen: number } | undefined;
  const now = Date.now();
  if (!s || s.expires_at < now) return false;
  if (now - s.last_seen > 60_000) sql().prepare('UPDATE sessions SET last_seen = ? WHERE hash = ?').run(now, hash);
  return true;
}

export async function sessionList() {
  const mine = sha(await token());
  const rows = sql().prepare('SELECT hash, created_at, last_seen, ip, ua FROM sessions WHERE expires_at > ? ORDER BY last_seen DESC').all(Date.now()) as { hash: string; created_at: number; last_seen: number; ip: string; ua: string }[];
  return rows.map((r) => ({ id: r.hash.slice(0, 16), createdAt: r.created_at, lastSeen: r.last_seen, ip: r.ip, ua: r.ua, current: r.hash === mine }));
}
export async function endSession(id: string) {
  return sql().prepare('DELETE FROM sessions WHERE substr(hash, 1, 16) = ? AND hash <> ?').run(id, sha(await token())).changes;
}
export async function endOtherSessions() {
  return sql().prepare('DELETE FROM sessions WHERE hash <> ?').run(sha(await token())).changes;
}

/* ───────────── Autenticador e senha ───────────── */

export function securityStatus() {
  const s = load();
  return { totp: !!s.totp, totpSince: s.totp?.enabledAt ?? null, recoveryLeft: s.recovery?.length ?? 0, ownPassword: hasOwnPassword(), passwordChangedAt: s.pw?.changedAt ?? null };
}
export function startTotp(issuer: string) {
  const secret = newTotpSecret();
  store({ ...load(), pending: { secret, at: Date.now() } });
  return { secret, url: otpauthUrl(secret, issuer) };
}
function newRecovery() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => A[crypto.randomInt(A.length)]).join(''));
  return { hashes: codes.map(sha), shown: codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`) };
}
export function confirmTotp(code: string): string[] | null {
  const s = load();
  if (!s.pending || Date.now() - s.pending.at > 15 * 60_000) return null;
  const step = checkTotp(s.pending.secret, code.replace(/\s/g, ''));
  if (step === null) return null;
  const r = newRecovery();
  store({ ...s, pending: undefined, totp: { secret: s.pending.secret, lastStep: step, enabledAt: Date.now() }, recovery: r.hashes });
  return r.shown;
}
export function disableTotp() { store({ ...load(), totp: undefined, recovery: undefined, pending: undefined }); }
export function renewRecovery() { const r = newRecovery(); store({ ...load(), recovery: r.hashes }); return r.shown; }
export function setPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  store({ ...load(), pw: { salt, hash: scrypt(pw, salt), changedAt: Date.now() } });
}
