// Acesso aos dados da loja (SQL em sqlite.ts).
import crypto from 'node:crypto';
import { db, kvGet, kvSet, tx } from './sqlite';
import { DEFAULT_CATALOG, RETIRED_IMAGES, type Catalog } from '@/data/products';
import { DEFAULT_OPTIONS, type DeliveryOption, type OrderDelivery } from './delivery';
import type { UtmifySale } from './utmify';
import { rnCheckDigit, type TrackingEvent, type OrderStatus } from './tracking';

export type ReturnKind = 'troca' | 'devolucao' | 'defeito';
export type ReturnStatus = 'aberto' | 'aprovado' | 'recebido' | 'concluido' | 'recusado';
export type ReturnRequest = {
  id: string;
  createdAt: string;
  updatedAt: string;
  kind: ReturnKind;
  status: ReturnStatus;
  reason: string;
  source: 'cliente' | 'loja';
  refund?: number; // valor devolvido ao cliente
  refundedAt?: string;
  note?: string; // anotação interna
};

export type Order = {
  id: string;
  createdAt: string;
  status: OrderStatus;
  trackingCode?: string;
  events?: TrackingEvent[]; // movimentações reais (sistema, admin ou API da transportadora)
  customer: { name: string; phone: string; email: string; cpf?: string };
  address: {
    cep: string; state: string; city: string; neighborhood: string;
    street: string; number: string; complement?: string; extra?: string;
  };
  items: Array<{ sku: string; title: string; variant: string; qty: number; price: number }>;
  subtotal: number;
  freight: number;
  delivery?: OrderDelivery; // opção escolhida e data prometida. Pedidos antigos não têm: vale carrier.totalDays
  discount: number;
  total: number;
  note?: string;
  payment: {
    method: 'pix' | 'card'; pixCode?: string; paidAt?: string;
    gateway?: 'ironpay' | 'paradise' | 'fruitfy' | 'atomicfy';
    txHash?: string; // cobrança atual no gateway
    txAt?: string;
    txExpires?: string; // até quando o código Pix vale, quando o gateway informa
    txStatus?: 'paid' | 'pending' | 'failed' | 'refunded';
    txOld?: string[]; // códigos Pix anteriores, que ainda podem ser pagos (os da Paradise começam com "paradise:")
    txError?: string; // último problema, mostrado no painel
  };
  stockHeld?: boolean; // as unidades deste pedido estão fora do estoque
  expired?: boolean; // cancelado por falta de pagamento no prazo
  reminderAt?: string; // lembrete de pagamento já enviado
  progressAt?: string; // último aviso automático de prazo enviado ao cliente
  termWarned?: 'near' | 'late'; // a loja já foi avisada de que o prazo está acabando ou acabou
  returns?: ReturnRequest[];
  ad?: { fbp?: string; fbc?: string; ip?: string; ua?: string }; // para avisar a compra ao Meta; apagado depois do envio
  metaSentAt?: string; // compra já avisada ao Meta pelo servidor
  utmify?: UtmifySale; // origem da venda e última situação enviada à UTMify
  holdShip?: boolean; // não marcar como enviado sozinho
  visit?: { day: string; id: string }; // visita que gerou o pedido, para o funil
};

