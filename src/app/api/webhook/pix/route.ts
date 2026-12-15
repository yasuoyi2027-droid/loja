import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { DB } from '@/lib/db';
import { confirmPayment } from '@/lib/orders';
import { blocked, clientIp, hit } from '@/lib/ratelimit';

// Aviso de pagamento do gateway: POST { orderId: "AS...", paid: true } com o cabeçalho x-signature.
export async function POST(req: Request) {
  // O segredo é OBRIGATÓRIO: sem ele qualquer pessoa poderia marcar um pedido como pago.
  const secret = (await DB.config.get()).gateway.webhookSecret;
  if (!secret) return NextResponse.json({ ok: false, error: 'webhook não configurado' }, { status: 503 });
  const key = 'wh:' + clientIp(req.headers);
  if (await blocked(key, 30)) return NextResponse.json({ ok: false, error: 'muitas tentativas' }, { status: 429 });
  const digest = (v: string) => crypto.createHash('sha256').update(v).digest();
  if (!crypto.timingSafeEqual(digest(req.headers.get('x-signature') || ''), digest(secret))) {
    await hit(key, 10 * 60_000);
    return NextResponse.json({ ok: false, error: 'assinatura inválida' }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  if (!body?.orderId) return NextResponse.json({ ok: false, error: 'falta orderId' }, { status: 400 });
  if (body.paid !== true) return NextResponse.json({ ok: true, result: 'ignored' });
  try {
    const result = await confirmPayment(String(body.orderId));
    return NextResponse.json({ ok: result !== 'not-found', result }, { status: result === 'not-found' ? 404 : 200 });
  } catch (e) {
    console.error('[webhook]', e);
    return NextResponse.json({ ok: false, error: 'erro interno' }, { status: 500 }); // o gateway tenta de novo
  }
}
