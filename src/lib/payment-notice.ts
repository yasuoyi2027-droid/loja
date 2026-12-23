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

/** Aviso da AtomicfyPag: o pedido vem no endereço da cobrança ou, se o webhook foi cadastrado no painel dela, na referência.
 * Ela avisa também quando a cobrança é criada, antes de a loja registrar o código: nesse caso não há nada a fazer. */
export async function atomicfyNotice(req: Request) {
  const direct = new URL(req.url).searchParams.get('pedido');
  const body = direct ? null : await req.json().catch(() => null);
  const res = await paymentNotice(direct || String(body?.data?.externalRef ?? '').slice(0, 120).split('-')[0]);
  return res.status === 404 ? NextResponse.json({ ok: true, result: 'ignored' }) : res;
}

/** Aviso da Fruitfy: o webhook é cadastrado no painel dela e traz o UUID do pedido (order.id/uuid), não o número da loja.
 * Acho o pedido da loja pela cobrança (txHash) e confirmo consultando a API — o conteúdo do aviso não é confiável. */
export async function fruitfyNotice(req: Request) {
  const direct = new URL(req.url).searchParams.get('pedido');
  if (direct) return paymentNotice(direct);
  const body = await req.json().catch(() => null);
  const order = body?.order ?? {};
  const uuids = [order.uuid, order.id, body?.order_uuid, body?.uuid]
    .filter((v) => typeof v === 'string' && /^[0-9a-f-]{20,40}$/i.test(v)) as string[];
  if (uuids.length) {
    const pending = await DB.orders.byStatus('pix_pending');
    const mine = pending.find((o) => o.payment.gateway === 'fruitfy' && uuids.includes(o.payment.txHash ?? '')
      || (o.payment.txOld ?? []).some((h) => uuids.includes(h.replace(/^fruitfy:/, ''))));
    if (mine) return paymentNotice(mine.id);
  }
  // teste do painel ou venda que não é da loja: recebido, sem nada a fazer
  return NextResponse.json({ ok: true, result: 'ignored' });
}
