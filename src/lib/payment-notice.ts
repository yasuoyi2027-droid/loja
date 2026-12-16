import { NextResponse } from 'next/server';
import { DB } from './db';
import { syncPayment } from './payments';
import { tooMany } from './ratelimit';

/** Aviso do gateway. Não vem assinado, então o conteúdo é ignorado: a loja consulta a cobrança no próprio gateway. */
export async function paymentNotice(id: string) {
  const order = id ? await DB.orders.get(id) : undefined;
  if (!order?.payment.txHash) return NextResponse.json({ ok: false }, { status: 404 });
  if (await tooMany('iron:' + id, 30, 60_000)) return NextResponse.json({ ok: false }, { status: 429 });
  try {
    await syncPayment(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 }); // o gateway pode avisar de novo; a loja também confere sozinha
  }
}

/** Aviso da Paradise: o pedido vem no endereço ou, quando o webhook foi cadastrado no painel dela, na referência da cobrança. */
export async function paradiseNotice(req: Request) {
  const id = new URL(req.url).searchParams.get('pedido');
  if (id) return paymentNotice(id);
  const body = await req.json().catch(() => null);
  const res = await paymentNotice(String(body?.external_id ?? body?.store_reference ?? '').slice(0, 120).split('-')[0]);
  // teste do painel ou venda que não é da loja: recebido, sem nada a fazer
  return res.status === 404 ? NextResponse.json({ ok: true, result: 'ignored' }) : res;
}
