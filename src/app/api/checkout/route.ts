import { NextResponse, after } from 'next/server';
import { DB, makeOrderId, makeTrackingCode, StockError, type Order } from '@/lib/db';
import { notifyNewOrder } from '@/lib/orders';
import { clientIp, tooMany } from '@/lib/ratelimit';
import { cardProblem, validCpf, validEmail } from '@/lib/validators';
import { pixGateways } from '@/lib/gateway';
import { chargeCard, makePix, openPixOf } from '@/lib/payments';
import { publicOrigin } from '@/lib/origin';
import { activeOptions, promise } from '@/lib/delivery';
import { priceOrder } from '@/lib/pricing';
import { UFS } from '@/data/products';
import { dbMode, withLock } from '@/lib/sqlite';
import { isAdmin } from '@/lib/auth';
import { orderView } from '@/lib/order-view';
import { cleanAd, sendPurchase } from '@/lib/meta-capi';
import { cleanUtm, sendUtmify, utmifyReady } from '@/lib/utmify';
import { alertOwner } from '@/lib/telegram';
import { cleanVisitor, markVisit, visitOf } from '@/lib/visits';

export const maxDuration = 60; // o banco pode demorar até 45 s para aprovar um cartão

const clean = (v: unknown, max = 160) => String(v ?? '').trim().slice(0, max);
const digits = (v: unknown, max = 14) => String(v ?? '').replace(/\D/g, '').slice(0, max);

