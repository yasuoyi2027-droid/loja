'use client';
// Avisa a loja de que este aparelho visitou e de que abriu o checkout. Uma vez por dia cada um.
import { pixelOptedOut } from './pixel';

const KEY = 'as-visita';
type Saved = { id: string; day: string; steps: string[] };
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

function read(): Saved {
  let s: Partial<Saved> = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}') ?? {}; } catch {}
  const id = /^[a-f0-9]{32}$/.test(s.id || '') ? s.id! : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  const same = s.day === today() && s.id === id;
  return { id, day: today(), steps: same && Array.isArray(s.steps) ? s.steps : [] };
}

/** Número deste aparelho, ou vazio se o cliente desligou a medição. */
export function visitorId() {
  try { return pixelOptedOut() ? '' : read().id; } catch { return ''; }
}

export async function countVisit(step: 'visit' | 'checkout') {
  try {
    if (pixelOptedOut()) return;
    const s = read();
    if (s.steps.includes(step)) return;
    localStorage.setItem(KEY, JSON.stringify(s));
    const r = await fetch('/api/visita', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, step }) });
    await r.text(); // sem ler a resposta o navegador deixa a conexão aberta
    if (r.ok) { const now = read(); localStorage.setItem(KEY, JSON.stringify({ ...now, steps: [...new Set([...now.steps, step])] })); }
  } catch { /* medir nunca atrapalha a compra */ }
}
