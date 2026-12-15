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

/** Aplica o novo status, registra a movimentação com a hora real e dispara o e-mail correspondente. */
export async function setOrderStatus(id: string, status: OrderStatus): Promise<{ order: Order | null; email: EmailOutcome; error?: string }> {
  const order = DB.orders.get(id);
  if (!order) return { order: null, email: 'none', error: 'Pedido não encontrado.' };
  if (order.status === status) return { order, email: 'none' };
  const now = new Date().toISOString();
  const patch: Partial<Order> = { status };
  if (status !== 'canceled') patch.expired = false;
  // pedidos antigos, de antes do código automático: ganham o código ao avançar
  if (!order.trackingCode && status !== 'canceled') patch.trackingCode = makeTrackingCode();
  const label = SYSTEM_EVENT[status];
  if (label && !(order.events ?? []).some((e) => e.status === label)) {
    patch.events = addEvent(order, { date: now, status: label, source: 'system' });
  }
  if (status === 'paid' && !order.payment.paidAt) patch.payment = { ...order.payment, paidAt: now };

  const updated = DB.orders.update(id, patch);
  if (!updated) return { order: null, email: 'none', error: 'Pedido não encontrado.' };

  const cfg = DB.config.get();
  const tpl = cfg.email.templates;
  let html = '';
  let subject = '';
  if (status === 'paid' && tpl.paid) { subject = `Pagamento confirmado — ${cfg.store.name}`; html = tplPaid(updated); }
  else if (status === 'shipped' && tpl.shipped) { subject = `Seu pedido foi enviado — ${cfg.store.name}`; html = tplShipped(updated); }
  else if (status === 'delivered' && tpl.delivered) { subject = `Pedido entregue — ${cfg.store.name}`; html = tplDelivered(updated); }
  else if (status === 'paid' || status === 'shipped' || status === 'delivered') return { order: updated, email: 'disabled' };
  else return { order: updated, email: 'none' };

  if (!updated.customer.email) return { order: updated, email: 'no-recipient' };
  const res = await sendEmail(updated.customer.email, subject, html);
  const email: EmailOutcome = res.ok ? 'sent' : res.reason === 'no-api-key' ? 'not-configured' : 'failed';
  return { order: updated, email };
}

/** E-mails de pedido novo: confirmação para o cliente e aviso para a loja. Nunca atrapalha a compra. */
export async function notifyNewOrder(order: Order) {
  const { email, store } = DB.config.get();
  const jobs: Promise<unknown>[] = [];
  if (email.templates.received && order.customer.email) jobs.push(sendEmail(order.customer.email, `Recebemos seu pedido — ${store.name}`, tplReceived(order)));
  if (email.templates.newSale && email.notifyEmail) jobs.push(sendEmail(email.notifyEmail, `Novo pedido ${order.id}`, tplNewSale(order, false)));
  await Promise.allSettled(jobs);
}

/** Pagamento avisado pelo gateway. Reenvios do mesmo aviso não duplicam nada. */
export async function confirmPayment(id: string): Promise<'paid' | 'ignored' | 'refund' | 'not-found'> {
  const order = DB.orders.get(id);
  if (!order) return 'not-found';
  if (order.status === 'pix_pending' || (order.status === 'canceled' && order.expired)) {
    // pagou depois do prazo: o pedido cancelado automaticamente volta a valer
    const res = await setOrderStatus(id, 'paid');
    const { email } = DB.config.get();
    if (res.order && email.templates.newSale && email.notifyEmail) await sendEmail(email.notifyEmail, `Pagamento confirmado ${id}`, tplNewSale(res.order, true));
    return 'paid';
  }
  if (order.status === 'canceled') {
    // pagou um pedido que a loja cancelou: o dinheiro precisa voltar, então vira pendência em Trocas
    if (!order.payment.paidAt) {
      const now = new Date().toISOString();
      DB.orders.update(id, {
        payment: { ...order.payment, paidAt: now },
        returns: [...(order.returns ?? []), { id: newEventId(), createdAt: now, updatedAt: now, kind: 'devolucao', status: 'aprovado', source: 'loja', refund: order.total, reason: 'Pagamento recebido depois do cancelamento. Devolver o valor ao cliente.' }],
      });
    }
    return 'refund';
  }
  return 'ignored';
}
