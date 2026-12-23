// UTMify: cada venda pendente ou paga aparece no painel deles, com o anúncio de onde o cliente veio.
// Só entram pedidos feitos depois de o token ser salvo em Pixels.
import { DB, type Config, type Order } from './db';
import { kvGet, kvSet, withLock } from './sqlite';
import { alertOwner } from './telegram';

const API = () => `${process.env.UTMIFY_BASE_URL || 'https://api.utmify.com.br'}/api-credentials/orders`;
const DAY = 864e5;

export const UTM_KEYS = ['src', 'sck', 'utm_source', 'utm_campaign', 'utm_medium', 'utm_content', 'utm_term'] as const;
export type Utm = Partial<Record<(typeof UTM_KEYS)[number], string>>;
export type UtmifySale = { utm?: Utm; sent?: SaleStatus };
export type SaleStatus = 'waiting_payment' | 'paid' | 'refunded';
export type UtmifyStatus = { at: string; ok: boolean; order: string; sale: SaleStatus; error?: string };

export const utmifyReady = (cfg: Config) => !!cfg.pixel.utmifyToken;
export const utmifyStatus = () => kvGet<UtmifyStatus>('utmify');

/** Origem enviada pelo navegador no checkout. */
export function cleanUtm(v: unknown): Utm | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const out: Utm = {};
  for (const k of UTM_KEYS) {
    const s = (v as Record<string, unknown>)[k];
    if (typeof s === 'string' && s.trim()) out[k] = s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 300);
  }
  return Object.keys(out).length ? out : undefined;
}

/** Situação que a UTMify ainda não sabe, ou nada. */
function pending(o: Order | undefined, now = Date.now()): SaleStatus | undefined {
  if (!o?.utmify) return undefined;
  const { sent } = o.utmify;
  const next: SaleStatus | undefined =
    o.status === 'pix_pending' ? 'waiting_payment'
    : o.status === 'canceled' ? (sent === 'paid' ? 'refunded' : undefined) // venda paga e cancelada deixa de contar
    : 'paid';
  // a UTMify só aceita pedidos de até 7 dias, ou 45 quando é devolução
  if (!next || next === sent || now - +new Date(o.createdAt) > (next === 'refunded' ? 44 : 6.9) * DAY) return undefined;
  return next;
}

const cents = (v: number) => Math.round(v * 100);
const utc = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 19).replace('T', ' ') : null);

function payload(o: Order, status: SaleStatus, cfg: Config) {
  const total = cents(o.total);
  return {
    orderId: o.id,
    platform: cfg.store.name.replace(/\s/g, '') || 'Loja',
    paymentMethod: o.payment.method === 'card' ? 'credit_card' : 'pix',
    status,
    createdAt: utc(o.createdAt),
    approvedDate: status === 'waiting_payment' ? null : utc(o.payment.paidAt ?? new Date().toISOString()),
    refundedAt: status === 'refunded' ? utc(new Date().toISOString()) : null,
    customer: { name: o.customer.name, email: o.customer.email, phone: o.customer.phone || null, document: null, country: 'BR' }, // o CPF não vai
    products: o.items.map((i) => ({ id: i.sku, name: i.variant ? `${i.title} (${i.variant})` : i.title, planId: null, planName: null, quantity: i.qty, priceInCents: cents(i.price) })),
    trackingParameters: Object.fromEntries(UTM_KEYS.map((k) => [k, o.utmify?.utm?.[k] ?? null])),
    commission: { totalPriceInCents: total, gatewayFeeInCents: 0, userCommissionInCents: total },
    isTest: false,
  };
}

/** `halt`: o problema vale para todos os pedidos (token ou conexão), não só para este. */
async function post(token: string, body: object): Promise<{ ok: boolean; error?: string; halt?: boolean }> {
  try {
    const r = await fetch(API(), { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-token': token }, body: JSON.stringify(body), signal: AbortSignal.timeout(8_000) });
    const raw = await r.text();
    if (r.ok) return { ok: true };
    if (r.status === 401 || r.status === 403 || raw.includes('API_CREDENTIAL')) return { ok: false, halt: true, error: 'A UTMify recusou o token. Confira se ele foi copiado inteiro.' };
    return { ok: false, halt: r.status >= 500 || r.status === 429, error: `A UTMify recusou a venda (erro ${r.status}).` };
  } catch {
    return { ok: false, halt: true, error: 'A UTMify não respondeu. A loja tenta de novo sozinha.' };
  }
}

/**
 * Manda a situação atual do pedido. Um envio por vez em cada pedido, e o pedido é relido a cada volta:
 * se o cliente pagar enquanto a venda pendente está saindo, a aprovada vai logo depois, nunca antes.
 */
export async function sendUtmify(id: string) {
  const cfg = await DB.config.get();
  const token = cfg.pixel.utmifyToken;
  if (!token || !pending(await DB.orders.get(id))) return;
  return withLock('utmify:' + id, 30_000, async () => {
    let last: Awaited<ReturnType<typeof post>> | undefined;
    for (let i = 0; i < 3; i++) {
      const o = await DB.orders.get(id);
      const sale = pending(o);
      if (!o || !sale) break;
      last = await post(token, payload(o, sale, cfg));
      if (last.ok) await DB.orders.change(id, (c) => ({ utmify: { ...c.utmify, sent: sale } }));
      await kvSet('utmify', { at: new Date().toISOString(), ok: last.ok, order: id, sale, error: last.error } satisfies UtmifyStatus);
      if (!last.ok) {
        alertOwner({ kind: 'site', key: 'utmify', min: 2, minutes: 60, title: '🟡 Venda não chegou à UTMify', lines: [last.error || 'sem detalhe', 'A loja tenta de novo sozinha.'] });
        break;
      }
    }
    return last;
  });
}

/** Vendas que não chegaram na hora. Para quando o problema é o token ou a conexão. */
export async function retryUtmify(stop: () => boolean) {
  if (!utmifyReady(await DB.config.get())) return;
  for (const s of ['paid', 'shipped', 'delivered', 'pix_pending', 'canceled'] as const)
    for (const o of await DB.orders.byStatus(s)) {
      if (stop()) return;
      if (pending(o) && (await sendUtmify(o.id))?.halt) return;
    }
}