export async function POST(req: Request) {
  if (dbMode() === 'none') return NextResponse.json({ ok: false, error: 'A loja ainda não está recebendo pedidos. Tente mais tarde.' }, { status: 503 });
  // freio contra robô criando pedido em massa (cada pedido reserva estoque)
  const [busy, flood] = await Promise.all([tooMany('order:' + clientIp(req.headers), 12, 10 * 60_000), tooMany('order:*', 600, 10 * 60_000)]);
  if (busy || flood) {
    return NextResponse.json({ ok: false, error: 'Muitos pedidos em sequência. Aguarde alguns minutos e tente de novo.' }, { status: 429 });
  }
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'requisição inválida' }, { status: 400 });
  }

  try {
    const [cfg, catalog] = await Promise.all([DB.config.get(), DB.catalog.get()]);
    const method = body?.method;
    if (method !== 'pix' && method !== 'card') {
      return NextResponse.json({ ok: false, error: 'Escolha um método de pagamento.' }, { status: 400 });
    }
    if ((method === 'pix' && !cfg.gateway.pixEnabled) || (method === 'card' && (!cfg.gateway.cardOn || cfg.gateway.provider === 'paradise' || cfg.gateway.provider === 'fruitfy' || cfg.gateway.provider === 'atomicfy'))) {
      return NextResponse.json({ ok: false, error: 'Método de pagamento indisponível no momento.' }, { status: 400 });
    }

    // Preço: o servidor recalcula a partir do catálogo. Nada de preço/total vindo do navegador é usado.
    const uf = clean(body?.addr?.state, 2).toUpperCase();
    // opção de entrega: a escolhida ou, para telas abertas antes da mudança, a primeira ligada
    const options = activeOptions(cfg.delivery.options);
    const ship = body?.delivery ? options.find((o) => o.id === body.delivery) : options[0];
    if (!ship) return NextResponse.json({ ok: false, code: 'delivery', error: 'Esta opção de entrega saiu do ar. Escolha outra para continuar.' }, { status: 409 });
    const rawItems = Array.isArray(body?.items) ? body.items : [];
    const priced = priceOrder(catalog, rawItems.slice(0, 40).map((i: any) => ({ sku: String(i?.variantSku ?? ''), qty: Number(i?.qty) })), method, uf, ship.price);
    if (!priced) {
      return NextResponse.json({ ok: false, error: 'Carrinho inválido. Atualize a página e tente novamente.' }, { status: 400 });
    }

    const a = body?.addr ?? {};
    const customer = { name: clean(a.name, 120), phone: digits(a.phone, 11), email: clean(a.email, 160).toLowerCase(), cpf: digits(a.cpf, 11) };
    const address = {
      cep: digits(a.cep, 8), state: uf, city: clean(a.city, 80),
      neighborhood: clean(a.neighborhood, 80), street: clean(a.street, 140),
      number: a.noNumber ? 'S/N' : clean(a.number, 12),
      complement: clean(a.complement, 80), extra: clean(a.extra, 140),
    };
    const missing =
      customer.name.length < 3 || customer.phone.length < 10 ||
      !validEmail(customer.email) ||
      address.cep.length !== 8 || !UFS.includes(address.state) || !address.city || !address.street || !address.number;
    if (missing) {
      return NextResponse.json({ ok: false, error: 'Endereço incompleto. Revise seus dados de entrega.' }, { status: 400 });
    }
    if (!validCpf(customer.cpf)) {
      return NextResponse.json({ ok: false, error: 'CPF inválido. Confira os números.' }, { status: 400 });
    }
    // o preço mudou desde que a tela abriu: mostra o novo valor antes de fechar a compra
    if (typeof body?.expected === 'number' && Math.abs(body.expected - priced.total) > 0.009) {
      return NextResponse.json({ ok: false, code: 'price', error: 'O valor do pedido foi atualizado. Confira o novo total e toque em Fazer pedido de novo.' }, { status: 409 });
    }

    const charge = pixGateways(cfg).length > 0;
    const c = body?.card ?? {};
    const card = { number: digits(c.number, 19), holder: clean(c.holder, 80), month: Number(c.month), year: Number(c.year), cvv: digits(c.cvv, 4) };
    if (charge && method === 'card') {
      const problem = cardProblem(card);
      if (problem) return NextResponse.json({ ok: false, error: problem }, { status: 400 });
      // freio contra quem testa cartões roubados na loja
      if (await tooMany('card:' + clientIp(req.headers), 6, 30 * 60_000)) {
        return NextResponse.json({ ok: false, error: 'Muitas tentativas com cartão. Aguarde 30 minutos ou pague com Pix.' }, { status: 429 });
      }
    }

    const items = priced.lines.map((l) => ({ sku: l.sku, title: l.title, variant: l.name, qty: l.qty, price: l.unit }));
    const note = clean(body?.note, 200) || undefined;
    const place = async () => {
      const visitor = cleanVisitor(body?.visitor);
      const visit = visitor && !(await isAdmin()) ? visitOf(visitor) : undefined; // compra de teste do lojista não entra no funil
      const id = makeOrderId();
      const order: Order = {
        id,
        createdAt: new Date().toISOString(),
        status: 'pix_pending', // aguardando pagamento (só muda para "paid" com a confirmação do gateway)
        trackingCode: await makeTrackingCode(), // o cliente já acompanha pelo site da transportadora desde o pedido
        customer,
        address,
        items,
        subtotal: priced.itemsTotal,
        freight: priced.freight,
        delivery: promise(ship),
        discount: Math.round((priced.coupons + priced.pixDiscount) * 100) / 100,
        total: priced.total,
        note,
        payment: { method },
        visit,
        ad: cfg.pixel.metaToken ? cleanAd(body?.ad, clientIp(req.headers), req.headers.get('user-agent')) : undefined,
        utmify: utmifyReady(cfg) ? { utm: cleanUtm(body?.utm) } : undefined,
      };
      await DB.orders.place(order);
      if (visit) after(() => markVisit(visit, 'order').catch((e) => console.error('[funil]', e)));
      if (charge) {
        const origin = await publicOrigin();
        if (method === 'card') {
          const r = await chargeCard(id, card, origin);
          if (!r.ok) return NextResponse.json({ ok: false, code: 'card', error: r.error }, { status: 402 });
        } else await makePix(id, origin).catch((e) => { // o pedido já existe: o cliente gera o Pix na página dele
          console.error('[checkout] pix', id, e);
          alertOwner({ kind: 'pix', key: 'pix-erro', title: '🔴 Erro ao gerar o Pix', lines: [`Pedido ${id}.`, e instanceof Error ? e.message : 'sem detalhe'] });
        });
      } else alertOwner({ kind: 'pix', key: 'sem-gateway', title: '🔴 Pedido sem cobrança', lines: [`Pedido ${id}.`, 'Nenhum gateway com chave salva. Veja em Pagamento, no painel.'] });
      after(() => sendUtmify(id).catch((e) => console.error('[utmify]', e)));
      after(() => sendPurchase(id).catch((e) => console.error('[meta]', e))); // 1 Pix gerado = 1 compra; sem Pix ainda, não envia
      after(async () => { const o = await DB.orders.get(id); if (o?.status === 'pix_pending') await notifyNewOrder(o); });
      return NextResponse.json({ ok: true, orderId: id, total: order.total, trackingCode: order.trackingCode, view: await orderView((await DB.orders.get(id)) ?? order, cfg) });
    };
    if (method !== 'pix' || !charge) return await place();
    // Um Pix por compra: toque repetido, conexão que caiu ou a mesma compra feita de novo abrem o Pix que já existe.
    // A fila por CPF faz o segundo pedido esperar o primeiro terminar de gerar o código.
    return await withLock('compra:' + customer.cpf, 120_000, async () => {
      const open = await openPixOf({ customer, address, items, total: priced.total, delivery: ship.id }, cfg).catch((e) => { // a busca nunca impede a venda: sem ela, sai um Pix novo
        console.error('[checkout] pix aberto', e);
        alertOwner({ kind: 'site', key: 'pix-aberto', title: '🟡 Busca de Pix aberto falhou', lines: ['A venda seguiu normal, com um Pix novo.', e instanceof Error ? e.message : 'sem detalhe'] });
        return undefined;
      });
      if (!open) return place();
      if (note && note !== open.note) await DB.orders.update(open.id, { note });
      return NextResponse.json({ ok: true, orderId: open.id, total: open.total, trackingCode: open.trackingCode, view: await orderView(open, cfg) });
    });
  } catch (e) {
    if (e instanceof StockError) {
      return NextResponse.json({ ok: false, code: 'stock', error: e.left > 0 ? `Só restam ${e.left} unidades do modelo ${e.variant}. Ajuste a quantidade no carrinho.` : `O modelo ${e.variant} acabou de esgotar. Escolha outro para continuar.` }, { status: 409 });
    }
    console.error('[checkout]', e);
    alertOwner({ kind: 'site', key: 'checkout', title: '🔴 Erro no checkout', lines: ['O cliente não conseguiu fechar o pedido.', e instanceof Error ? e.message : 'sem detalhe'] });
    return NextResponse.json({ ok: false, error: 'Não foi possível registrar o pedido. Tente novamente.' }, { status: 500 });
  }
}