export type Config = {
  pixel: { metaId?: string; metaToken?: string; tiktokId?: string; utmifyToken?: string; events: Record<string, boolean> };
  gateway: {
    provider: 'ironpay' | 'paradise' | 'fruitfy' | 'atomicfy' | 'mercadopago' | 'pagarme' | 'asaas' | 'maree' | 'custom';
    publicKey?: string;
    secretKey?: string;
    paradiseKey?: string; // separada: trocar de gateway não perde a chave do outro
    fruitfyToken?: string; // Fruitfy: token Bearer da API (segredo)
    fruitfyStore?: string; // Fruitfy: UUID da loja (header Store-Id)
    fruitfyProduct?: string; // Fruitfy: UUID do produto usado em toda cobrança
    atomicfyKey?: string; // AtomicfyPag: chave secreta (x-api-key)
    payeeName?: string; // recebedor que o banco mostra no Pix do gateway principal; vazio = sem mensagem na tela do Pix
    backup: boolean; // o gateway escolhido falhou: gera o Pix no outro que tiver chave salva
    offerHash?: string; // IronPay: oferta e produto usados em toda cobrança
    productHash?: string;
    webhookSecret?: string;
    pixEnabled: boolean;
    cardOn: boolean; // desligado = aparece no checkout como indisponível no momento
  };
  email: {
    resendApiKey?: string;
    fromEmail?: string;
    fromName?: string;
    notifyEmail?: string; // quem recebe o aviso de venda
    // code, shipped, movement e delivered são da transportadora
    templates: { received: boolean; reminder: boolean; paid: boolean; code: boolean; shipped: boolean; movement: boolean; progress: boolean; delivered: boolean; newSale: boolean };
    progressDays: number; // aviso de prazo: dias sem novidade até o próximo e-mail
  };
  carrier: {
    name: string;
    baseUrl?: string;
    apiKey?: string;
    totalDays: number; // prazo, a partir da postagem, dos pedidos feitos antes das opções de entrega
    autoShip: boolean; // marca como enviado no dia seguinte ao pagamento
    autoShipHour: number; // a partir de que hora (Brasília)
    cnpj?: string;
    address?: string;
    phone?: string; // DDD + número, só dígitos. Vazio = usa o contato da loja
    sacEmail?: string; // SAC mostrado no site e resposta dos e-mails de rastreio. Vazio = e-mail do suporte da loja
    domain?: string; // domínio próprio do site da transportadora, sem https nem www
    domainOn?: boolean; // já conferido: os links passam a usar o domínio
    inboundKeyHash?: string; // chave que o seu sistema usa para falar com a loja (só o hash é guardado)
    inboundKeyHint?: string;
  };
  alerts: { telegramToken?: string; telegramChat?: string; telegramName?: string; pix: boolean; login: boolean; site: boolean }; // avisos ao dono pelo Telegram
  delivery: { options: DeliveryOption[] };
  store: {
    name: string;
    supportEmail: string;
    supportWhatsapp: string;
    siteUrl?: string; // usado nos links dos e-mails
    promoName?: string; // nome da promoção mostrado na loja; vazio = sem promoção
    campaignEnds?: string; // AAAA-MM-DD, último dia da campanha
    promoCoupon?: string; // código do cupom da campanha: dá nome ao desconto que já está no preço; vazio = sem cupom
    expireDays: number; // cancela pedido não pago depois de N dias (0 = nunca)
    reminderHours: number; // lembra o cliente depois de N horas sem pagar (0 = nunca)
    companyName?: string;
    cnpj?: string;
    companyAddress?: string;
  };
};

/** Avaliação exibida na loja. Cadastrada pelo lojista em /admin/avaliacoes. */
export type Review = {
  id: string;
  user: string;
  rating: number; // 1..5
  variation?: string;
  date: string; // AAAA-MM-DD
  text: string;
  photos: string[];
  source?: string; // compra feita em outro site: "Shopee"
};
export type ReviewData = {
  rating: number; // nota média exibida
  total: number; // total de avaliações exibido
  sold: string; // "10mil+", "320"… vazio = não mostra
  response: number; // % de resposta no chat, no cartão da loja; 0 = não mostra
  items: Review[];
  shopeeAdded?: boolean; // as avaliações da Shopee já entraram na lista salva (apagar uma no painel não a traz de volta)
  sourceName: string; // site de onde vêm nota, total e vendidos; vazio = números da própria loja
};

