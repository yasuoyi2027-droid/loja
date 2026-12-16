// Regras de mudança de status de pedido — usadas pelo admin e pelo webhook do gateway.
import { DB, makeTrackingCode, newEventId, type Order } from './db';
import type { OrderStatus, TrackingEvent } from './tracking';
import { markVisit } from './visits';
import { sendPurchase } from './meta-capi';
import { sendUtmify } from './utmify';
import { sendEmail, type SendResult } from './email';
import { mailCode, mailDelivered, mailMovement, mailNewSale, mailPaid, mailReceived, mailShipped, type Mail } from './email-templates';

const SYSTEM_EVENT: Partial<Record<OrderStatus, string>> = {
  paid: 'Pagamento confirmado',
  shipped: 'Objeto postado',
  delivered: 'Objeto entregue',
  canceled: 'Pedido cancelado',
};

export type EmailOutcome = 'sent' | 'failed' | 'not-configured' | 'disabled' | 'no-recipient' | 'none';

export function addEvent(order: Order, ev: Omit<TrackingEvent, 'id'>): TrackingEvent[] {
  const events = [...(order.events ?? []), { ...ev, id: newEventId() }];
  events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  return events;
}

const outcome = (r: SendResult[]): EmailOutcome => (r.every((x) => x.ok) ? 'sent' : r.some((x) => x.reason === 'no-api-key') ? 'not-configured' : 'failed');

type StatusResult = { order: Order | null; email: EmailOutcome; changed: boolean; error?: string };

/**
 * Aplica o novo status, registra a movimentação com a hora real e dispara o e-mail correspondente.
 * `only` é conferido junto com a gravação: avisos simultâneos não mudam o pedido duas vezes.
 */
export async function setOrderStatus(id: string, status: OrderStatus, opt: { only?: (o: Order) => boolean; extra?: Partial<Order> } = {}): Promise<StatusResult> {
  const gone: StatusResult = { order: null, email: 'none', changed: false, error: 'Pedido não encontrado.' };
  const before = await DB.orders.get(id);
  if (!before) return gone;
  if (before.status === status) return { order: before, email: 'none', changed: false };
  // pedidos antigos, de antes do código automático: ganham o código ao avançar
  const code = !before.trackingCode && status !== 'canceled' ? await makeTrackingCode() : '';
  const now = new Date().toISOString();
  const res = await DB.orders.change(id, (order) => {
    if (order.status === status || (opt.only && !opt.only(order))) return null;
    const patch: Partial<Order> = { status, ...opt.extra };
    if (status !== 'canceled') patch.expired = false;
    if (!order.trackingCode && code) patch.trackingCode = code;
    // marcado como enviado por engano: sai a postagem registrada e o envio automático não repete
    if (order.status === 'shipped' && status === 'paid') {
      patch.holdShip = true;
      patch.progressAt = patch.termWarned = undefined;
      patch.events = (order.events ?? []).filter((e) => !(e.source === 'system' && e.status === SYSTEM_EVENT.shipped));
    }
    const label = SYSTEM_EVENT[status];
    if (label && !(order.events ?? []).some((e) => e.status === label)) patch.events = addEvent({ ...order, ...patch }, { date: now, status: label, source: 'system' });
    if (status === 'paid' && !order.payment.paidAt) patch.payment = { ...order.payment, paidAt: now };
    return patch;
  });
  if (!res) return gone;
  const { order: updated, changed } = res;
  if (!changed) return { order: updated, email: 'none', changed };
  if (status === 'paid' && updated.visit) await markVisit(updated.visit, 'paid').catch((e) => console.error('[funil]', e));
  await Promise.all([
    status === 'paid' && sendPurchase(id).catch((e) => console.error('[meta]', e)),
    sendUtmify(id).catch((e) => console.error('[utmify]', e)),
  ]);

  const cfg = await DB.config.get();
  const tpl = cfg.email.templates;
  if (status !== 'paid' && status !== 'shipped' && status !== 'delivered') return { order: updated, email: 'none', changed };
  // voltou de enviado para pago: o cliente já tem o recibo e o código
  if (status === 'paid' && (before.status === 'shipped' || before.status === 'delivered')) return { order: updated, email: 'none', changed };
  const mails: Mail[] = [];
  if (status === 'paid') {
    if (tpl.paid) mails.push(mailPaid(updated, cfg)); // loja: recibo da compra
    if (tpl.code) mails.push(mailCode(updated, cfg)); // transportadora: código de rastreio
  } else if (status === 'shipped' && tpl.shipped) mails.push(mailShipped(updated, cfg));
  else if (status === 'delivered' && tpl.delivered) mails.push(mailDelivered(updated, cfg));
  if (!mails.length) return { order: updated, email: 'disabled', changed };

  if (!updated.customer.email) return { order: updated, email: 'no-recipient', changed };
  return { order: updated, email: outcome(await Promise.all(mails.map((m) => sendEmail(updated.customer.email, m)))), changed };
}

