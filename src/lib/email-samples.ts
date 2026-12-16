// Exemplos dos e-mails para o painel mostrar e enviar como teste. O cliente é fictício.
import type { Catalog } from '@/data/products';
import { freightFor } from './pricing';
import type { Config, Order } from './db';
import { mailCode, mailDelivered, mailMovement, mailNewSale, mailPaid, mailProgress, mailReceived, mailReminder, mailShipped, mailSupport, type Mail } from './email-templates';
import type { OrderStatus, TrackingEvent } from './tracking';

export const SAMPLE_KINDS = ['code', 'shipped', 'movement', 'out', 'progress', 'delivered', 'support', 'received', 'reminder', 'paid', 'newSale'] as const;
export type SampleKind = (typeof SAMPLE_KINDS)[number];

/** `real`: número e código do último pedido, para o botão de rastreio do teste abrir uma página que existe. */
export function sampleMail(kind: SampleKind, cfg: Config, c: Catalog, real?: { id: string; trackingCode?: string }): Mail {
  const now = Date.now();
  const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const ev = (h: number, status: string, location?: string): TrackingEvent => ({ id: `s${h}`, date: ago(h), status, location, source: 'system' });
  const all = [ev(95, 'Pagamento confirmado'), ev(72, 'Objeto postado', 'São Paulo/SP'), ev(30, 'Em trânsito interestadual', 'Extrema/MG'), ev(5, 'Saída para entrega', 'Belo Horizonte/MG'), ev(1, 'Objeto entregue', 'Belo Horizonte/MG')];
  const order = (status: OrderStatus, events: number): Order => {
    const v = c.variants[0];
    const freight = freightFor(c, 1).final;
    return {
      id: real?.id || 'AS0000000000', trackingCode: real?.trackingCode || 'RN0000000000', createdAt: ago(96), status, events: all.slice(0, events),
      customer: { name: 'Maria Exemplo', phone: '31999990000', email: 'maria@exemplo.com' },
      address: { cep: '30110000', state: 'MG', city: 'Belo Horizonte', neighborhood: 'Centro', street: 'Avenida Exemplo', number: '100' },
      items: [{ sku: v?.sku || 'X', title: c.title, variant: v?.name || 'Modelo', qty: 1, price: c.pricePix }],
      subtotal: c.pricePix, freight, discount: 0, total: Math.round((c.pricePix + freight) * 100) / 100,
      payment: { method: 'pix', txStatus: status === 'pix_pending' ? 'pending' : 'paid', pixCode: 'CODIGO-PIX-DE-EXEMPLO-NAO-PAGAR-0000000000000000000000000000' },
    };
  };
  switch (kind) {
    case 'code': return mailCode(order('paid', 1), cfg);
    case 'shipped': return mailShipped(order('shipped', 2), cfg);
    case 'movement': return mailMovement(order('shipped', 3), cfg, all[2]);
    case 'out': return mailMovement(order('shipped', 4), cfg, all[3]);
    case 'progress': return mailProgress(order('shipped', 3), cfg, now + 11 * 864e5);
    case 'delivered': return mailDelivered(order('delivered', 5), cfg);
    case 'support': return mailSupport({ id: 'SAC00000000', token: 'exemplo', name: 'Maria Exemplo', messages: [{ id: 'm', from: 'client', at: ago(1), text: 'Oi! Minha encomenda foi postada há três dias, quando ela chega?' }] }, cfg, 'Oi, Maria! Sua encomenda já está em trânsito. Assim que ela chegar na base da sua cidade, você recebe um aviso por e-mail.');
    case 'received': return mailReceived(order('pix_pending', 0), cfg);
    case 'reminder': return mailReminder(order('pix_pending', 0), cfg);
    case 'paid': return mailPaid(order('paid', 1), cfg);
    case 'newSale': return mailNewSale(order('paid', 1), cfg, true);
  }
}
