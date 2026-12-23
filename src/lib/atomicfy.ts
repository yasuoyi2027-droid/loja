// API da AtomicfyPag (https://atomicfypag.com/docs). Só Pix. Valores em centavos.
// Parte da documentação cita app.atomicfypay.com, que está fora do ar: a API responde em atomicfypag.com.
import { DB, type Order } from './db';
import { cents, GatewayError, stateOf, type Tx, type TxState } from './tx';

const BASE = (process.env.ATOMICFY_BASE_URL || 'https://atomicfypag.com/api/v1').replace(/\/+$/, '');

async function call(method: 'GET' | 'POST', path: string, opts: { body?: unknown; once?: string; timeout?: number } = {}): Promise<any> {
  const { body, once, timeout = 10_000 } = opts;
  let res: Response;
  let json: any = null;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        Accept: 'application/json',
        'x-api-key': (await DB.config.get()).gateway.atomicfyKey || '',
        ...(once ? { 'x-idempotency-key': once } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error', // a chave não segue para outro endereço
      signal: AbortSignal.timeout(timeout),
    });
    json = await res.json().catch(() => null);
  } catch {
    throw new GatewayError('unknown', 'A AtomicfyPag não respondeu.');
  }
  const msg = [json?.message, json?.error, json?.error?.message].find((m) => typeof m === 'string') ?? '';
  const why = msg ? `: ${msg.slice(0, 200)}` : '.';
  if (res.status === 401 || res.status === 403) throw new GatewayError('auth', `A AtomicfyPag recusou a chave${why}`);
  if (res.status >= 400 && res.status < 500) throw new GatewayError('rejected', `A AtomicfyPag recusou os dados (HTTP ${res.status})${why}`);
  if (!res.ok || !json) throw new GatewayError('unknown', `Resposta inesperada da AtomicfyPag (HTTP ${res.status}).`);
  if (json.success === false) throw new GatewayError('rejected', `A AtomicfyPag recusou a cobrança${why}`);
  return json;
}

const dataOf = (j: any) => (j?.data && typeof j.data === 'object' ? j.data : j);

function stateFrom(d: any): TxState {
  if (d.refundedAt) return 'refunded';
  return String(d.status).toLowerCase() === 'completed' ? 'paid' : stateOf(d.status);
}

/** Só vale com data e hora: às vezes vem só o dia ("2026-11-08"), que não diz a hora em que o código vence. */
function expiry(v: unknown) {
  const t = typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v) ? Date.parse(v) : NaN;
  return t > Date.now() + 60_000 ? new Date(t).toISOString() : undefined;
}

/**
 * Gera o Pix. A referência muda só quando o código anterior já foi registrado no pedido:
 * repetir depois de uma falha de conexão devolve a mesma cobrança, e não cria outra.
 * Os UTMs não vão na cobrança: a loja já avisa a venda à UTMify, e ela sairia duas vezes.
 */
export async function createTx(o: Order, postbackUrl: string): Promise<Tx> {
  const amount = cents(o.total);
  const ref = o.payment.txHash ? `${o.id}-${o.payment.txHash}` : o.id;
  const body = {
    amount,
    paymentMethod: 'pix',
    externalRef: ref,
    items: [{ title: o.items[0].title.slice(0, 100), quantity: 1, tangible: true, unitPrice: amount }],
    customer: {
      name: o.customer.name,
      email: o.customer.email,
      phone: (o.customer.phone || '').replace(/\D/g, ''),
      document: { type: 'cpf', number: (o.customer.cpf || '').replace(/\D/g, '') },
    },
    ...(postbackUrl ? { postbackUrl } : {}),
  };
  const send = () => call('POST', '/transactions', { body, once: ref, timeout: 12_000 });
  // conexão que cai na hora: tenta mais uma vez, e a chave de repetição igual impede cobrança em dobro
  const started = Date.now();
  const j = await send().catch((e) => {
    if (e instanceof GatewayError && e.kind === 'unknown' && Date.now() - started < 3_000) return send();
    throw e;
  });
  const d = dataOf(j);
  const hash = String(d?.id ?? j?.objectId ?? '');
  if (!/^[\w-]{1,80}$/.test(hash)) throw new GatewayError('unknown', 'A AtomicfyPag respondeu sem o código da transação.');
  return {
    hash,
    state: 'pending', // pagamento só é confirmado pela consulta
    amount,
    pixCode: typeof d.pix?.qrcode === 'string' ? d.pix.qrcode.trim() : '',
    expires: expiry(d.pix?.expirationDate),
  };
}

export async function getTx(hash: string): Promise<Tx> {
  const d = dataOf(await call('GET', `/transactions/${encodeURIComponent(hash)}`, { timeout: 8_000 }));
  if (typeof d?.status !== 'string') throw new GatewayError('unknown', 'A AtomicfyPag respondeu sem a situação da cobrança.');
  return { hash, state: stateFrom(d), amount: Number(d.paidAmount) || Number(d.amount) || 0, pixCode: '' };
}

/** Confere a chave lendo o saldo da conta. Só consulta: não gera cobrança. */
export async function accountName(): Promise<string> {
  const d = dataOf(await call('GET', '/balance/available'));
  const n = Number(d?.available_balance ?? d?.amount);
  return Number.isFinite(n) ? `AtomicfyPag, saldo disponível de R$ ${(n / 100).toFixed(2).replace('.', ',')}` : 'AtomicfyPag';
}
