import { NextResponse, after } from 'next/server';
import QRCode from 'qrcode';
import { DB } from '@/lib/db';
import { canMakePix, livePix, syncSoft } from '@/lib/payments';
import { runJobsIfDue } from '@/lib/jobs';

export const maxDuration = 60;

// Consulta pública do pedido pela página de obrigado. Devolve só o necessário (sem dados pessoais).
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await DB.orders.get(decodeURIComponent((await params).id));
  if (!found) return NextResponse.json({ ok: false }, { status: 404 });
  after(runJobsIfDue);
  await syncSoft(found);
  const order = (await DB.orders.get(found.id))!;
  const pixCode = order.status === 'pix_pending' ? livePix(order) : '';
  return NextResponse.json({
    ok: true,
    id: order.id,
    status: order.status,
    method: order.payment.method,
    total: order.total,
    units: order.items.reduce((n, i) => n + i.qty, 0),
    // Só existe código Pix quando o gateway de pagamento realmente gerar a cobrança.
    pixCode: pixCode || null,
    pixQr: pixCode ? await QRCode.toDataURL(pixCode, { margin: 1, width: 440 }).catch(() => null) : null,
    canMakePix: canMakePix(order, await DB.config.get()),
    // cartão enviado ao banco e ainda sem resposta
    review: order.status === 'pix_pending' && order.payment.method === 'card' && order.payment.gateway === 'ironpay',
    trackingCode: order.trackingCode || null,
    delivery: order.delivery ? { name: order.delivery.name, text: order.delivery.text } : null,
  });
}
