// Limite de tentativas. Fica no banco porque, na Vercel, cada chamada pode cair num servidor diferente.
import { db } from './sqlite';

/** Conta uma tentativa e devolve quantas já foram feitas na janela. Contar e conferir numa tacada só impede driblar o limite com chamadas simultâneas. */
export async function hit(key: string, windowMs: number): Promise<number> {
  const now = Date.now();
  const r = await db.get<{ n: number }>(
    'INSERT INTO limits (k, n, until) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN limits.until <= ? THEN 1 ELSE limits.n + 1 END, until = CASE WHEN limits.until <= ? THEN excluded.until ELSE limits.until END RETURNING n',
    key, now + windowMs, now, now,
  );
  return Number(r?.n ?? 1);
}
export async function blocked(key: string, max: number) {
  const r = await db.get<{ n: number }>('SELECT n FROM limits WHERE k = ? AND until > ?', key, Date.now());
  return Number(r?.n ?? 0) >= max;
}
/** Desfaz uma contagem (a tentativa deu certo). */
export const unhit = (key: string) => db.run('UPDATE limits SET n = MAX(0, n - 1) WHERE k = ?', key);
export const clearHits = (key: string) => db.run('DELETE FROM limits WHERE k = ?', key);
/** Conta a chamada e diz se ela passou do limite. */
export const tooMany = async (key: string, max: number, windowMs: number) => (await hit(key, windowMs)) > max;

export async function cleanLimits() {
  const now = Date.now();
  await db.run('DELETE FROM limits WHERE until < ?', now);
  await db.run('DELETE FROM locks WHERE until < ?', now - 3_600_000);
}

/** IP de quem chamou: o informado pelo proxy mais próximo. O começo do x-forwarded-for é escrito pelo cliente e pode ser falso. */
export function clientIp(h: Headers) {
  const real = h.get('x-real-ip')?.trim();
  const chain = (h.get('x-forwarded-for') || '').split(',').map((s) => s.trim()).filter(Boolean);
  return (real || chain[chain.length - 1] || 'local').slice(0, 60);
}
