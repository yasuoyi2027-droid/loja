// Liga os pedidos da loja às cobranças da IronPay.
import { DB, type Order } from './db';
import { confirmPayment, setOrderStatus } from './orders';
import { cents, createTx, getTx, ironpayReady, IronPayError, type Card, type Tx } from './ironpay';

const PIX_LIFE = 24 * 3_600_000; // validade do Pix na IronPay
const g = globalThis as unknown as { __payLocks?: Map<string, Promise<unknown>>; __paySeen?: Map<string, number> };
const locks = (g.__payLocks ??= new Map());
const seen = (g.__paySeen ??= new Map());

/** Uma operação por vez em cada pedido: dois toques seguidos não criam duas cobranças. */
function inLine<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const run = (locks.get(id) ?? Promise.resolve()).catch(() => {}).then(fn);
  const tail = run.catch(() => {}).finally(() => { if (locks.get(id) === tail) locks.delete(id); });
  locks.set(id, tail);
  return run;
}

function patchPayment(id: string, patch: Partial<Order['payment']>) {
  const o = DB.orders.get(id);
  return o ? DB.orders.update(id, { payment: { ...o.payment, ...patch } }) : null;
}

/** Código Pix que ainda pode ser pago, ou vazio. */
export const livePix = (o: Order) =>
  o.payment.pixCode && o.payment.txStatus !== 'failed' && Date.now() - new Date(o.payment.txAt ?? o.createdAt).getTime() < PIX_LIFE ? o.payment.pixCode : '';

/** Pedido Pix em aberto sem código válido: a página do pedido oferece gerar outro. */
export const canMakePix = (o: Order) => o.status === 'pix_pending' && o.payment.method === 'pix' && !livePix(o) && ironpayReady();

async function settle(id: string, tx: Tx) {
  const o = DB.orders.get(id);
  if (!o || tx.state !== 'paid') return;
  if (tx.amount < cents(o.total)) {
    patchPayment(id, { txError: `A IronPay confirmou um valor menor que o do pedido (${(tx.amount / 100).toFixed(2).replace('.', ',')}). Confira antes de enviar.` });
    return;
  }
  if (o.payment.txError) patchPayment(id, { txError: '' });
  await confirmPayment(id);
}

export const postbackUrl = (origin: string, id: string) =>
  origin.startsWith('https://') ? `${origin}/api/webhook/ironpay?pedido=${encodeURIComponent(id)}` : '';

/** Gera o Pix do pedido, ou mantém o atual se ele ainda vale. */
export const makePix = (id: string, origin: string) => inLine(id, async () => {
  const o = DB.orders.get(id);
  if (!o || !canMakePix(o)) return;
  if (o.payment.txHash) {
    // antes de trocar o código, confere se o anterior não foi pago
    await syncNow(id);
    const again = DB.orders.get(id);
    if (!again || !canMakePix(again)) return;
  }
  try {
    const tx = await createTx(o, postbackUrl(origin, id));
    if (!tx.pixCode && tx.state !== 'paid') throw new IronPayError('unknown', 'A IronPay criou a cobrança sem o código Pix.');
    const cur = DB.orders.get(id)!.payment;
    patchPayment(id, {
      gateway: 'ironpay', txHash: tx.hash, txAt: new Date().toISOString(), txStatus: tx.state, txError: '', pixCode: tx.pixCode,
      txOld: cur.txHash ? [...(cur.txOld ?? []), cur.txHash].slice(-5) : cur.txOld,
    });
    await settle(id, tx);
  } catch (e) {
    const msg = e instanceof IronPayError ? e.message : 'Falha ao gerar o Pix.';
    console.error('[ironpay] pix', id, msg);
    patchPayment(id, { txError: msg });
  }
});

export type CardResult = { ok: true } | { ok: false; error: string };

/** Cobra o cartão uma única vez. Sem resposta da IronPay, o pedido fica em análise e nunca é cobrado de novo sozinho. */
export const chargeCard = (id: string, card: Card, origin: string) => inLine(id, async (): Promise<CardResult> => {
  const o = DB.orders.get(id);
  if (!o) return { ok: false, error: 'Pedido não encontrado.' };
  try {
    const tx = await createTx(o, postbackUrl(origin, id), card);
    patchPayment(id, { gateway: 'ironpay', txHash: tx.hash, txAt: new Date().toISOString(), txStatus: tx.state, txError: tx.state === 'failed' ? 'Cartão recusado.' : '' });
    if (tx.state === 'failed') {
      await setOrderStatus(id, 'canceled');
      return { ok: false, error: 'O cartão não foi aprovado. Confira os dados, tente outro cartão ou pague com Pix.' };
    }
    await settle(id, tx);
    return { ok: true };
  } catch (e) {
    const kind = e instanceof IronPayError ? e.kind : 'unknown';
    const msg = e instanceof IronPayError ? e.message : 'Falha ao cobrar o cartão.';
    console.error('[ironpay] cartão', id, msg);
    if (kind === 'unknown') {
      patchPayment(id, { gateway: 'ironpay', txError: `${msg} A cobrança pode ter sido feita: procure o pedido no painel da IronPay antes de confirmar ou cancelar.` });
      return { ok: true };
    }
    patchPayment(id, { gateway: 'ironpay', txError: msg });
    await setOrderStatus(id, 'canceled');
    return { ok: false, error: kind === 'auth' ? 'O pagamento com cartão está indisponível no momento. Escolha Pix para continuar.' : 'Não foi possível cobrar este cartão. Confira os dados, tente outro cartão ou pague com Pix.' };
  }
});

async function syncNow(id: string) {
  const o = DB.orders.get(id);
  if (!o?.payment.txHash) return;
  const tx = await getTx(o.payment.txHash);
  patchPayment(id, { txStatus: tx.state });
  await settle(id, tx);
  if (tx.state === 'failed' && o.payment.method === 'card' && DB.orders.get(id)?.status === 'pix_pending') {
    patchPayment(id, { txError: 'Cartão recusado.' });
    await setOrderStatus(id, 'canceled');
    return;
  }
  // códigos Pix anteriores do mesmo pedido também podem ter sido pagos
  if (tx.state !== 'paid') for (const h of o.payment.txOld ?? []) {
    const old = await getTx(h);
    if (old.state === 'paid') { await settle(id, old); break; }
  }
}

/**
 * Pergunta à IronPay como está a cobrança. É a única coisa que confirma um pagamento:
 * o aviso (postback) não tem assinatura, então serve só de campainha.
 */
export const syncPayment = (id: string) => inLine(id, () => syncNow(id));

/** Versão para a página do pedido: no máximo uma consulta a cada 10 s por pedido, sem derrubar a tela se falhar. */
export async function syncSoft(o: Order) {
  if (o.status !== 'pix_pending' || !o.payment.txHash || !DB.config.get().gateway.secretKey) return;
  const now = Date.now();
  if (now - (seen.get(o.id) ?? 0) < 10_000) return;
  if (seen.size > 5_000) seen.clear();
  seen.set(o.id, now);
  await syncPayment(o.id).catch((e) => console.error('[ironpay] consulta', o.id, e instanceof IronPayError ? e.message : 'falhou'));
}
