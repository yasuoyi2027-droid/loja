// Consulta de rastreio usada pelo site da transportadora e pela API pública.
// Devolve somente movimentações REAIS: as registradas no pedido (sistema/admin) e as da API da
// transportadora, quando configurada. Nada é simulado nem avança sozinho.
import { DB } from './db';
import { normalizeCode, type OrderStatus, type TrackingEvent } from './tracking';

export type TrackEvent = { date: string; status: string; location?: string };
export type TrackData = {
  status: OrderStatus;
  carrierStatus: string | null; // situação informada pela API da transportadora, se houver
  carrier: string;
  maxDays: number;
  trackingCode: string | null;
  destination: string | null; // só cidade/UF — nenhum dado pessoal sai nesta consulta
  createdAt: string | null;
  postedAt: string | null;
  deliveredAt: string | null;
  deadline: string | null;
  until: string | null; // data prometida na compra (AAAA-MM-DD)
  events: TrackEvent[]; // da mais antiga para a mais recente
};

export async function lookupTracking(raw: string): Promise<TrackData | null> {
  const code = normalizeCode(raw);
  if (!code) return null;
  const cfg = await DB.config.get();
  const order = (await DB.orders.byTracking(code)) || (await DB.orders.get(code));

  let carrierEvents: TrackingEvent[] = [];
  let carrierStatus: string | null = null;
  const trackCode = order?.trackingCode || code;
  if (cfg.carrier.baseUrl) {
    try {
      const r = await fetch(`${cfg.carrier.baseUrl.replace(/\/$/, '')}/track/${encodeURIComponent(trackCode)}`, {
        headers: cfg.carrier.apiKey ? { Authorization: `Bearer ${cfg.carrier.apiKey}` } : {},
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      });
      if (r.ok) {
        const j = await r.json();
        carrierStatus = typeof j.status === 'string' && j.status.trim() ? j.status.trim().slice(0, 120) : null;
        carrierEvents = (Array.isArray(j.events) ? j.events : [])
          .filter((e: any) => e && e.date && e.status && !isNaN(new Date(e.date).getTime()))
          .slice(0, 200)
          .map((e: any, i: number) => ({ id: 'c' + i, date: String(e.date), status: String(e.status).slice(0, 120), location: e.location ? String(e.location).slice(0, 80) : undefined, source: 'carrier' as const }));
      }
    } catch {
      /* transportadora fora do ar: segue só com o que está registrado no pedido */
    }
  }

  if (!order && carrierEvents.length === 0) return null;

  const own: TrackingEvent[] = order
    ? [{ id: 'created', date: order.createdAt, status: 'Pedido recebido', source: 'system' as const }, ...(order.events ?? [])]
    : [];
  // a mesma movimentação pode vir do pedido e da API: fica uma só
  const seen = new Set<string>();
  const events = [...own, ...carrierEvents]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .filter((e) => {
      const k = `${new Date(e.date).toISOString().slice(0, 16)}|${e.status.toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map(({ date, status, location }) => ({ date, status, location }));

  const dateOf = (re: RegExp) => events.find((e) => re.test(e.status))?.date ?? null;
  const postedAt = dateOf(/objeto postado|postado/i);
  const deliveredAt = dateOf(/entregue/i);
  const status: OrderStatus = order?.status ?? (deliveredAt ? 'delivered' : 'shipped');

  let deadline: string | null = null;
  const until = order?.delivery?.until ?? null;
  if (until) {
    if (status !== 'delivered' && status !== 'canceled') deadline = `${until}T23:59:59-03:00`;
  } else if (postedAt && status === 'shipped') {
    const d = new Date(postedAt);
    d.setDate(d.getDate() + cfg.carrier.totalDays);
    deadline = d.toISOString();
  }

  return {
    status,
    carrierStatus,
    carrier: cfg.carrier.name,
    maxDays: cfg.carrier.totalDays,
    trackingCode: order ? order.trackingCode ?? null : code,
    destination: order?.address.city ? `${order.address.city}/${order.address.state}` : null,
    createdAt: order?.createdAt ?? null,
    postedAt,
    deliveredAt,
    deadline,
    until,
    events,
  };
}
