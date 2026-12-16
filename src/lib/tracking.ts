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

/**
 * Contagem do prazo a partir da postagem registrada. Só datas: não diz nada sobre onde a encomenda está.
 * `until` (AAAA-MM-DD) é a data prometida na compra; sem ela, vale o número de dias.
 */
export function deliveryTerm(events: { date: string; status: string }[] | undefined, totalDays: number, until?: string, now = Date.now()) {
  const posted = events?.find((e) => /objeto postado/i.test(e.status));
  const start = posted ? new Date(posted.date).getTime() : NaN;
  if (isNaN(start)) return null;
  const limit = until ? Date.parse(`${until}T23:59:59-03:00`) : start + totalDays * 864e5;
  const total = until ? Math.max(1, Math.ceil((limit - start) / 864e5)) : totalDays;
  return { start, limit, day: Math.min(total, Math.max(1, Math.ceil((now - start) / 864e5))), total, late: now > limit };
}

// Feriados nacionais de data fixa (MM-DD): nesses dias e aos domingos não há postagem
const HOLIDAYS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
const SP = 3 * 36e5; // Brasília é UTC-3 o ano inteiro

/** Dia seguinte ao pagamento, no horário escolhido (Brasília). Domingo e feriado passam para o próximo dia. */
export function nextPosting(paidAt: string, hour: number): number {
  const d = new Date(new Date(paidAt).getTime() - SP);
  if (isNaN(d.getTime())) return NaN;
  do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || HOLIDAYS.includes(d.toISOString().slice(5, 10)));
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour) + SP;
}

export type ShipPlan = { state: 'due' | 'held' | 'missed'; at: number };
type Shippable = { status: string; holdShip?: boolean; payment: { paidAt?: string; txStatus?: string }; returns?: { status: string }[] };

/**
 * Envio automático de um pedido pago. null = não se aplica (desligado, não pago, estornado ou com troca/devolução em andamento).
 * `missed`: a hora passou há mais de 2 dias (pedido antigo). Fica para marcar à mão, para não registrar postagem com data errada.
 */
export function shipPlan(o: Shippable, c: { autoShip: boolean; autoShipHour: number }, now = Date.now()): ShipPlan | null {
  if (!c.autoShip || o.status !== 'paid' || !o.payment.paidAt || o.payment.txStatus === 'refunded' || o.returns?.some((r) => r.status !== 'recusado')) return null;
  const at = nextPosting(o.payment.paidAt, c.autoShipHour);
  if (isNaN(at)) return null;
  return { at, state: o.holdShip ? 'held' : now - at > 2 * 864e5 ? 'missed' : 'due' };
}

export const fmtDateTime = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