/** Avaliações de clientes do anúncio da loja na Shopee, com o texto e a foto que cada um enviou. */
const SHOPEE_REVIEWS: Review[] = [
  {
    id: 'shopee-1',
    user: 'thezoebrasil',
    rating: 5,
    variation: 'Base Reta - Bronze',
    date: '2026-11-06',
    text: 'Maravilhoso como sempre já é minha terceira compra com a Lopazzi e é o maior sucesso por aqui sempre chegando antes do prazo e chega certinho sem quebra ou danificações',
    photos: ['/images/avaliacoes/a1.webp'],
    source: 'Shopee',
  },
  {
    id: 'shopee-2',
    user: 'adrianasalles2',
    rating: 5,
    variation: 'Retangular - Dourado',
    date: '2026-10-28',
    text: 'Qualidade: vocês nao tao entendendo a qualidade é perfeita e espelho de milhões viu',
    photos: ['/images/avaliacoes/a2.webp'],
    source: 'Shopee',
  },
  {
    id: 'shopee-3',
    user: 'silviamendes1000',
    rating: 5,
    variation: 'Retangular - Dourado',
    date: '2026-08-11',
    text: 'Qualidade: excelente\nLuz: led com 3 cores são perfeitas\nCor: as cores mudam com o botão\nComprei sem medo.... E maravilhoso e cheguei bem antes do prazo',
    photos: ['/images/avaliacoes/a3.webp'],
    source: 'Shopee',
  },
  {
    id: 'shopee-4',
    user: 'c*****a',
    rating: 5,
    variation: 'Base Reta - Dourado',
    date: '2026-08-10',
    text: 'Qualidade: excelente qualidade\nLuz: financiamento dos leds excelente\nCor: linda cor\nPodem comprar sem medo, entrega rápida, excelente atendimento. Melhor comprar que fiz da shopee. Espelho lindo e grande. Estava sem tomada na hora do vídeo mais os pede funcionou bem, pode comprar que vai amar',
    photos: ['/images/avaliacoes/a4.webp'],
    source: 'Shopee',
  },
  {
    id: 'shopee-5',
    user: 'npdxa43360t83wibr23vg2tda9ay',
    rating: 5,
    variation: 'Base Reta - Dourado',
    date: '2026-07-22',
    text: 'Qualidade: O espelho é de ótima qualidade e chegou sem danos.\nLuz: O LED tem três intensidades e ajuda bastante no visual.\nCor: As cores do espelho são bonitas e compõe o ambiente.',
    photos: ['/images/avaliacoes/a5.webp'],
    source: 'Shopee',
  },
];

export const DEFAULT_REVIEWS: ReviewData = {
  rating: 4.9,
  total: 6100,
  sold: '10mil+',
  response: 94,
  sourceName: 'Shopee',
  items: [
    {
      id: 'seed-1',
      user: 't*****7',
      rating: 5,
      variation: 'ARCOS DOURADO',
      date: '2026-11-28',
      text: 'Ele é lindo, opção de parede ou de pé, parece ter muita qualidade, veio muito bem embalado.',
      photos: [],
      source: 'Shopee',
    },
    ...SHOPEE_REVIEWS,
  ],
  shopeeAdded: true,
};

export const DEFAULT_CONFIG: Config = {
  pixel: {
    metaId: '',
    metaToken: '',
    tiktokId: '',
    utmifyToken: '',
    events: { PageView: true, ViewContent: true, AddToCart: true, InitiateCheckout: true, AddPaymentInfo: true, Purchase: true, PurchaseOnPixGenerated: false },
  },
  gateway: { provider: 'ironpay', publicKey: '', secretKey: '', paradiseKey: '', fruitfyToken: '', fruitfyStore: '', fruitfyProduct: '', atomicfyKey: '', payeeName: '', backup: true, offerHash: '', productHash: '', webhookSecret: '', pixEnabled: true, cardOn: false },
  email: {
    resendApiKey: '',
    fromEmail: 'contato@achadinhoshow.com.br',
    fromName: 'AchadinhoShow',
    notifyEmail: '',
    templates: { received: true, reminder: true, paid: true, code: true, shipped: true, movement: true, progress: true, delivered: true, newSale: true },
    progressDays: 7,
  },
  carrier: { name: 'Transportadora RN', baseUrl: '', apiKey: '', totalDays: 45, autoShip: true, autoShipHour: 18, cnpj: '00021607000158', address: 'Rua Padre Taddei, 10 - Pari, São Paulo - SP, 03028-020', phone: '11972182122', sacEmail: 'sac@transportadorarns.shop', domain: 'transportadorarns.shop', domainOn: false, inboundKeyHash: '', inboundKeyHint: '' },
  alerts: { telegramToken: '', telegramChat: '', telegramName: '', pix: true, login: true, site: true },
  delivery: { options: DEFAULT_OPTIONS },
  store: {
    name: 'AchadinhoShow',
    supportEmail: 'suporte@achadinhoshow.com.br',
    supportWhatsapp: '5511921880012',
    siteUrl: 'https://achadinhoshow.shop',
    promoName: 'Black Friday Prorrogada',
    promoCoupon: 'PRORROGABLACK',
    campaignEnds: '',
    expireDays: 5,
    reminderHours: 6,
    companyName: '',
    cnpj: '22301333000193',
    companyAddress: 'Avenida Rangel Pestana, 12 - Brás, São Paulo - SP, 01017-000',
  },
};

