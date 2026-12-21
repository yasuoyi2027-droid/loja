import { NextResponse, after } from 'next/server';
import { DB } from '@/lib/db';
import { canMakePix, livePix, makePix } from '@/lib/payments';
import { publicOrigin } from '@/lib/origin';
import { clientIp, tooMany } from '@/lib/ratelimit';
import { sendPurchase } from '@/lib/meta-capi';

export const maxDuration = 60;

// Gera (ou gera de novo, se venceu) o Pix de um pedido em aberto.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const order = await DB.orders.get(decodeURIComponent((await params).id));
  if (!order) return NextResponse.json({ ok: false, error: 'Pedido não encontrado.' }, { status: 404 });
  if (!canMakePix(order, await DB.config.get())) return NextResponse.json({ ok: true });
  if (await tooMany('pix:' + order.id, 5, 10 * 60_000) || await tooMany('pix-ip:' + clientIp(req.headers), 15, 10 * 60_000)) {
    return NextResponse.json({ ok: false, error: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 });
  }
  await makePix(order.id, await publicOrigin()).catch(() => {});
  after(() => sendPurchase(order.id).catch((e) => console.error('[meta]', e))); // conta uma vez por pedido, mesmo gerando o Pix de novo
  const now = (await DB.orders.get(order.id))!;
  if (now.status === 'pix_pending' && !livePix(now)) return NextResponse.json({ ok: false, error: 'Não foi possível gerar o Pix agora. Tente de novo em instantes.' }, { status: 502 });
  return NextResponse.json({ ok: true });
}
