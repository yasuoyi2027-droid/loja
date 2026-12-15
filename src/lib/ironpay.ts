// API da IronPay (https://docs.ironpayapp.com.br). Valores sempre em centavos.
import crypto from 'node:crypto';
import { DB, type Config, type Order } from './db';
import { kvGet, kvSet } from './sqlite';

const BASE = (process.env.IRONPAY_BASE_URL || 'https://api.ironpayapp.com.br/api/public/v1').replace(/\/+$/, '');

export type Card = { number: string; holder: string; month: number; year: number; cvv: string };
export type TxState = 'paid' | 'pending' | 'failed' | 'refunded';
export type Tx = { hash: string; state: TxState; amount: number; pixCode: string };

/**
 * rejected: a IronPay respondeu e recusou (nada foi cobrado).
 * auth: token recusado.
 * unknown: sem resposta confiável; no cartão, a cobrança pode ter acontecido.
 */
export class IronPayError extends Error {
  constructor(public kind: 'rejected' | 'auth' | 'unknown', message: string) { super(message); }
}

/** Pronta para cobrar: basta o token. Sem os códigos de produto e oferta no painel, a loja busca sozinha (`codesFor`). */
export const ironpayReady = (cfg: Config) =>
  cfg.gateway.provider === 'ironpay' && !!cfg.gateway.secretKey;

async function call(method: 'GET' | 'POST', path: string, body?: unknown, timeout = 20_000): Promise<any> {
  // o token vai no endereço (exigência da API): este endereço nunca pode ir para log nem para mensagem de erro
  const url = new URL(BASE + path);
  url.searchParams.set('api_token', (await DB.config.get()).gateway.secretKey || '');
  let res: Response;
  let json: any = null;
  try {
    res = await fetch(url, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
    });
    json = await res.json().catch(() => null);
  } catch {
    throw new IronPayError('unknown', 'A IronPay não respondeu.');
  }
  if (res.status === 401 || res.status === 403) throw new IronPayError('auth', 'A IronPay recusou o token.');
  if (res.status >= 400 && res.status < 500) {
    const msg = typeof json?.message === 'string' ? json.message : typeof json?.error === 'string' ? json.error : '';
    throw new IronPayError('rejected', `A IronPay recusou os dados (HTTP ${res.status})${msg ? `: ${msg.slice(0, 160)}` : '.'}`);
  }
  if (!res.ok || !json || json.success === false) throw new IronPayError('unknown', `Resposta inesperada da IronPay (HTTP ${res.status}).`);
  return json;
}

function stateOf(v: unknown): TxState {
  const s = String(v ?? '').toLowerCase();
  if (['paid', 'approved'].includes(s)) return 'paid';
  if (['refunded', 'chargeback', 'chargedback', 'charged_back'].includes(s)) return 'refunded';
  if (['canceled', 'cancelled', 'refused', 'declined', 'failed', 'expired', 'rejected'].includes(s)) return 'failed';
  return 'pending';
}

// a criação devolve o objeto direto, com payment_status; a consulta devolve { data: { status } }
function readTx(json: any): Tx {
  const d = json?.data && typeof json.data === 'object' ? json.data : json;
  const hash = String(d?.hash ?? '');
  if (!/^[\w-]{3,80}$/.test(hash)) throw new IronPayError('unknown', 'A IronPay respondeu sem o código da transação.');
  return {
    hash,
    state: stateOf(d.payment_status ?? d.status),
    amount: Math.max(Number(d.amount) || 0, Number(d.amount_total) || 0),
    pixCode: typeof d.pix?.pix_qr_code === 'string' ? d.pix.pix_qr_code.trim() : '',
  };
}

export const cents = (n: number) => Math.round(n * 100);

type Codes = { product: string; offer: string };
const CODES = 'ironpay-codes';
const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };

/**
 * A IronPay exige produto e oferta em toda cobrança. O que não estiver no painel vem da conta: o produto que aponta para
 * o site da loja ou, se só houver um, ele. Fica guardado para não consultar a cada venda.
 */
