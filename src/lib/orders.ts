// Regras de mudança de status de pedido — usadas pelo admin e pelo webhook do gateway.
import { DB, makeTrackingCode, newEventId, type Order } from './db';
import type { OrderStatus, TrackingEvent } from './tracking';
import { sendEmail, tplDelivered, tplNewSale, tplPaid, tplReceived, tplShipped } from './email';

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
    const label = SYSTEM_EVENT[status];
    if (label && !(order.events ?? []).some((e) => e.status === label)) patch.events = addEvent(order, { date: now, status: label, source: 'system' });
    if (status === 'paid' && !order.payment.paidAt) patch.payment = { ...order.payment, paidAt: now };
    return patch;
  });
  if (!res) return gone;
  const { order: updated, changed } = res;
  if (!changed) return { order: updated, email: 'none', changed };

  const cfg = await DB.config.get();
  const tpl = cfg.email.templates;
  let html = '';
  let subject = '';
  if (status === 'paid' && tpl.paid) { subject = `Pagamento confirmado — ${cfg.store.name}`; html = tplPaid(updated, cfg); }
  else if (status === 'shipped' && tpl.shipped) { subject = `Seu pedido foi enviado — ${cfg.store.name}`; html = tplShipped(updated, cfg); }
  else if (status === 'delivered' && tpl.delivered) { subject = `Pedido entregue — ${cfg.store.name}`; html = tplDelivered(updated, cfg); }
  else if (status === 'paid' || status === 'shipped' || status === 'delivered') return { order: updated, email: 'disabled', changed };
  else return { order: updated, email: 'none', changed };

  if (!updated.customer.email) return { order: updated, email: 'no-recipient', changed };
  const sent = await sendEmail(updated.customer.email, subject, html);
  return { order: updated, email: sent.ok ? 'sent' : sent.reason === 'no-api-key' ? 'not-configured' : 'failed', changed };
}

/** E-mails de pedido novo: confirmação para o cliente e aviso para a loja. Nunca atrapalha a compra. */
export async function notifyNewOrder(order: Order) {
  const cfg = await DB.config.get();
  const { email, store } = cfg;
  const jobs: Promise<unknown>[] = [];
  if (email.templates.received && order.customer.email) jobs.push(sendEmail(order.customer.email, `Recebemos seu pedido — ${store.name}`, tplReceived(order, cfg)));
  if (email.templates.newSale && email.notifyEmail) jobs.push(sendEmail(email.notifyEmail, `Novo pedido ${order.id}`, tplNewSale(order, cfg, false)));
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
      if (email.templates.newSale && email.notifyEmail) await sendEmail(email.notifyEmail, `Pagamento confirmado ${id}`, tplNewSale(res.order, cfg, true));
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
