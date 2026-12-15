// Porta de entrada do sistema de entregas do lojista: Authorization: Bearer <chave gerada no painel>.
import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { DB } from './db';
import { blocked, clientIp, hit, tooMany } from './ratelimit';

export const hashKey = (k: string) => crypto.createHash('sha256').update(k).digest('hex');
export const newInboundKey = () => 'rn_' + crypto.randomBytes(30).toString('base64url');

/** null = autorizado; senão a resposta de erro pronta. */
export async function denyIntegration(req: Request): Promise<NextResponse | null> {
  const err = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });
  const saved = (await DB.config.get()).carrier.inboundKeyHash;
  if (!saved) return err('Integração desligada. Gere uma chave em Transportadora, no painel.', 503);
  const ip = clientIp(req.headers);
  if (await blocked('int:' + ip, 20)) return err('Muitas tentativas com chave inválida.', 429);
  const key = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!key || !crypto.timingSafeEqual(Buffer.from(hashKey(key)), Buffer.from(saved))) {
    await hit('int:' + ip, 10 * 60_000);
    return err('Chave inválida.', 401);
  }
  if (await tooMany('int-ok', 600, 60_000)) return err('Limite de 600 chamadas por minuto.', 429);
  return null;
}
