// API da Paradise (https://multi.paradisepags.com/documentation). Só Pix. Valores em centavos.
// Os exemplos da documentação usam outro domínio; a mesma API responde no domínio da própria Paradise, e é só nele que a chave e os dados do cliente entram.
import { DB, type Order } from './db';
import { cents, GatewayError, stateOf, type Tx } from './tx';

const BASE = (process.env.PARADISE_BASE_URL || 'https://multi.paradisepags.com/api/v1').replace(/\/+$/, '');

async function call(method: 'GET' | 'POST', path: string, body?: unknown, timeout = 20_000): Promise<any> {
  let res: Response;
  let json: any = null;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { Accept: 'application/json', 'X-API-Key': (await DB.config.get()).gateway.paradiseKey || '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error', // a chave não segue para outro endereço
      signal: AbortSignal.timeout(timeout),
    });
    json = await res.json().catch(() => null);
  } catch {
    throw new GatewayError('unknown', 'A Paradise não respondeu.');
  }
  if (res.status === 401 || res.status === 403) throw new GatewayError('auth', 'A Paradise recusou a chave.');
  const msg = [json?.message, json?.error, json?.error?.message].find((m) => typeof m === 'string') ?? '';
  if (res.status >= 400 && res.status < 500) throw new GatewayError('rejected', `A Paradise recusou os dados (HTTP ${res.status})${msg ? `: ${msg.slice(0, 160)}` : '.'}`);
  if (!res.ok || !json) throw new GatewayError('unknown', `Resposta inesperada da Paradise (HTTP ${res.status}).`);
  if (json.status === 'error' || json.success === false || (json.error && !json.transaction_id)) throw new GatewayError('rejected', `A Paradise recusou a cobrança${msg ? `: ${msg.slice(0, 160)}` : '.'}`);
  return json;
}

/** "2026-12-16 21:30:00", no horário de Brasília. Data que não faz sentido é ignorada. */
function expiry(v: unknown) {
  const t = typeof v === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(v) ? Date.parse(v.replace(' ', 'T') + '-03:00') : NaN;
  return t > Date.now() + 60_000 ? new Date(t).toISOString() : undefined;
}

const idOf = (v: unknown) => {
  const s = String(v ?? '');
  if (!/^[\w-]{1,80}$/.test(s)) throw new GatewayError('unknown', 'A Paradise respondeu sem o código da transação.');
  return s;
};

/**
 * Gera o Pix. A referência muda só quando o código anterior já foi registrado no pedido:
 * repetir depois de uma falha de conexão devolve a mesma cobrança, e não cria outra.
 */
export async function createTx(o: Order, postbackUrl: string): Promise<Tx> {
  const amount = cents(o.total);
  const body = {
    amount,
    currency: 'BRL',
    payment_method: 'pix',
    description: o.items[0].title.slice(0, 100), // só o nome do produto: descrição com "Pedido" e o número é recusada por eles
    reference: o.payment.txHash ? `${o.id}-${o.payment.txHash}` : o.id,
    source: 'api_externa', // os produtos não precisam estar cadastrados na Paradise
    customer: { name: o.customer.name, email: o.customer.email, document: o.customer.cpf, phone: o.customer.phone },
    ...(postbackUrl ? { postback_url: postbackUrl } : {}),
  };
  // Conexão que cai na hora: tenta mais uma vez, e a referência igual impede cobrança em dobro. Quando ela demora e não responde,
  // costuma ser a mesma pessoa repetindo o mesmo valor em seguida: insistir não adianta e só faz o cliente esperar.
  const started = Date.now();
  const j = await call('POST', '/transaction', body, 10_000).catch((e) => {
    if (e instanceof GatewayError && e.kind === 'unknown' && Date.now() - started < 3_000) return call('POST', '/transaction', body, 10_000);
    throw e;
  });
  return {
    hash: idOf(j.transaction_id),
    state: 'pending', // "status" aqui é o resultado do pedido de cobrança, não o do pagamento
    amount,
    pixCode: typeof j.qr_code === 'string' ? j.qr_code.trim() : '',
    expires: expiry(j.expires_at),
  };
}

export async function getTx(hash: string): Promise<Tx> {
  const j = await call('GET', `/query?action=get_transaction&id=${encodeURIComponent(hash)}`, undefined, 8_000);
  const d = Array.isArray(j) ? j[0] : j?.data && typeof j.data === 'object' ? j.data : j;
  if (!d || typeof d.status !== 'string') throw new GatewayError('unknown', 'A Paradise respondeu sem a situação da cobrança.');
  return { hash, state: stateOf(d.status), amount: Number(d.amount) || 0, pixCode: '' };
}

/** Nome da conta dona da chave. Só consulta: serve para conferir a chave sem gerar cobrança. */
export async function accountName(): Promise<string> {
  const j = await call('GET', '/seller', undefined, 10_000);
  return String(j.company_name || j.name || 'conta sem nome').slice(0, 80);
}
