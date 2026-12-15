// Código de 6 dígitos do aplicativo autenticador (TOTP, RFC 6238: SHA-1, 30 segundos).
import crypto from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newTotpSecret(bytes = 20) {
  const buf = crypto.randomBytes(bytes);
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  return (bits.match(/.{5}/g) ?? []).map((x) => B32[parseInt(x, 2)]).join('');
}

function decode(secret: string) {
  let bits = '';
  for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((x) => parseInt(x, 2)));
}

export function totpAt(secret: string, step: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export const currentStep = () => Math.floor(Date.now() / 30_000);

/** Devolve o passo de tempo do código aceito, ou null. Tolera 30 s de diferença e não aceita o mesmo código duas vezes. */
export function checkTotp(secret: string, code: string, lastStep = 0): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = currentStep();
  for (const s of [now, now - 1, now + 1]) {
    if (s > lastStep && crypto.timingSafeEqual(Buffer.from(totpAt(secret, s)), Buffer.from(code))) return s;
  }
  return null;
}

export const otpauthUrl = (secret: string, issuer: string, account = 'admin') =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