async function codesFor(cfg: Config): Promise<Codes & { cached: boolean }> {
  const g = cfg.gateway;
  const product = g.productHash || '', offer = g.offerHash || '';
  if (product && offer) return { product, offer, cached: false };
  const key = crypto.createHash('sha256').update([g.secretKey, product, offer, host(cfg.store.siteUrl || '')].join('|')).digest('hex');
  const saved = await kvGet<Codes & { key: string }>(CODES);
  if (saved?.key === key) return { product: saved.product, offer: saved.offer, cached: true };
  let all: IronProduct[];
  try {
    all = (await listProducts()).filter((p) => p.offers.length > 0);
  } catch (e) {
    // nada foi cobrado ainda: nunca pode virar "unknown", que no cartão significa cobrança possível
    throw new IronPayError(e instanceof IronPayError && e.kind === 'auth' ? 'auth' : 'rejected', `Não foi possível buscar o produto na IronPay. ${e instanceof IronPayError ? e.message : ''}`.trim());
  }
  const fits = all.filter((p) => (!product || p.hash === product) && (!offer || p.offers.some((f) => f.hash === offer)));
  const mine = fits.filter((p) => p.page && host(p.page) === host(cfg.store.siteUrl || ''));
  const p = mine.length === 1 ? mine[0] : fits.length === 1 ? fits[0] : null;
  if (!p) throw new IronPayError('rejected', fits.length ? 'Há mais de um produto na IronPay: escolha qual usar em Pagamento.' : 'Nenhum produto com oferta na IronPay: cadastre o produto lá.');
  const found = { product: p.hash, offer: offer || p.offers[0].hash };
  await kvSet(CODES, { key, ...found });
  return { ...found, cached: true };
}

/** Cria a cobrança. Os dados do cartão só passam por aqui: não são gravados nem registrados em log. */
export async function createTx(o: Order, postbackUrl: string, card?: Card): Promise<Tx> {
  const codes = await codesFor(await DB.config.get());
  const a = o.address;
  const amount = cents(o.total);
  const json = await call('POST', '/transactions', {
    amount,
    offer_hash: codes.offer,
    payment_method: card ? 'credit_card' : 'pix',
    installments: 1,
    ...(card ? { card: { number: card.number, holder_name: card.holder, exp_month: card.month, exp_year: card.year, cvv: card.cvv } } : {}),
    customer: {
      name: o.customer.name, email: o.customer.email, phone_number: o.customer.phone, document: o.customer.cpf,
      street_name: a.street, number: a.number, complement: a.complement || '', neighborhood: a.neighborhood, city: a.city, state: a.state, zip_code: a.cep,
    },
    // uma linha só, com o total: a soma do carrinho bate com o valor cobrado (frete e descontos incluídos)
    cart: [{
      product_hash: codes.product,
      title: `Pedido ${o.id}: ${o.items.map((i) => `${i.qty}x ${i.variant}`).join(', ')}`.slice(0, 180),
      cover: null, price: amount, quantity: 1, operation_type: 1, tangible: true,
    }],
    expire_in_days: 1,
    transaction_origin: 'api',
    ...(postbackUrl ? { postback_url: postbackUrl } : {}),
  }, card ? 45_000 : 20_000).catch(async (e) => {
    // produto ou oferta trocados na IronPay: esquece os guardados e busca de novo na próxima cobrança
    if (codes.cached && e instanceof IronPayError && e.kind === 'rejected' && /hash|ofert|offer|produt|product/i.test(e.message)) await kvSet(CODES, null).catch(() => {});
    throw e;
  });
  return readTx(json);
}

export const getTx = async (hash: string) => readTx(await call('GET', `/transactions/${encodeURIComponent(hash)}`, undefined, 8_000));

export type IronProduct = { hash: string; title: string; page: string; offers: { hash: string; title: string; amount: number }[] };
export async function listProducts(): Promise<IronProduct[]> {
  const j = await call('GET', '/products?per_page=100', undefined, 12_000);
  const rows: any[] = Array.isArray(j?.data) ? j.data : Array.isArray(j?.data?.data) ? j.data.data : [];
  return rows.filter((p) => p?.hash).map((p) => ({
    hash: String(p.hash), title: String(p.title || 'Sem nome'), page: String(p.sale_page || ''),
    offers: (Array.isArray(p.offers) ? p.offers : []).filter((f: any) => f?.hash && (f.status ?? 1) !== 0).map((f: any) => ({ hash: String(f.hash), title: String(f.title || 'Oferta'), amount: Number(f.price ?? f.amount) || 0 })),
  }));
}
