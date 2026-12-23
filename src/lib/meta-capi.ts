// API de Conversões do Meta: avisa a compra direto do servidor, mesmo se o cliente fechou a página ou bloqueia o pixel.
// Regra da loja: 1 Pix gerado = 1 compra (no cartão, 1 pagamento aprovado = 1 compra). Uma vez por pedido.
// Usa o mesmo número de evento do pixel (purchase-PEDIDO), então o Meta junta os dois e conta uma compra só.
import crypto from 'node:crypto';
import net from 'node:net';
import { DB, type Config, type Order } from './db';
import { kvGet, kvSet } from './sqlite';
import { alertOwner } from './telegram';

const API = () => `${process.env.META_BASE_URL || 'https://graph.facebook.com'}/v25.0`;
const MAX_AGE = 6 * 864e5; // o Meta recusa evento com mais de 7 dias

export type AdInfo = { fbp?: string; fbc?: string; ip?: string; ua?: string };
export type CapiStatus = { at: string; ok: boolean; error?: string };

const cookieId = (v: unknown) => (typeof v === 'string' && /^fb\.\d\.\d{10,16}\.[\w.-]{1,480}$/.test(v) ? v : undefined);
/** Dados do anúncio enviados pelo navegador no checkout. Vazio quando o cliente desligou a medição. */
export function cleanAd(v: any, ip: string, ua: string | null): AdInfo | undefined {
  if (!v || typeof v !== 'object') return undefined;
  return { fbp: cookieId(v.fbp), fbc: cookieId(v.fbc), ip: net.isIP(ip) ? ip : undefined, ua: (ua || '').slice(0, 400) || undefined };
}

const hash = (v: string) => (v ? [crypto.createHash('sha256').update(v).digest('hex')] : undefined);
const low = (v: string) => v.trim().toLowerCase();
const plain = (v: string) => low(v).normalize('NFD').replace(/[^a-z0-9]/g, '');

/** Cliente no formato do Meta. Os dados pessoais vão só em código (SHA-256); CPF e rua não vão. */
function userData(o: Order) {
  const [first = '', ...rest] = low(o.customer.name).split(/\s+/);
  const phone = o.customer.phone.replace(/\D/g, '');
  return {
    em: hash(low(o.customer.email)), ph: hash(phone && `55${phone}`), fn: hash(first), ln: hash(rest.at(-1) ?? ''),
    ct: hash(plain(o.address.city)), st: hash(plain(o.address.state)), zp: hash(o.address.cep), country: hash('br'),
    fbp: o.ad?.fbp, fbc: o.ad?.fbc, client_ip_address: o.ad?.ip, client_user_agent: o.ad?.ua,
  };
}

async function post(cfg: Config, event: Record<string, unknown>, testCode?: string): Promise<{ ok: boolean; error?: string; token?: boolean }> {
  try {
    const r = await fetch(`${API()}/${cfg.pixel.metaId}/events`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({ data: [event], access_token: cfg.pixel.metaToken, ...(testCode ? { test_event_code: testCode } : {}) }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j?.events_received) return { ok: true };
    const e = j?.error ?? {};
    if (e.code === 190) return { ok: false, error: 'O Meta recusou o token: está errado ou venceu. Gere outro no Gerenciador de Eventos.' };
    if (e.code === 100 && e.error_subcode === 33 || e.code === 10 || e.code === 200) return { ok: false, error: 'Este token não tem acesso a este pixel. Gere o token dentro do mesmo pixel.' };
    return { ok: false, error: `O Meta recusou: ${String(e.error_user_msg || e.message || `erro ${r.status}`).slice(0, 200)}` };
  } catch {
    return { ok: false, error: 'O Meta não respondeu.' };
  }
}

export const capiReady = (cfg: Config) => !!cfg.pixel.metaToken && /^\d{8,20}$/.test(cfg.pixel.metaId || '');
export const capiStatus = () => kvGet<CapiStatus>('meta-capi');

const baseEvent = (cfg: Config) => ({ action_source: 'website', event_source_url: `${(cfg.store.siteUrl || 'https://achadinhoshow.shop').replace(/\/+$/, '')}/obrigado` });
const PAID = ['paid', 'shipped', 'delivered'];
/** Momento em que a compra conta: no Pix, quando o código foi gerado; no cartão, quando o pagamento foi aprovado. Vazio = ainda não conta. */
function countedAt(o: Order): string | undefined {
  const paid = PAID.includes(o.status);
  if (o.payment.method !== 'pix') return paid ? o.payment.paidAt : undefined;
  if (o.status === 'pix_pending') return o.payment.pixCode ? o.payment.txAt ?? o.createdAt : undefined;
  return paid ? o.payment.txAt ?? o.payment.paidAt ?? o.createdAt : undefined;
}
const canSend = (o: Order | undefined, now = Date.now()): o is Order => {
  if (!o?.ad?.ua || o.metaSentAt) return false;
  const at = countedAt(o);
  return !!at && now - +new Date(at) < MAX_AGE;
};

/** Avisa a compra. Uma vez por pedido; se falhar no Pix gerado, tenta de novo quando o pedido for pago. */
export async function sendPurchase(id: string) {
  const cfg = await DB.config.get();
  if (!capiReady(cfg)) return;
  const o = await DB.orders.get(id);
  if (!canSend(o)) return;
  const r = await post(cfg, {
    ...baseEvent(cfg), event_name: 'Purchase', event_id: `purchase-${o.id}`, event_time: Math.floor(+new Date(countedAt(o)!) / 1000),
    user_data: userData(o),
    custom_data: { value: o.total, currency: 'BRL', order_id: o.id, content_type: 'product', content_ids: o.items.map((i) => i.sku), num_items: o.items.reduce((n, i) => n + i.qty, 0) },
  });
  // enviado: o IP e os dados do navegador não servem para mais nada e saem do pedido
  if (r.ok) await DB.orders.update(id, { metaSentAt: new Date().toISOString(), ad: undefined });
  await kvSet('meta-capi', { at: new Date().toISOString(), ok: r.ok, error: r.error } satisfies CapiStatus);
  if (!r.ok) alertOwner({ kind: 'site', key: 'meta', min: 2, minutes: 60, title: '🟡 Compra não chegou ao Meta pelo servidor', lines: [r.error || 'sem detalhe'] });
  return r;
}

/** Compras de pedidos pagos que não chegaram ao Meta na hora (sem resposta, token vencido). Para na primeira falha.
 * Pix em aberto não entra aqui de propósito: senão, Pix antigos não pagos seriam enviados todos de uma vez. */
export async function retryPurchases(stop: () => boolean) {
  if (!capiReady(await DB.config.get())) return;
  for (const s of ['paid', 'shipped', 'delivered'] as const)
    for (const o of await DB.orders.byStatus(s)) {
      if (stop()) return;
      if (canSend(o) && (await sendPurchase(o.id))?.ok === false) return;
    }
}

/** Evento de teste: só aparece em "Testar eventos" e não entra nos relatórios. */
export async function testCapi(code: string, ip: string, ua: string | null) {
  const cfg = await DB.config.get();
  if (!capiReady(cfg)) return { ok: false, error: 'Salve o ID do pixel e o token antes de testar.' };
  return post(cfg, {
    ...baseEvent(cfg), event_name: 'Purchase', event_id: `teste-${Date.now()}`, event_time: Math.floor(Date.now() / 1000),
    user_data: { client_user_agent: ua || 'Mozilla/5.0', client_ip_address: net.isIP(ip) ? ip : undefined, country: hash('br') },
    custom_data: { value: 1, currency: 'BRL', order_id: 'TESTE' },
  }, code);
}
