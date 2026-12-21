// API da Fruitfy (https://dash.fruitfy.io/api/docs/reference). Só Pix. Valores em centavos.
// A doc não mostra o corpo da resposta ao criar a cobrança: o código Pix é achado pelo formato
// (copia e cola do Pix sempre começa com "000201"), não por um nome de campo que poderia mudar.
import { createHash } from 'node:crypto';
import { DB, type Order } from './db';
import { cents, GatewayError, stateOf, type Tx } from './tx';

const BASE = (process.env.FRUITFY_BASE_URL || 'https://api.fruitfy.io/api').replace(/\/+$/, '');

async function call(method: 'GET' | 'POST', path: string, body?: unknown, timeout = 20_000): Promise<any> {
  const cfg = (await DB.config.get()).gateway;
  let res: Response;
  let json: any = null;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${cfg.fruitfyToken || ''}`,
        'Store-Id': cfg.fruitfyStore || '',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error', // a chave não segue para outro endereço
      signal: AbortSignal.timeout(timeout),
    });
    json = await res.json().catch(() => null);
  } catch {
    throw new GatewayError('unknown', 'A Fruitfy não respondeu.');
  }
  if (res.status === 401 || res.status === 403) throw new GatewayError('auth', 'A Fruitfy recusou a chave.');
  const msg = [json?.message, json?.error, json?.error?.message].find((m) => typeof m === 'string') ?? '';
  // Detalhe por campo (validação estilo Laravel: { errors: { campo: ["mensagem"] } }) — diz QUAL campo falhou.
  const errs = json?.errors && typeof json.errors === 'object' && !Array.isArray(json.errors)
    ? Object.entries(json.errors as Record<string, unknown>).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(' ') : String(v)}`).join(' | ')
    : '';
  const detail = [msg, errs].filter(Boolean).join(' — ').slice(0, 300);
  if (res.status >= 400 && res.status < 500) throw new GatewayError('rejected', `A Fruitfy recusou os dados (HTTP ${res.status})${detail ? `: ${detail}` : '.'}`);
  if (!res.ok || !json) throw new GatewayError('unknown', `Resposta inesperada da Fruitfy (HTTP ${res.status}).`);
  if (json.success === false) throw new GatewayError('rejected', `A Fruitfy recusou a cobrança${detail ? `: ${detail}` : '.'}`);
  return json;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PIX_RE = /^0002[0-9]{2}[\s\S]*/; // BR Code do Pix (EMV): começa com "000201"/"000204" e carrega "br.gov.bcb.pix"

/** Procura no JSON um valor que pareça o código Pix copia e cola, qualquer que seja o nome do campo. */
function findPixCode(obj: unknown, depth = 0): string {
  if (depth > 6 || obj == null) return '';
  if (typeof obj === 'string') {
    const s = obj.trim();
    return PIX_RE.test(s) && /br\.gov\.bcb\.pix|BR\.GOV\.BCB\.PIX/i.test(s) ? s : (PIX_RE.test(s) && s.length >= 70 ? s : '');
  }
  if (Array.isArray(obj)) { for (const v of obj) { const f = findPixCode(v, depth + 1); if (f) return f; } return ''; }
  if (typeof obj === 'object') { for (const v of Object.values(obj as Record<string, unknown>)) { const f = findPixCode(v, depth + 1); if (f) return f; } }
  return '';
}

/** UUID do pedido na Fruitfy, para consultar depois. Prefere os campos conhecidos; se não, varre com cuidado. */
function orderUuid(json: any): string {
  const d = json?.data && typeof json.data === 'object' ? json.data : json;
  const direct = [d?.uuid, d?.order_uuid, d?.order?.uuid, json?.uuid].find((v) => typeof v === 'string' && UUID_RE.test(v));
  if (direct) return direct;
  // varredura: ignora UUIDs que claramente não são do pedido (loja, cliente, produto, webhook)
  const skip = /store|customer|product|owner|webhook|seller|user/i;
  let found = '';
  const walk = (o: unknown, key = '', depth = 0) => {
    if (found || depth > 6 || o == null) return;
    if (typeof o === 'string') { if (UUID_RE.test(o) && !skip.test(key)) found = o; return; }
    if (Array.isArray(o)) { o.forEach((v) => walk(v, key, depth + 1)); return; }
    if (typeof o === 'object') for (const [k, v] of Object.entries(o as Record<string, unknown>)) walk(v, k, depth + 1);
  };
  walk(d);
  return found;
}

