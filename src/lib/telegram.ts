// Avisos ao dono da loja pelo Telegram (bot criado no BotFather): Pix que falhou, entradas no painel e erros do site.
// Regra: nada aqui pode atrasar nem derrubar a loja. O envio sai depois da resposta ao cliente e nunca lança erro.
import { after } from 'next/server';
import { DB, type Config } from './db';
import { hit } from './ratelimit';

export type AlertKind = 'pix' | 'login' | 'site';
type Alerts = Config['alerts'];

const BASE = () => (process.env.TELEGRAM_BASE_URL || 'https://api.telegram.org').replace(/\/+$/, '');
const g = globalThis as unknown as { __tgLast?: { alerts: Alerts; store: string }; __tgSeen?: Map<string, number> };

/** O endereço leva o token do bot: nunca registrar nem devolver a URL ou o erro de conexão. */
async function call(token: string, method: string, body: object = {}): Promise<{ ok: boolean; result?: any; error?: string }> {
  try {
    const r = await fetch(`${BASE()}/bot${token}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000),
    });
    const j = await r.json().catch(() => null);
    if (j?.ok) return { ok: true, result: j.result };
    if (r.status === 401 || r.status === 404) return { ok: false, error: 'O Telegram não reconheceu o token. Copie de novo no BotFather.' };
    if (r.status === 403) return { ok: false, error: 'O bot não pode te escrever: abra a conversa com ele no Telegram e toque em Iniciar.' };
    if (r.status === 409) return { ok: false, error: 'Este bot já está em uso em outro sistema. Crie um bot só para esta loja no BotFather.' };
    return { ok: false, error: `O Telegram recusou${j?.description ? `: ${String(j.description).slice(0, 150)}` : ` (HTTP ${r.status}).`}` };
  } catch {
    return { ok: false, error: 'O Telegram não respondeu. Tente de novo.' };
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Mensagem de erro pode trazer dado de cliente ou chave: tira e-mail, CPF, telefone e códigos longos. */
const scrub = (s: string) => s
  .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g, '[e-mail]')
  .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b|\b\d{10,}\b/g, '[número]')
  .replace(/\b(?=[\w-]*\d)[\w-]{32,}\b/g, '[código]')
  .slice(0, 500);

const nowText = () => new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const layout = (store: string, title: string, lines: string[]) => [`<b>${esc(title)}</b>`, ...lines.filter(Boolean).map((l) => esc(scrub(l))), `<i>${esc(store)} · ${nowText()}</i>`].join('\n');
const say = (a: Alerts, html: string) => call(a.telegramToken || '', 'sendMessage', { chat_id: a.telegramChat, text: html, parse_mode: 'HTML', disable_web_page_preview: true });

/** Avisa na 1ª vez (ou na `min`-ésima) e depois só em marcos: erro repetido vira contagem, não enxurrada. */
const due = (n: number, min: number) => n === min || (n > min && [5, 20, 100, 500, 2000].includes(n));

async function count(key: string, ms: number) {
  try { return await hit('tg:' + key, ms); } catch {
    // banco fora do ar: conta na memória, para ainda conseguir avisar justamente disso
    const seen = (g.__tgSeen ??= new Map());
    const slot = `${key}:${Math.floor(Date.now() / ms)}`;
    if (seen.size > 200) seen.clear();
    seen.set(slot, (seen.get(slot) ?? 0) + 1);
    return seen.get(slot)!;
  }
}

type Alert = { kind: AlertKind; key: string; title: string; lines?: string[]; min?: number; minutes?: number };

/** Envia agora, esperando terminar. Nunca lança erro. Fora dos casos especiais, use alertOwner. */
export async function deliverAlert({ kind, key, title, lines = [], min = 1, minutes = 10 }: Alert) {
  try {
    const seen = await DB.config.get().then((c) => (g.__tgLast = { alerts: c.alerts, store: c.store.name })).catch(() => g.__tgLast);
    const a = seen?.alerts;
    if (!a?.telegramToken || !a.telegramChat || !a[kind]) return;
    const n = await count(key, minutes * 60_000);
    if (!due(n, min) || await count('*', 60_000) > 15) return;
    await say(a, layout(seen!.store, title, [...lines, n > 1 ? `Já aconteceu ${n} vezes em ${minutes} minutos.` : '']));
  } catch {}
}

/** Avisa o dono sem segurar quem chamou: dentro de uma requisição, sai depois da resposta. */
export function alertOwner(a: Alert) {
  try { after(() => deliverAlert(a)); } catch { void deliverAlert(a); }
}

export const deviceOf = (ua: string) => {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Aparelho desconhecido';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return br ? `${os}, ${br}` : os;
};

/* ───────────── Painel ───────────── */

export type Chat = { id: string; name: string };
export async function botInfo(token: string) {
  const r = await call(token, 'getMe');
  return r.ok ? { ok: true as const, username: String(r.result?.username ?? '') } : { ok: false as const, error: r.error! };
}
/** Quem já falou com o bot, do mais recente para o mais antigo. */
export async function findChats(token: string) {
  const r = await call(token, 'getUpdates', { limit: 100, allowed_updates: ['message', 'my_chat_member', 'channel_post'] });
  if (!r.ok) return { ok: false as const, error: r.error! };
  const chats = new Map<string, Chat>();
  for (const u of [...(Array.isArray(r.result) ? r.result : [])].reverse()) {
    const c = (u.message ?? u.my_chat_member ?? u.channel_post)?.chat;
    if (!c?.id || chats.has(String(c.id))) continue;
    chats.set(String(c.id), { id: String(c.id), name: String(c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || c.id).slice(0, 80) });
  }
  return { ok: true as const, chats: [...chats.values()].slice(0, 10) };
}
export const sendTest = (c: Config, title: string, lines: string[]) => say(c.alerts, layout(c.store.name, title, lines));