/** Avisa o cliente de uma movimentação nova. As etapas que mudam o pedido (pago, postado, entregue) já têm e-mail próprio. */
export async function notifyMovement(id: string, ev: TrackingEvent): Promise<EmailOutcome> {
  if (Object.values(SYSTEM_EVENT).some((s) => s!.toLowerCase() === ev.status.toLowerCase())) return 'none';
  const [order, cfg] = [await DB.orders.get(id), await DB.config.get()];
  if (!order || (order.status !== 'paid' && order.status !== 'shipped')) return 'none';
  if (!cfg.email.templates.movement) return 'disabled';
  if (!order.customer.email) return 'no-recipient';
  return outcome([await sendEmail(order.customer.email, mailMovement(order, cfg, ev))]);
}

/** E-mails de pedido novo: confirmação para o cliente e aviso para a loja. Nunca atrapalha a compra. */
export async function notifyNewOrder(order: Order) {
  const cfg = await DB.config.get();
  const { email } = cfg;
  const jobs: Promise<unknown>[] = [];
  if (email.templates.received && order.customer.email) jobs.push(sendEmail(order.customer.email, mailReceived(order, cfg)));
  if (email.templates.newSale && email.notifyEmail) jobs.push(sendEmail(email.notifyEmail, mailNewSale(order, cfg, false)));
  await Promise.allSettled(jobs);
}

// pagou depois do prazo: o pedido cancelado automaticamente volta a valer
const payable = (o: Order) => o.status === 'pix_pending' || (o.status === 'canceled' && !!o.expired);

/** Pagamento avisado pelo gateway. Reenvios do mesmo aviso não duplicam nada. */
export async function confirmPayment(id: string): Promise<'paid' | 'ignored' | 'refund' | 'not-found'> {
  let order = await DB.orders.get(id);
  if (!order) return 'not-found';
  if (payable(order)) {
    const res = await setOrderStatus(id, 'paid', { only: payable });
    if (!res.order) return 'not-found';
    if (res.changed) {
      const cfg = await DB.config.get();
      const { email } = cfg;
      if (email.templates.newSale && email.notifyEmail) await sendEmail(email.notifyEmail, mailNewSale(res.order, cfg, true));
      return 'paid';
    }
    order = res.order; // mudou enquanto isso: segue com a situação atual
  }
  if (order.status === 'canceled') {
    // pagou um pedido que a loja cancelou: o dinheiro precisa voltar, então vira pendência em Trocas
    const now = new Date().toISOString();
    await DB.orders.change(id, (o) => o.payment.paidAt ? null : {
      payment: { ...o.payment, paidAt: now },
      returns: [...(o.returns ?? []), { id: newEventId(), createdAt: now, updatedAt: now, kind: 'devolucao', status: 'aprovado', source: 'loja', refund: o.total, reason: 'Pagamento recebido depois do cancelamento. Devolver o valor ao cliente.' }],
    });
    return 'refund';
  }
  return 'ignored';
}
