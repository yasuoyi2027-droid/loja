import { NextResponse, after } from 'next/server';
import { DB, newEventId } from '@/lib/db';
import { clientIp, tooMany } from '@/lib/ratelimit';
import { isOpenReturn, KIND_LABEL } from '@/lib/returns';
import { sendEmail } from '@/lib/email';
import { mailNotice } from '@/lib/email-templates';

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

/** Pedido de troca ou devolução feito pelo cliente. Precisa do número do pedido E do e-mail usado na compra. */
export async function POST(req: Request) {
  const ip = clientIp(req.headers);
  if (await tooMany('troca:' + ip, 8, 10 * 60_000) || await tooMany('troca:*', 200, 10 * 60_000)) return bad('Muitas tentativas. Aguarde alguns minutos.', 429);
  const b = await req.json().catch(() => ({}));
  const kind = String(b.kind ?? '') as keyof typeof KIND_LABEL;
  const reason = String(b.reason ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 1000);
  if (!Object.hasOwn(KIND_LABEL, kind)) return bad('Escolha o que você precisa.');
  if (reason.length < 5) return bad('Conte o motivo em poucas palavras.');

  const order = await DB.orders.get(String(b.orderId ?? '').trim().toUpperCase().slice(0, 60));
  const email = String(b.email ?? '').trim().toLowerCase();
  if (!order || !email || order.customer.email !== email) return bad('Não encontramos um pedido com esse número e e-mail. Confira os dois.', 404);
  if (!order.payment.paidAt && !['paid', 'shipped', 'delivered'].includes(order.status)) return bad('Este pedido ainda não foi pago, então não há o que trocar ou devolver. Para cancelar, basta não pagar.');
  const now = new Date().toISOString();
  const id = newEventId();
  const r = await DB.orders.change(order.id, (o) => (o.returns ?? []).some((x) => isOpenReturn(x.status)) ? null : { returns: [...(o.returns ?? []), { id, createdAt: now, updatedAt: now, kind, reason, status: 'aberto', source: 'cliente' }] });
  if (!r?.changed) return bad('Já existe uma solicitação em andamento para este pedido. Nossa equipe vai responder no seu e-mail.', 409);
  const full = await DB.config.get();
  const cfg = full.email;
  if (cfg.notifyEmail) after(() => sendEmail(cfg.notifyEmail!, mailNotice(full, `${KIND_LABEL[kind]} solicitada: ${order.id}`, `${order.customer.name} abriu uma solicitação no pedido ${order.id}.\nMotivo: ${reason}`, '/admin/trocas')));
  return NextResponse.json({ ok: true, protocol: id.toUpperCase() });
}
