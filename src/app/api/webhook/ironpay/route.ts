import { NextResponse } from 'next/server';
import { DB } from '@/lib/db';
import { syncPayment } from '@/lib/payments';
import { tooMany } from '@/lib/ratelimit';

export const maxDuration = 60;

// Aviso da IronPay. Não vem assinado, então o conteúdo é ignorado: a loja consulta a cobrança na própria IronPay.
export async function POST(req: Request) {
  const id = new URL(req.url).searchParams.get('pedido') || '';
  const order = id ? await DB.orders.get(id) : undefined;
  if (!order?.payment.txHash) return NextResponse.json({ ok: false }, { status: 404 });
  if (await tooMany('iron:' + id, 30, 60_000)) return NextResponse.json({ ok: false }, { status: 429 });
  try {
    await syncPayment(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 }); // a IronPay pode avisar de novo; a loja também confere sozinha
  }
}