function expiry(v: unknown) {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return t > Date.now() + 60_000 ? new Date(t).toISOString() : undefined;
}

const digits = (v?: string) => (v || '').replace(/\D/g, '');

/** UUID estável (formato v5) a partir de uma semente — o produto é gerado via API, só precisa de um UUID válido.
 * Mesma loja => mesmo UUID, então as vendas ficam agrupadas num só produto no painel da Fruitfy. */
function stableUuid(seed: string): string {
  const h = createHash('sha1').update(seed).digest('hex');
  const y = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${y}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** O id do item: usa o UUID do produto se o lojista colou um válido; senão gera um UUID estável. */
function itemId(cfg: { fruitfyProduct?: string; fruitfyStore?: string }): string {
  const p = (cfg.fruitfyProduct || '').trim();
  return UUID_RE.test(p) ? p : stableUuid(`fruitfy-produto:${cfg.fruitfyStore || 'loja'}`);
}

/** Gera o Pix. O comprador e o valor do pedido vão na cobrança; o produto é o cadastrado na Fruitfy.
 * A Fruitfy não recebe endereço de aviso por cobrança (o webhook é cadastrado no painel dela), então o postback é ignorado. */
export async function createTx(o: Order, _postbackUrl?: string): Promise<Tx> {
  const cfg = (await DB.config.get()).gateway;
  const amount = cents(o.total);
  const phone = digits(o.customer.phone);
  const body: Record<string, unknown> = {
    name: o.customer.name,
    email: o.customer.email,
    phone: phone.length <= 11 ? `55${phone}` : phone, // a Fruitfy espera com o código do país
    cpf: digits(o.customer.cpf),
    items: [{ id: itemId(cfg), value: amount, quantity: 1 }],
    ...(o.utmify?.utm ? { utm: utmObject(o) } : {}),
  };
  const j = await call('POST', '/pix/charge', body, 15_000);
  const hash = orderUuid(j);
  if (!hash) throw new GatewayError('unknown', 'A Fruitfy respondeu sem o código do pedido.');
  return {
    hash,
    state: 'pending',
    amount,
    pixCode: findPixCode(j),
    expires: expiry(j?.data?.expires_at ?? j?.data?.expiration ?? j?.expires_at),
  };
}

/** Só os UTMs que a Fruitfy conhece, para a venda sair com a origem certa no painel deles. */
function utmObject(o: Order): Record<string, string> {
  const u = o.utmify?.utm ?? {};
  const out: Record<string, string> = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const) {
    const v = (u as Record<string, unknown>)[k];
    if (typeof v === 'string' && v) out[k] = v.slice(0, 120);
  }
  return out;
}

export async function getTx(hash: string): Promise<Tx> {
  const j = await call('GET', `/order/${encodeURIComponent(hash)}`, undefined, 8_000);
  const d = j?.data && typeof j.data === 'object' ? j.data : j;
  if (!d || (typeof d.status !== 'string' && d.paid_at === undefined)) throw new GatewayError('unknown', 'A Fruitfy respondeu sem a situação da cobrança.');
  const state = d.paid_at ? 'paid' : stateOf(d.status);
  return { hash, state, amount: Number(d.total_paid_amount || d.total_gross_amount || d.total_net_amount) || 0, pixCode: '' };
}

/** Nome da loja dona da chave. Só consulta: confere a chave sem gerar cobrança. */
export async function accountName(): Promise<string> {
  const j = await call('GET', '/me', undefined, 10_000);
  const store = j?.user?.current_store;
  return String(store?.fantasy_name || store?.name || j?.user?.name || 'conta sem nome').slice(0, 80);
}
