// Liga os pedidos da loja às cobranças da IronPay.
import { DB, type Config, type Order } from './db';
import { withLock } from './sqlite';
import { tooMany } from './ratelimit';
import { confirmPayment, setOrderStatus } from './orders';
import { cents, createTx, getTx, ironpayReady, IronPayError, type Card, type Tx } from './ironpay';

const PIX_LIFE = 24 * 3_600_000; // validade do Pix na IronPay

/**
 * Uma operação por vez em cada pedido: dois toques seguidos não criam duas cobranças.
 * A trava fica no banco porque, na Vercel, cada toque pode cair num servidor diferente.
 * Dois minutos cobrem a operação mais demorada e liberam o pedido se o servidor cair no meio.
 */
const inLine = <T>(id: string, fn: () => Promise<T>) => withLock('pagamento:' + id, 120_000, fn);

const patchPayment = (id: string, patch: Partial<Order['payment']>) => DB.orders.change(id, (o) => ({ payment: { ...o.payment, ...patch } }));

/** Código Pix que ainda pode ser pago, ou vazio. */
export const livePix = (o: Order) =>
  o.payment.pixCode && o.payment.txStatus !== 'failed' && Date.now() - new Date(o.payment.txAt ?? o.createdAt).getTime() < PIX_LIFE ? o.payment.pixCode : '';

/** Pedido Pix em aberto sem código válido: a página do pedido oferece gerar outro. */
export const canMakePix = (o: Order, cfg: Config) => o.status === 'pix_pending' && o.payment.method === 'pix' && !livePix(o) && ironpayReady(cfg);

async function settle(id: string, tx: Tx) {
  const o = await DB.orders.get(id);
  if (!o || tx.state !== 'paid') return;
  if (tx.amount < cents(o.total)) {
    await patchPayment(id, { txError: `A IronPay confirmou um valor menor que o do pedido (${(tx.amount / 100).toFixed(2).replace('.', ',')}). Confira antes de enviar.` });
    return;
  }
  if (o.payment.txError) await patchPayment(id, { txError: '' });
  await confirmPayment(id);
}

export const postbackUrl = (origin: string, id: string) =>
  origin.startsWith('https://') ? `${origin}/api/webhook/ironpay?pedido=${encodeURIComponent(id)}` : '';

/** Gera o Pix do pedido, ou mantém o atual se ele ainda vale. */
export const makePix = (id: string, origin: string) => inLine(id, async () => {
  const o = await DB.orders.get(id);
  const cfg = await DB.config.get();
  if (!o || !canMakePix(o, cfg)) return;
  if (o.payment.txHash) {
    // antes de trocar o código, confere se o anterior não foi pago
    await syncNow(id);
    const again = await DB.orders.get(id);
    if (!again || !canMakePix(again, cfg)) return;
  }
  try {
    const tx = await createTx(o, postbackUrl(origin, id));
    if (!tx.pixCode && tx.state !== 'paid') throw new IronPayError('unknown', 'A IronPay criou a cobrança sem o código Pix.');
    const cur = (await DB.orders.get(id))!.payment;
    await patchPayment(id, {
      gateway: 'ironpay', txHash: tx.hash, txAt: new Date().toISOString(), txStatus: tx.state, txError: '', pixCode: tx.pixCode,
      txOld: cur.txHash ? [...(cur.txOld ?? []), cur.txHash].slice(-5) : cur.txOld,
    });
    await settle(id, tx);
  } catch (e) {
    const msg = e instanceof IronPayError ? e.message : 'Falha ao gerar o Pix.';
    console.error('[ironpay] pix', id, msg);
    await patchPayment(id, { txError: msg });
  }
});

export type CardResult = { ok: true } | { ok: false; error: string };

/** Cobra o cartão uma única vez. Sem resposta da IronPay, o pedido fica em análise e nunca é cobrado de novo sozinho. */
export const chargeCard = (id: string, card: Card, origin: string) => inLine(id, async (): Promise<CardResult> => {
  const o = await DB.orders.get(id);
  if (!o) return { ok: false, error: 'Pedido não encontrado.' };
  try {
    // registrado antes de cobrar: se o servidor cair no meio, o pedido não fica parecendo que nada foi tentado
    await patchPayment(id, { gateway: 'ironpay', txError: 'Cobrança no cartão enviada, sem resposta registrada. Procure o pedido no painel da IronPay antes de confirmar ou cancelar.' });
    const tx = await createTx(o, postbackUrl(origin, id), card);
    await patchPayment(id, { gateway: 'ironpay', txHash: tx.hash, txAt: new Date().toISOString(), txStatus: tx.state, txError: tx.state === 'failed' ? 'Cartão recusado.' : '' });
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
      await patchPayment(id, { gateway: 'ironpay', txError: `${msg} A cobrança pode ter sido feita: procure o pedido no painel da IronPay antes de confirmar ou cancelar.` });
      return { ok: true };
    }
    await patchPayment(id, { gateway: 'ironpay', txError: msg });
    await setOrderStatus(id, 'canceled');
    return { ok: false, error: kind === 'auth' ? 'O pagamento com cartão está indisponível no momento. Escolha Pix para continuar.' : 'Não foi possível cobrar este cartão. Confira os dados, tente outro cartão ou pague com Pix.' };
  }
});

async function syncNow(id: string) {
  const o = await DB.orders.get(id);
  if (!o?.payment.txHash) return;
  const tx = await getTx(o.payment.txHash);
  await patchPayment(id, { txStatus: tx.state });
  await settle(id, tx);
  if (tx.state === 'failed' && o.payment.method === 'card' && (await DB.orders.get(id))?.status === 'pix_pending') {
    await patchPayment(id, { txError: 'Cartão recusado.' });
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
  if (o.status !== 'pix_pending' || !o.payment.txHash || !(await DB.config.get()).gateway.secretKey) return;
  if (await tooMany('consulta:' + o.id, 1, 10_000)) return;
  await syncPayment(o.id).catch((e) => console.error('[ironpay] consulta', o.id, e instanceof IronPayError ? e.message : 'falhou'));
}