export class StockError extends Error {
  constructor(public variant: string, public left: number) { super('stock'); }
}

type Row = { doc: string };
const parse = (r: Row) => JSON.parse(r.doc) as Order;

/** Soma (ou subtrai) unidades do estoque. Chamar dentro de uma transação. */
async function moveStock(items: Order['items'], sign: 1 | -1, strict: boolean) {
  const c = await DB.catalog.get();
  for (const i of items) {
    const v = c.variants.find((x) => x.sku === i.sku) ?? c.extras.find((x) => x.sku === i.sku);
    if (!v) continue;
    if (strict && sign < 0 && v.stock < i.qty) throw new StockError(v.name, v.stock);
    v.stock = Math.max(0, v.stock + sign * i.qty);
  }
  await kvSet('catalog', c);
}

export const DB = {
  orders: {
    list: async () => (await db.all<Row>('SELECT doc FROM orders ORDER BY created_at DESC')).map(parse),
    byStatus: async (status: OrderStatus) => (await db.all<Row>('SELECT doc FROM orders WHERE status = ? ORDER BY created_at DESC', status)).map(parse),
    /** Pedidos ainda não pagos deste CPF, feitos a partir de `since`, do mais novo para o mais antigo. */
    openByCpf: async (cpf: string, since: string) => (await db.all<Row>("SELECT doc FROM orders WHERE status = 'pix_pending' AND created_at >= ? AND json_extract(doc, '$.customer.cpf') = ? ORDER BY created_at DESC LIMIT 20", since, cpf)).map(parse),
    get: async (id: string): Promise<Order | undefined> => { const r = await db.get<Row>('SELECT doc FROM orders WHERE id = ?', id); return r ? parse(r) : undefined; },
    byTracking: async (code: string): Promise<Order | undefined> => { const r = await db.get<Row>('SELECT doc FROM orders WHERE tracking = ?', code); return r ? parse(r) : undefined; },
    /** Grava o pedido e tira as unidades do estoque na mesma transação. Lança StockError se faltar. */
    place: (o: Order) =>
      tx(async () => {
        await moveStock(o.items, -1, true);
        const saved = { ...o, stockHeld: true };
        await db.run('INSERT INTO orders (id, tracking, created_at, status, doc) VALUES (?, ?, ?, ?, ?)', o.id, o.trackingCode || null, o.createdAt, o.status, JSON.stringify(saved));
        return saved;
      }),
    /**
     * Lê o pedido e aplica a mudança na mesma transação: `fn` recebe o pedido como está agora e devolve o que muda, ou null para não mexer.
     * Use quando a mudança depende do valor atual. Cancelar devolve as unidades ao estoque; reativar tira de novo.
     */
    change: (id: string, fn: (cur: Order) => Partial<Order> | null): Promise<{ order: Order; changed: boolean } | null> =>
      tx(async () => {
        const cur = await DB.orders.get(id);
        if (!cur) return null;
        const patch = fn(cur);
        if (!patch) return { order: cur, changed: false };
        const next: Order = { ...cur, ...patch };
        if (next.status === 'canceled' && cur.status !== 'canceled' && cur.stockHeld) { await moveStock(cur.items, 1, false); next.stockHeld = false; }
        if (next.status !== 'canceled' && cur.status === 'canceled' && cur.stockHeld === false) { await moveStock(cur.items, -1, false); next.stockHeld = true; }
        await db.run('UPDATE orders SET tracking = ?, status = ?, doc = ? WHERE id = ?', next.trackingCode || null, next.status, JSON.stringify(next), next.id);
        return { order: next, changed: true };
      }),
    update: async (id: string, patch: Partial<Order>): Promise<Order | null> => (await DB.orders.change(id, () => patch))?.order ?? null,
  },
  catalog: {
    get: async (): Promise<Catalog> => {
      const c = (await kvGet<Partial<Catalog>>('catalog')) ?? {};
      const D = DEFAULT_CATALOG;
      const kept = (c.images ?? []).filter((x) => !RETIRED_IMAGES.includes(x));
      return structuredClone({ ...D, ...c, slug: D.slug, images: kept.length ? kept : D.images, freight: { ...D.freight, ...c.freight, regions: { ...D.freight.regions, ...(c.freight?.regions ?? {}) } } });
    },
    /** Salva a edição do painel sem perder vendas feitas enquanto a tela estava aberta: estoque entra como diferença. */
    save: (next: Catalog, stockSeen: Record<string, number>) =>
      tx(async () => {
        const cur = await DB.catalog.get();
        const merge = <T extends { sku: string; stock: number }>(list: T[], before: T[]) => list.map((v) => {
          const now = before.find((x) => x.sku === v.sku);
          const seen = stockSeen[v.sku];
          return now && typeof seen === 'number' ? { ...v, stock: Math.max(0, now.stock + (v.stock - seen)) } : v;
        });
        const saved = { ...next, variants: merge(next.variants, cur.variants), extras: merge(next.extras, cur.extras) };
        await kvSet('catalog', saved);
        return saved;
      }),
  },
  reviews: {
    get: async (): Promise<ReviewData> => {
      const r = (await kvGet<Partial<ReviewData>>('reviews')) ?? {};
      const saved = Array.isArray(r.items) ? r.items : null;
      const list = !saved ? DEFAULT_REVIEWS.items : r.shopeeAdded ? saved : [...saved, ...SHOPEE_REVIEWS].sort((a, b) => b.date.localeCompare(a.date));
      const items = list.map((x) =>
        // a avaliação inicial veio do anúncio, e as fotos dela eram imagens de divulgação
        x.id === 'seed-1' ? { ...x, source: 'Shopee', photos: x.photos.filter((p) => !/^\/images\/produto\/r[123]\.webp$/.test(p)) } : x);
      const sourceName = (r.sourceName ?? DEFAULT_REVIEWS.sourceName).replace(/^Lopazzi na /, '');
      return structuredClone({ ...DEFAULT_REVIEWS, ...r, sourceName, items, shopeeAdded: true });
    },
    set: (r: ReviewData) => kvSet('reviews', r),
  },
  config: {
    // mescla com os padrões para que chaves novas nunca fiquem indefinidas em configs antigas
    get: async (): Promise<Config> => {
      const c = (await kvGet<Partial<Config>>('config')) ?? {};
      const D = DEFAULT_CONFIG;
      const store = { ...D.store, ...c.store };
      if (c.store && c.store.promoCoupon === undefined) store.promoName = D.store.promoName; // salvo antes de existir o cupom: entra a campanha atual
      return {
        pixel: { ...D.pixel, ...c.pixel, events: { ...D.pixel.events, ...(c.pixel?.events ?? {}) } },
        gateway: { ...D.gateway, ...c.gateway },
        email: { ...D.email, ...c.email, templates: { ...D.email.templates, ...(c.email?.templates ?? {}) } },
        carrier: { ...D.carrier, ...c.carrier },
        alerts: { ...D.alerts, ...c.alerts },
        delivery: { options: structuredClone(c.delivery?.options?.length ? c.delivery.options : D.delivery.options) },
        store,
      };
    },
    patch: (patch: { [K in keyof Config]?: Partial<Config[K]> }) =>
      tx(async () => {
        const curr = await DB.config.get();
        const next: Config = {
          pixel: { ...curr.pixel, ...patch.pixel, events: { ...curr.pixel.events, ...(patch.pixel?.events ?? {}) } },
          gateway: { ...curr.gateway, ...patch.gateway },
          email: { ...curr.email, ...patch.email, templates: { ...curr.email.templates, ...(patch.email?.templates ?? {}) } },
          carrier: { ...curr.carrier, ...patch.carrier },
          alerts: { ...curr.alerts, ...patch.alerts },
          delivery: { ...curr.delivery, ...patch.delivery },
          store: { ...curr.store, ...patch.store },
        };
        await kvSet('config', next);
        return next;
      }),
  },
};

export function makeOrderId() {
  const t = Date.now().toString(36).toUpperCase();
  // parte aleatória criptográfica: o número do pedido também serve de chave de consulta pública
  const r = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `AS${t}${r}`;
}

/** Código de rastreio da transportadora, gerado junto com o pedido. Único entre os pedidos existentes. */
export async function makeTrackingCode() {
  for (;;) {
    const nine = String(crypto.randomInt(0, 1_000_000_000)).padStart(9, '0');
    const code = `RN${nine}${rnCheckDigit(nine)}`;
    if (!(await DB.orders.byTracking(code))) return code;
  }
}

export const newEventId = () => crypto.randomBytes(6).toString('hex');
