// Liga os pedidos da loja às cobranças do gateway escolhido no painel.
import { DB, type Config, type Order } from './db';
import { withLock } from './sqlite';
import { tooMany } from './ratelimit';
import { confirmPayment, setOrderStatus } from './orders';
import { createTx, type Card } from './ironpay';
import { canCheck, createPix, GATEWAY_LABEL, getTx, healthyFirst, noteGateway, pixGateways, type GatewayId } from './gateway';
import { alertOwner } from './telegram';
import { cents, GatewayError, type Tx } from './tx';

const money = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`;
const PIX_LIFE = 24 * 3_600_000; // validade do Pix quando o gateway não informa

/**
 * Uma operação por vez em cada pedido: dois toques seguidos não criam duas cobranças.
 * A trava fica no banco porque, na Vercel, cada toque pode cair num servidor diferente.
 * Dois minutos cobrem a operação mais demorada e liberam o pedido se o servidor cair no meio.
 */
const inLine = <T>(id: string, fn: () => Promise<T>) => withLock('pagamento:' + id, 120_000, fn);

const patchPayment = (id: string, patch: Partial<Order['payment']>) => DB.orders.change(id, (o) => ({ payment: { ...o.payment, ...patch } }));

const pixEnds = (p: Order['payment'], createdAt: string) => (p.txExpires ? +new Date(p.txExpires) : +new Date(p.txAt ?? createdAt) + PIX_LIFE);
/** Código Pix que ainda pode ser pago, ou vazio. */
export const livePix = (o: Order) => (o.payment.pixCode && o.payment.txStatus !== 'failed' && Date.now() < pixEnds(o.payment, o.createdAt) ? o.payment.pixCode : '');

/** Cobrança guardada na lista de anteriores, com o gateway de onde veio (IronPay fica sem prefixo). */
const pack = (p: Order['payment']) => (p.gateway && p.gateway !== 'ironpay' ? `${p.gateway}:${p.txHash}` : p.txHash!);
const unpack = (v: string): [GatewayId, string] => {
  for (const g of ['paradise', 'fruitfy', 'atomicfy'] as const) if (v.startsWith(`${g}:`)) return [g, v.slice(g.length + 1)];
  return ['ironpay', v];
};

/** Pedido Pix em aberto sem código válido: a página do pedido oferece gerar outro. */
export const canMakePix = (o: Order, cfg: Config) => o.status === 'pix_pending' && o.payment.method === 'pix' && !livePix(o) && pixGateways(cfg).length > 0;

/**
 * Pix ainda válido da mesma compra: mesmo cliente, endereço, itens, entrega e valor. Mudou qualquer um, é outra compra.
 * Pix de um gateway que não está mais em uso não é aproveitado: quem trocou de gateway quer o código novo.
 */
export async function openPixOf(want: Pick<Order, 'customer' | 'address' | 'items' | 'total'> & { delivery: string }, cfg: Config): Promise<Order | undefined> {
  const list = (o: { items: Order['items'] }) => o.items.map((i) => `${i.sku}x${i.qty}`).sort().join('|');
  const same = <T extends object>(a: T, b: T) => (Object.keys(b) as (keyof T)[]).every((k) => a[k] === b[k]);
  const active = pixGateways(cfg);
  const recent = await DB.orders.openByCpf(want.customer.cpf ?? '', new Date(Date.now() - 2 * PIX_LIFE).toISOString());
  return recent.find((o) =>
    o.payment.method === 'pix' && !o.payment.txError && !!livePix(o) && active.includes(o.payment.gateway ?? 'ironpay') &&
    same(o.customer, want.customer) && same(o.address, want.address) && list(o) === list(want) &&
    o.delivery?.id === want.delivery && Math.abs(o.total - want.total) < 0.01);
}

async function settle(id: string, tx: Tx) {
  const o = await DB.orders.get(id);
  if (!o || tx.state !== 'paid') return;
  if (tx.amount < cents(o.total)) {
    alertOwner({ kind: 'pix', key: 'menor:' + id, minutes: 24 * 60, title: '⚠️ Pagamento menor que o pedido', lines: [`Pedido ${id}: vale ${money(o.total)} e entrou ${money(tx.amount / 100)}.`, 'Não foi marcado como pago. Confira antes de enviar.'] });
    await patchPayment(id, { txError: `${GATEWAY_LABEL[o.payment.gateway ?? 'ironpay']} confirmou um valor menor que o do pedido (${(tx.amount / 100).toFixed(2).replace('.', ',')}). Confira antes de enviar.` });
    return;
  }
  if (o.payment.txError) await patchPayment(id, { txError: '' });
  await confirmPayment(id);
}

export const postbackUrl = (origin: string, id: string, g: GatewayId = 'ironpay') =>
  origin.startsWith('https://') ? `${origin}/api/webhook/${g}?pedido=${encodeURIComponent(id)}` : '';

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
  const errors: string[] = [];
  for (const g of await healthyFirst(pixGateways(cfg))) {
    let tx: Tx;
    try {
      tx = await createPix(g, o, postbackUrl(origin, id, g));
      if (!tx.pixCode && tx.state !== 'paid') throw new GatewayError('unknown', `${GATEWAY_LABEL[g]}: cobrança criada sem o código Pix.`);
    } catch (e) {
      const msg = e instanceof GatewayError ? e.message : `Falha ao gerar o Pix na ${GATEWAY_LABEL[g]}.`;
      console.error(`[${g}] pix`, id, msg);
      errors.push(msg);
      await noteGateway(g, msg);
      continue; // tenta no outro gateway
    }
    await noteGateway(g);
    if (errors.length) alertOwner({ kind: 'pix', key: 'reserva', title: `🟡 Um gateway falhou, a ${GATEWAY_LABEL[g]} gerou o Pix`, lines: [`Pedido ${id}, ${money(o.total)}. O cliente recebeu o Pix.`, ...errors] });
    const cur = (await DB.orders.get(id))!.payment;
    await patchPayment(id, {
      gateway: g, txHash: tx.hash, txAt: new Date().toISOString(), txExpires: tx.expires, txStatus: tx.state, txError: '', pixCode: tx.pixCode,
      txOld: cur.txHash ? [...(cur.txOld ?? []), pack(cur)].slice(-5) : cur.txOld,
    });
    await settle(id, tx);
    return;
  }
  alertOwner({ kind: 'pix', key: 'sem-pix', title: '🔴 Cliente ficou sem Pix', lines: [`Pedido ${id}, ${money(o.total)}.`, ...errors] });
  await patchPayment(id, { txError: errors.join(' ') });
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
    const kind = e instanceof GatewayError ? e.kind : 'unknown';
    const msg = e instanceof GatewayError ? e.message : 'Falha ao cobrar o cartão.';
    console.error('[ironpay] cartão', id, msg);
    alertOwner({ kind: 'pix', key: 'cartao', title: '🔴 Erro ao cobrar no cartão', lines: [`Pedido ${id}, ${money(o.total)}.`, msg] });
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
  const cfg = await DB.config.get();
  if (!o?.payment.txHash || !canCheck(cfg, o.payment.gateway)) return;
  const tx = await getTx(o.payment.gateway, o.payment.txHash);
  await patchPayment(id, { txStatus: tx.state });
  await settle(id, tx);
  if (tx.state === 'failed' && o.payment.method === 'card' && (await DB.orders.get(id))?.status === 'pix_pending') {
    await patchPayment(id, { txError: 'Cartão recusado.' });
    await setOrderStatus(id, 'canceled');
    return;
  }
  // códigos Pix anteriores do mesmo pedido também podem ter sido pagos
  if (tx.state !== 'paid') for (const h of o.payment.txOld ?? []) {
    const [g, hash] = unpack(h);
    if (!canCheck(cfg, g)) continue;
    const old = await getTx(g, hash);
    if (old.state === 'paid') { await settle(id, old); break; }
  }
}

/**
 * Pergunta ao gateway como está a cobrança. É a única coisa que confirma um pagamento:
 * o aviso (postback) não tem assinatura, então serve só de campainha.
 */
export const syncPayment = (id: string) => inLine(id, () => syncNow(id));

/** Versão para a página do pedido: no máximo uma consulta a cada 10 s por pedido, sem derrubar a tela se falhar. */
export async function syncSoft(o: Order) {
  if (o.status !== 'pix_pending' || !o.payment.txHash || !canCheck(await DB.config.get(), o.payment.gateway)) return;
  if (await tooMany('consulta:' + o.id, 1, 10_000)) return;
  await syncPayment(o.id).catch((e) => {
    const why = e instanceof GatewayError ? e.message : 'falhou';
    console.error(`[${o.payment.gateway ?? 'ironpay'}] consulta`, o.id, why);
    // uma falha solta é normal e a loja confere de novo; várias seguidas atrasam a confirmação dos pagos
    alertOwner({ kind: 'pix', key: 'consulta:' + (o.payment.gateway ?? 'ironpay'), min: 5, title: `🟡 A ${GATEWAY_LABEL[o.payment.gateway ?? 'ironpay']} não está confirmando pagamentos`, lines: ['Pedido pago pode demorar a virar “Pago”.', why] });
  });
}
