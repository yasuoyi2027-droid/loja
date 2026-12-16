// Funil da loja: quantas pessoas visitaram, abriram o checkout, geraram o pagamento e pagaram.
// Cada aparelho tem um número sorteado, sem nome, IP nem página vista. Uma linha por aparelho e por dia.
import { db } from './sqlite';

export type Visit = { day: string; id: string };
export type FunnelStep = 'visit' | 'checkout' | 'order' | 'paid';
export type FunnelData = Record<FunnelStep, number> & { from: string };

const TZ = 'America/Sao_Paulo';
const dayOf = (t: number) => new Date(t).toLocaleDateString('sv-SE', { timeZone: TZ });
const KEEP_DAYS = 120;

export const cleanVisitor = (v: unknown) => (typeof v === 'string' && /^[a-f0-9]{32}$/.test(v) ? v : '');
export const visitOf = (id: string): Visit => ({ day: dayOf(Date.now()), id });

/** Marca até onde a visita chegou. Quem chegou numa etapa passou pelas anteriores; repetir não conta de novo. */
export async function markVisit(v: Visit, step: FunnelStep) {
  const n = ['visit', 'checkout', 'order', 'paid'].indexOf(step);
  await db.run('INSERT INTO visits (day, vid, step) VALUES (?, ?, ?) ON CONFLICT(day, vid) DO UPDATE SET step = MAX(visits.step, excluded.step)', v.day, v.id, n);
}

/** Pessoas diferentes em cada etapa, em `days` dias seguidos que terminam `back` dias atrás (0 = hoje). */
export async function funnel(days: number, back = 0): Promise<FunnelData> {
  const now = Date.now();
  const from = dayOf(now - (back + days - 1) * 864e5), to = dayOf(now - back * 864e5);
  const r = await db.get<Record<FunnelStep, number>>(
    'SELECT COUNT(*) AS visit, COALESCE(SUM(s >= 1), 0) AS checkout, COALESCE(SUM(s >= 2), 0) AS "order", COALESCE(SUM(s >= 3), 0) AS paid FROM (SELECT MAX(step) AS s FROM visits WHERE day >= ? AND day <= ? GROUP BY vid)',
    from, to,
  );
  return { from, visit: Number(r?.visit ?? 0), checkout: Number(r?.checkout ?? 0), order: Number(r?.order ?? 0), paid: Number(r?.paid ?? 0) };
}
/** Primeiro dia com contagem (AAAA-MM-DD), para o painel avisar quando o período pega dias sem medição. */
export const countingSince = async () => (await db.get<{ d: string | null }>('SELECT MIN(day) AS d FROM visits'))?.d ?? null;
export const cleanVisits = () => db.run('DELETE FROM visits WHERE day < ?', dayOf(Date.now() - KEEP_DAYS * 864e5));
