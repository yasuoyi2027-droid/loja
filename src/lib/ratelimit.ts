// Limite de tentativas em memória (por processo do servidor).
type Bucket = { n: number; until: number };
const g = globalThis as unknown as { __limits?: Map<string, Bucket> };
const buckets = (g.__limits ??= new Map());

function live(key: string): Bucket | null {
  const b = buckets.get(key);
  if (!b) return null;
  if (b.until <= Date.now()) { buckets.delete(key); return null; }
  return b;
}
export const blocked = (key: string, max: number) => (live(key)?.n ?? 0) >= max;
export function hit(key: string, windowMs: number) {
  const b = live(key);
  if (b) b.n++;
  else {
    if (buckets.size > 20_000) for (const [k, v] of buckets) if (v.until <= Date.now()) buckets.delete(k);
    buckets.set(key, { n: 1, until: Date.now() + windowMs });
  }
}
export const clearHits = (key: string) => void buckets.delete(key);
/** Conta a chamada e diz se ela passou do limite. */
export function tooMany(key: string, max: number, windowMs: number) {
  if (blocked(key, max)) return true;
  hit(key, windowMs);
  return false;
}

/** IP de quem chamou: o informado pelo proxy mais próximo. O começo do x-forwarded-for é escrito pelo cliente e pode ser falso. */
export function clientIp(h: Headers) {
  const real = h.get('x-real-ip')?.trim();
  const chain = (h.get('x-forwarded-for') || '').split(',').map((s) => s.trim()).filter(Boolean);
  return (real || chain[chain.length - 1] || 'local').slice(0, 60);
}
