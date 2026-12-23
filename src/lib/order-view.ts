import QRCode from 'qrcode';
import type { Config, Order } from './db';
import { canMakePix, livePix } from './payments';

/** Dados do pedido para a página de pagamento. Só o necessário, sem dados pessoais. */
export async function orderView(order: Order, cfg: Config) {
  const pixCode = order.status === 'pix_pending' ? livePix(order) : '';
  return {
    id: order.id,
    status: order.status,
    method: order.payment.method,
    total: order.total,
    units: order.items.reduce((n, i) => n + i.qty, 0),
    // Só existe código Pix quando o gateway de pagamento realmente gerar a cobrança.
    pixCode: pixCode || null,
    pixQr: pixCode ? await QRCode.toDataURL(pixCode, { margin: 1, width: 440 }).catch(() => null) : null,
    pixUntil: (pixCode && order.payment.txExpires) || null,
    // o nome salvo é o do gateway principal: se a reserva gerou o Pix, o recebedor é outro e a mensagem não aparece
    payee: (pixCode && (order.payment.gateway ?? 'ironpay') === cfg.gateway.provider && cfg.gateway.payeeName) || null,
    canMakePix: canMakePix(order, cfg),
    // cartão enviado ao banco e ainda sem resposta
    review: order.status === 'pix_pending' && order.payment.method === 'card' && order.payment.gateway === 'ironpay',
    trackingCode: order.trackingCode || null,
    delivery: order.delivery ? { name: order.delivery.name, text: order.delivery.text } : null,
  };
}
export type OrderView = Awaited<ReturnType<typeof orderView>>;
