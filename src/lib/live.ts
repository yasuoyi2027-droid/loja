// Quem está com a loja aberta agora, e em que parte. Cada aparelho manda um sinal ao trocar de tela e a cada minuto.
// O sinal usa a tabela de limites, que já guarda "chave, número e até quando vale" e já é limpa sozinha.
import { db } from './sqlite';

export const PLACES = ['loja', 'carrinho', 'checkout', 'pix'] as const;
export type Place = (typeof PLACES)[number];
export type LiveData = Record<Place, number> & { total: number };

const ALIVE = 90_000; // um sinal por minuto, com folga para internet lenta

export const isPlace = (v: unknown): v is Place => PLACES.includes(v as Place);

export async function markLive(id: string, place: Place) {
  await db.run('INSERT INTO limits (k, n, until) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET n = excluded.n, until = excluded.until', `live:${id}`, PLACES.indexOf(place), Date.now() + ALIVE);
}

export async function liveNow(): Promise<LiveData> {
  const rows = await db.all<{ n: number; c: number }>("SELECT n, COUNT(*) AS c FROM limits WHERE k >= 'live:' AND k < 'live;' AND until > ? GROUP BY n", Date.now());
  const at = (i: number) => Number(rows.find((r) => Number(r.n) === i)?.c ?? 0);
  const d = { loja: at(0), carrinho: at(1), checkout: at(2), pix: at(3) };
  return { ...d, total: d.loja + d.carrinho + d.checkout + d.pix };
}
