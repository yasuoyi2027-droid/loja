// Acesso aos dados da loja (SQLite — ver sqlite.ts).
import crypto from 'node:crypto';
import { kvGet, kvSet, sql } from './sqlite';
import { DEFAULT_CATALOG, type Catalog } from '@/data/products';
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
  discount: number;
  total: number;
  note?: string;
  payment: {
    method: 'pix' | 'card'; pixCode?: string; paidAt?: string;
    gateway?: 'ironpay';
    txHash?: string; // cobrança atual no gateway
    txAt?: string;
    txStatus?: 'paid' | 'pending' | 'failed' | 'refunded';
    txOld?: string[]; // códigos Pix anteriores, que ainda podem ser pagos
    txError?: string; // último problema, mostrado no painel
  };
  stockHeld?: boolean; // as unidades deste pedido estão fora do estoque
  expired?: boolean; // cancelado por falta de pagamento no prazo
  reminderAt?: string; // lembrete de pagamento já enviado
  returns?: ReturnRequest[];
};

export type Config = {
  pixel: { metaId?: string; tiktokId?: string; events: Record<string, boolean> };
  gateway: {
    provider: 'ironpay' | 'mercadopago' | 'pagarme' | 'asaas' | 'maree' | 'custom';
    publicKey?: string;
    secretKey?: string;
    offerHash?: string; // IronPay: oferta e produto usados em toda cobrança
    productHash?: string;
    webhookSecret?: string;
    pixEnabled: boolean;
    cardEnabled: boolean;
  };
  email: {
    resendApiKey?: string;
    fromEmail?: string;
    fromName?: string;
    notifyEmail?: string; // quem recebe o aviso de venda
    templates: { received: boolean; reminder: boolean; paid: boolean; shipped: boolean; delivered: boolean; newSale: boolean };
  };
  carrier: {
    name: string;
    baseUrl?: string;
    apiKey?: string;
    totalDays: number;
    cnpj?: string;
    address?: string;
    phone?: string; // DDD + número, só dígitos. Vazio = usa o contato da loja
    inboundKeyHash?: string; // chave que o seu sistema usa para falar com a loja (só o hash é guardado)
    inboundKeyHint?: string;
  };
  store: {
    name: string;
    supportEmail: string;
    supportWhatsapp: string;
    promoText: string;
    siteUrl?: string; // usado nos links dos e-mails
    campaignName?: string; // ex.: "12.12"; vazio = sem campanha
    campaignEnds?: string; // AAAA-MM-DD, último dia da campanha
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
};
export type ReviewData = {
  rating: number; // nota média exibida
  total: number; // total de avaliações exibido
  sold: string; // "10mil+", "320"… vazio = não mostra
  items: Review[];
};

export const DEFAULT_REVIEWS: ReviewData = {
  rating: 4.9,
  total: 6100,
  sold: '10mil+',
  items: [
    {
      id: 'seed-1',
      user: 't*****7',
      rating: 5,
      variation: 'ARCOS DOURADO',
      date: '2026-11-28',
      text: 'Ele é lindo, opção de parede ou de pé, parece ter muita qualidade, veio muito bem embalado.',
      photos: ['/images/produto/r1.webp', '/images/produto/r2.webp', '/images/produto/r3.webp'],
    },
  ],
};

export const DEFAULT_CONFIG: Config = {
  pixel: {
    metaId: '',
    tiktokId: '',
    events: { PageView: true, ViewContent: true, AddToCart: true, InitiateCheckout: true, AddPaymentInfo: true, Purchase: true, PurchaseOnPixGenerated: false },
  },
  gateway: { provider: 'ironpay', publicKey: '', secretKey: '', offerHash: '', productHash: '', webhookSecret: '', pixEnabled: true, cardEnabled: true },
  email: {
    resendApiKey: '',
    fromEmail: 'contato@achadinhoshow.com.br',
    fromName: 'AchadinhoShow',
    notifyEmail: '',
    templates: { received: true, reminder: true, paid: true, shipped: true, delivered: true, newSale: true },
  },
  carrier: { name: 'Transportadora RN', baseUrl: '', apiKey: '', totalDays: 45, cnpj: '00021607000158', address: 'Rua Padre Taddei, 10 - Pari, São Paulo - SP, 03028-020', phone: '11972182122', inboundKeyHash: '', inboundKeyHint: '' },
  store: {
    name: 'AchadinhoShow',
    supportEmail: 'suporte@achadinhoshow.com.br',
    supportWhatsapp: '5511921880012',
    promoText: '🔥 CUPOM JÁ APLICADO NO PIX · FRETE COM DESCONTO · ENTREGA EM TODO O BRASIL',
    siteUrl: '',
    campaignName: '',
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

const parse = (r: unknown) => JSON.parse((r as { doc: string }).doc) as Order;

function saveOrder(o: Order) {
  sql().prepare('UPDATE orders SET tracking = ?, status = ?, doc = ? WHERE id = ?').run(o.trackingCode || null, o.status, JSON.stringify(o), o.id);
}

/** Soma (ou subtrai) unidades do estoque. Chamar dentro de uma transação. */
function moveStock(items: Order['items'], sign: 1 | -1, strict: boolean) {
  const c = DB.catalog.get();
  for (const i of items) {
    const v = c.variants.find((x) => x.sku === i.sku);
    if (!v) continue;
    if (strict && sign < 0 && v.stock < i.qty) throw new StockError(v.name, v.stock);
    v.stock = Math.max(0, v.stock + sign * i.qty);
  }
  kvSet('catalog', c);
}

export const DB = {
  orders: {
    list: () => sql().prepare('SELECT doc FROM orders ORDER BY created_at DESC').all().map(parse),
    byStatus: (status: OrderStatus) => sql().prepare('SELECT doc FROM orders WHERE status = ? ORDER BY created_at DESC').all(status).map(parse),
    get: (id: string) => { const r = sql().prepare('SELECT doc FROM orders WHERE id = ?').get(id); return r ? parse(r) : undefined; },
    byTracking: (code: string) => { const r = sql().prepare('SELECT doc FROM orders WHERE tracking = ?').get(code); return r ? parse(r) : undefined; },
    /** Grava o pedido e tira as unidades do estoque na mesma transação. Lança StockError se faltar. */
    place: (o: Order) =>
      sql().transaction(() => {
        moveStock(o.items, -1, true);
        const saved = { ...o, stockHeld: true };
        sql().prepare('INSERT INTO orders (id, tracking, created_at, status, doc) VALUES (?, ?, ?, ?, ?)').run(o.id, o.trackingCode || null, o.createdAt, o.status, JSON.stringify(saved));
        return saved;
      }).immediate(),
    /** Atualiza o pedido. Cancelar devolve as unidades ao estoque; reativar tira de novo. */
    update: (id: string, patch: Partial<Order>): Order | null =>
      sql().transaction(() => {
        const cur = DB.orders.get(id);
        if (!cur) return null;
        const next: Order = { ...cur, ...patch };
        if (next.status === 'canceled' && cur.status !== 'canceled' && cur.stockHeld) { moveStock(cur.items, 1, false); next.stockHeld = false; }
        if (next.status !== 'canceled' && cur.status === 'canceled' && cur.stockHeld === false) { moveStock(cur.items, -1, false); next.stockHeld = true; }
        saveOrder(next);
        return next;
      }).immediate(),
  },
  catalog: {
    get: (): Catalog => {
      const c = kvGet<Partial<Catalog>>('catalog') ?? {};
      const D = DEFAULT_CATALOG;
      return structuredClone({ ...D, ...c, slug: D.slug, freight: { ...D.freight, ...c.freight, regions: { ...D.freight.regions, ...(c.freight?.regions ?? {}) } } });
    },
    /** Salva a edição do painel sem perder vendas feitas enquanto a tela estava aberta: estoque entra como diferença. */
    save: (next: Catalog, stockSeen: Record<string, number>) =>
      sql().transaction(() => {
        const cur = DB.catalog.get();
        const variants = next.variants.map((v) => {
          const now = cur.variants.find((x) => x.sku === v.sku);
          const seen = stockSeen[v.sku];
          return now && typeof seen === 'number' ? { ...v, stock: Math.max(0, now.stock + (v.stock - seen)) } : v;
        });
        const saved = { ...next, variants };
        kvSet('catalog', saved);
        return saved;
      }).immediate(),
  },
  reviews: {
    get: (): ReviewData => {
      const r = kvGet<Partial<ReviewData>>('reviews') ?? {};
      return { ...DEFAULT_REVIEWS, ...r, items: Array.isArray(r.items) ? r.items : DEFAULT_REVIEWS.items };
    },
    set: (r: ReviewData) => { kvSet('reviews', r); return r; },
  },
  config: {
    // mescla com os padrões para que chaves novas nunca fiquem indefinidas em configs antigas
    get: (): Config => {
      const c = kvGet<Partial<Config>>('config') ?? {};
      const D = DEFAULT_CONFIG;
      return {
        pixel: { ...D.pixel, ...c.pixel, events: { ...D.pixel.events, ...(c.pixel?.events ?? {}) } },
        gateway: { ...D.gateway, ...c.gateway },
        email: { ...D.email, ...c.email, templates: { ...D.email.templates, ...(c.email?.templates ?? {}) } },
        carrier: { ...D.carrier, ...c.carrier },
        store: { ...D.store, ...c.store },
      };
    },
    patch: (patch: { [K in keyof Config]?: Partial<Config[K]> }) =>
      sql().transaction(() => {
        const curr = DB.config.get();
        const next: Config = {
          pixel: { ...curr.pixel, ...patch.pixel, events: { ...curr.pixel.events, ...(patch.pixel?.events ?? {}) } },
          gateway: { ...curr.gateway, ...patch.gateway },
          email: { ...curr.email, ...patch.email, templates: { ...curr.email.templates, ...(patch.email?.templates ?? {}) } },
          carrier: { ...curr.carrier, ...patch.carrier },
          store: { ...curr.store, ...patch.store },
        };
        kvSet('config', next);
        return next;
      }).immediate(),
  },
};

export function makeOrderId() {
  const t = Date.now().toString(36).toUpperCase();
  // parte aleatória criptográfica: o número do pedido também serve de chave de consulta pública
  const r = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `AS${t}${r}`;
}

/** Código de rastreio da transportadora, gerado junto com o pedido. Único entre os pedidos existentes. */
export function makeTrackingCode() {
  for (;;) {
    const nine = String(crypto.randomInt(0, 1_000_000_000)).padStart(9, '0');
    const code = `RN${nine}${rnCheckDigit(nine)}`;
    if (!DB.orders.byTracking(code)) return code;
  }
}

export const newEventId = () => crypto.randomBytes(6).toString('hex');
