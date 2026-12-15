// Etapas e rótulos compartilhados entre admin, API e páginas públicas (sem dependência de servidor).

export const TRACKING_STAGES = [
  'Pedido recebido',
  'Pagamento confirmado',
  'Em preparação no centro de distribuição',
  'Nota fiscal emitida',
  'Objeto postado',
  'Em trânsito interestadual',
  'Chegada no hub regional',
  'Em trânsito para a base local',
  'Chegada na base local',
  'Saída para entrega',
  'Objeto entregue',
] as const;

export type OrderStatus = 'pix_pending' | 'paid' | 'shipped' | 'delivered' | 'canceled';

export const ORDER_STATUSES: OrderStatus[] = ['pix_pending', 'paid', 'shipped', 'delivered', 'canceled'];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pix_pending: 'Aguardando pagamento',
  paid: 'Pago',
  shipped: 'Enviado',
  delivered: 'Entregue',
  canceled: 'Cancelado',
};

export const STATUS_TONE: Record<OrderStatus, string> = {
  pix_pending: 'bg-amber-100 text-amber-800',
  paid: 'bg-emerald-100 text-emerald-800',
  shipped: 'bg-sky-100 text-sky-800',
  delivered: 'bg-gray-200 text-gray-800',
  canceled: 'bg-rose-100 text-rose-800',
};

export type TrackingEvent = { id: string; date: string; status: string; location?: string; source: 'system' | 'manual' | 'carrier' };

// Marcos mostrados na barra de progresso pública
export const MILESTONES: { key: OrderStatus | 'created'; label: string }[] = [
  { key: 'created', label: 'Pedido' },
  { key: 'paid', label: 'Pago' },
  { key: 'shipped', label: 'Enviado' },
  { key: 'delivered', label: 'Entregue' },
];

export function milestoneIndex(status: string): number {
  if (status === 'delivered') return 3;
  if (status === 'shipped') return 2;
  if (status === 'paid') return 1;
  return 0;
}

// ── Código de rastreio da transportadora ────────────────────────────────────
// Formato próprio: RN + 9 dígitos + 1 dígito verificador (ex.: RN4827193055). O dígito pega erro de digitação.
// De propósito NÃO segue o padrão dos Correios (AA000000000BR), para o cliente não consultar no lugar errado.
export const normalizeCode = (v: unknown) => String(v ?? '').toUpperCase().replace(/[\s.]/g, '').slice(0, 60);

export function rnCheckDigit(nine: string): string {
  let sum = 0;
  for (let i = 0; i < nine.length; i++) sum += Number(nine[i]) * ((i % 8) + 2);
  return String((11 - (sum % 11)) % 10);
}
export const looksLikeRnCode = (c: string) => /^RN\d{1,12}$/.test(c);
export const isValidRnCode = (c: string) => /^RN\d{10}$/.test(c) && rnCheckDigit(c.slice(2, 11)) === c[11];

// Etapas mostradas na barra de progresso do site da transportadora
export const CARRIER_STEPS = ['Registrado', 'Preparação', 'Transporte', 'Em rota', 'Entregue'] as const;

/** Etapa atual, calculada só a partir do status real e das movimentações registradas. */
export function carrierStep(status: string, events: { status: string }[]): number {
  if (status === 'delivered') return 4;
  if (status === 'shipped') return events.some((e) => /sa[ií](da|u) para entrega/i.test(e.status)) ? 3 : 2;
  if (status === 'paid') return 1;
  return 0;
}

/** Contagem do prazo a partir da postagem registrada. Só datas: não diz nada sobre onde a encomenda está. */
export function deliveryTerm(events: { date: string; status: string }[] | undefined, totalDays: number, now = Date.now()) {
  const posted = events?.find((e) => /objeto postado/i.test(e.status));
  const start = posted ? new Date(posted.date).getTime() : NaN;
  if (isNaN(start)) return null;
  const limit = start + totalDays * 864e5;
  return { start, limit, day: Math.min(totalDays, Math.max(1, Math.ceil((now - start) / 864e5))), total: totalDays, late: now > limit };
}

export const fmtDateTime = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
