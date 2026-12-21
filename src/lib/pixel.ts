'use client';
// Pixels do Meta e do TikTok.
// - Os IDs vêm de /api/config.
// - A loja manda três eventos: PageView (cada página, menos a de obrigado), InitiateCheckout (ao abrir o checkout) e
//   Purchase (um por pedido, na página do Pix, quando o código aparece). O servidor manda o mesmo Purchase, com o mesmo ID,
//   e o Meta conta um só. A página de obrigado não dispara nada.
// - Tudo o que é disparado fica registrado em window.__asPixelLog para o modo de teste (?pixel_debug=1).

export type PixelEvent = 'PageView' | 'InitiateCheckout' | 'Purchase';

type PixelConfig = { metaId?: string; tiktokId?: string };

export type PixelLogEntry = {
  id: number;
  at: number;
  event: PixelEvent;
  data: Record<string, unknown>;
  /** 'sent' enviado · 'none' pixel não configurado */
  meta: 'sent' | 'none';
  tiktok: 'sent' | 'none';
  note?: string;
};

/** Nome do evento no TikTok quando é diferente do Meta. */
const TIKTOK_NAME: Partial<Record<PixelEvent, string>> = { Purchase: 'CompletePayment' };

let configPromise: Promise<PixelConfig> | null = null;
let bootPromise: Promise<PixelConfig> | null = null;
let seq = 0;
const recent = new Map<string, number>();

const isMetaId = (v?: string) => !!v && /^\d{8,20}$/.test(v);
const isTiktokId = (v?: string) => !!v && /^[A-Za-z0-9]{10,40}$/.test(v);

export function loadPixelConfig(): Promise<PixelConfig> {
  if (!configPromise) {
    configPromise = fetch('/api/config', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => ({ metaId: j?.pixel?.metaId || '', tiktokId: j?.pixel?.tiktokId || '' }))
      .catch(() => ({}));
  }
  return configPromise;
}

function loadMeta(id: string) {
  const w = window as any;
  if (w.fbq) return;
  const n: any = function () {
     
    n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
  };
  if (!w._fbq) w._fbq = n;
  n.push = n;
  n.loaded = true;
  n.version = '2.0';
  n.queue = [];
  // a loja avisa cada troca de página por conta própria (ver PixelBoot); sem isto o Meta contaria em dobro
  n.disablePushState = true;
  w.fbq = n;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(s);
  w.fbq('init', id);
  // Só valem os eventos que a loja manda. Sem isto, o pixel dispara por conta própria o que estiver configurado no
  // Gerenciador de Eventos (ex.: regra "clique em Fazer pedido = Purchase"), e a compra conta em dobro.
  w.fbq('set', 'autoConfig', false, id);
  w.fbq('optOut', id, 'ESTRuleEngine');
  w.fbq('optOut', id, 'InferredEvents');
}

function loadTiktok(id: string) {
  const w = window as any;
  if (w.ttq) return;
  const ttq: any = (w.ttq = []);
  w.TiktokAnalyticsObject = 'ttq';
  ttq.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie'];
  ttq.setAndDefer = function (t: any, e: string) {
    t[e] = function () {
       
      t.push([e].concat(Array.prototype.slice.call(arguments, 0)));
    };
  };
  for (const m of ttq.methods) ttq.setAndDefer(ttq, m);
  const src = 'https://analytics.tiktok.com/i18n/pixel/events.js';
  ttq._i = ttq._i || {};
  ttq._i[id] = [];
  ttq._i[id]._u = src;
  ttq._t = ttq._t || {};
  ttq._t[id] = +new Date();
  const s = document.createElement('script');
  s.async = true;
  s.src = `${src}?sdkid=${encodeURIComponent(id)}&lib=ttq`;
  document.head.appendChild(s);
}

const OPT_OUT = 'as-pixel-off';
/** O cliente desligou a medição neste aparelho (botão em /privacidade)? */
export const pixelOptedOut = () => { try { return localStorage.getItem(OPT_OUT) === '1'; } catch { return false; } };
export const setPixelOptOut = (off: boolean) => { try { if (off) { localStorage.setItem(OPT_OUT, '1'); localStorage.removeItem('as-fbc'); clearUtm(); } else localStorage.removeItem(OPT_OUT); } catch {} };

const CLICK = 'as-fbc';
const cookie = (name: string) => document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
/** Guarda o clique do anúncio (fbclid) no formato do Meta, para quando o pixel estiver bloqueado. */
export function keepAdClick() {
  try {
    const id = new URLSearchParams(window.location.search).get('fbclid');
    if (id && !pixelOptedOut()) localStorage.setItem(CLICK, `fb.1.${Date.now()}.${id}`);
  } catch {}
}
/** De qual anúncio o cliente veio, para o aviso de compra feito pelo servidor. Nada se ele desligou a medição. */
export function adInfo() {
  try { return pixelOptedOut() ? undefined : { fbp: cookie('_fbp'), fbc: cookie('_fbc') ?? localStorage.getItem(CLICK) ?? undefined }; } catch { return undefined; }
}

const UTM = 'as-utm';
const UTM_KEYS = ['src', 'sck', 'utm_source', 'utm_campaign', 'utm_medium', 'utm_content', 'utm_term'];
const UTM_LIFE = 7 * 864e5;
// o script da UTMify guarda cada parâmetro com o próprio nome
function clearUtm() { for (const k of [UTM, ...UTM_KEYS, 'fbclid']) for (const n of [k, `${k}_exp`]) localStorage.removeItem(n); }
/** Guarda de qual anúncio o cliente veio (UTMs do link) por 7 dias. Vale o último anúncio clicado. */
export function keepUtm() {
  try {
    if (pixelOptedOut()) return;
    const q = new URLSearchParams(window.location.search);
    const utm = Object.fromEntries(UTM_KEYS.flatMap((k) => { const v = q.get(k); return v ? [[k, v.slice(0, 300)]] : []; }));
    if (Object.keys(utm).length) localStorage.setItem(UTM, JSON.stringify({ at: Date.now(), utm }));
  } catch {}
}
/** UTMs do último anúncio, para a venda sair na UTMify com a origem certa. */
export function utmInfo(): Record<string, string> | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(UTM) || 'null');
    return v && !pixelOptedOut() && Date.now() - v.at < UTM_LIFE ? v.utm : undefined;
  } catch { return undefined; }
}

/** Script oficial de UTMs da UTMify, com as mesmas opções do código que eles fornecem. */
export function loadUtmify() {
  if (pixelOptedOut() || document.getElementById('utmify-utms')) return;
  const s = document.createElement('script');
  s.id = 'utmify-utms';
  s.async = true;
  s.src = 'https://cdn.utmify.com.br/scripts/utms/latest.js';
  s.setAttribute('data-utmify-prevent-xcod-sck', '');
  s.setAttribute('data-utmify-prevent-subids', '');
  document.head.appendChild(s);
}

/** Carrega os scripts dos pixels configurados (uma vez por visita). */
export function initPixels(): Promise<PixelConfig> {
  if (!bootPromise) {
    bootPromise = loadPixelConfig().then((cfg) => {
      if (pixelOptedOut()) return {};
      if (isMetaId(cfg.metaId)) loadMeta(cfg.metaId!);
      if (isTiktokId(cfg.tiktokId)) loadTiktok(cfg.tiktokId!);
      return cfg;
    });
  }
  return bootPromise;
}

function log(entry: Omit<PixelLogEntry, 'id' | 'at'>) {
  const w = window as any;
  const full: PixelLogEntry = { id: ++seq, at: Date.now(), ...entry };
  (w.__asPixelLog = w.__asPixelLog || []).push(full);
  if (w.__asPixelLog.length > 60) w.__asPixelLog.shift();
  window.dispatchEvent(new CustomEvent('as-pixel', { detail: full }));
}

/**
 * Dispara um evento nos pixels configurados.
 * `eventId` identifica o evento (ex.: número do pedido) e evita contagem em dobro no Meta.
 */
export async function track(event: PixelEvent, data: Record<string, unknown> = {}, opts: { eventId?: string; note?: string } = {}) {
  if (typeof window === 'undefined') return;
  // o mesmo evento, com os mesmos dados, em menos de 1 s é repetição (ex.: componente montado duas vezes): conta uma vez só
  const sig = event + (event === 'PageView' ? window.location.pathname : '') + JSON.stringify(data);
  const now = Date.now();
  if (now - (recent.get(sig) ?? 0) < 1000) return;
  recent.set(sig, now);
  if (recent.size > 40) recent.clear();
  const cfg = await initPixels();
  const w = window as any;
  const hasMeta = isMetaId(cfg.metaId) && !!w.fbq;
  const hasTiktok = isTiktokId(cfg.tiktokId) && !!w.ttq;

  try {
    if (hasMeta) {
      // PageView: o 'track' do Meta só aceita um por carregamento e ignora os seguintes; como a loja troca de página sem
      // recarregar, o PageView das páginas seguintes se perdia. O 'trackSingle' envia em toda troca de página.
      if (event === 'PageView') w.fbq('trackSingle', cfg.metaId, 'PageView');
      else if (opts.eventId) w.fbq('track', event, data, { eventID: opts.eventId });
      else w.fbq('track', event, data);
    }
    if (hasTiktok) {
      if (event === 'PageView') w.ttq.page();
      else {
        const { content_ids, ...rest } = data as { content_ids?: string[] } & Record<string, unknown>;
        const payload: Record<string, unknown> = { ...rest };
        if (content_ids?.length) payload.contents = content_ids.map((id) => ({ content_id: id, content_type: 'product' }));
        w.ttq.track(TIKTOK_NAME[event] ?? event, payload, opts.eventId ? { event_id: opts.eventId } : undefined);
      }
    }
  } catch {
    // um bloqueador de anúncios não pode derrubar a loja
  }

  log({
    event,
    data,
    meta: isMetaId(cfg.metaId) ? 'sent' : 'none',
    tiktok: isTiktokId(cfg.tiktokId) ? 'sent' : 'none',
    note: opts.note,
  });
}

const purchaseKey = (orderId: string) => `as-purchase-${orderId}`;

/** Purchase de um pedido: no máximo uma vez por pedido neste navegador. */
export async function trackPurchase(order: { id: string; total: number; units?: number; contentIds?: string[] }, note?: string) {
  try {
    if (localStorage.getItem(purchaseKey(order.id))) return;
    localStorage.setItem(purchaseKey(order.id), '1');
  } catch {}
  await track(
    'Purchase',
    { value: order.total, currency: 'BRL', order_id: order.id, ...(order.units ? { num_items: order.units } : {}), ...(order.contentIds?.length ? { content_ids: order.contentIds, content_type: 'product' } : {}) },
    { eventId: `purchase-${order.id}`, note },
  );
}

/** Pix gerado: é aqui que a compra conta, uma vez por pedido. Chamado na página do Pix, quando o código aparece. */
export const onPixGenerated = (order: { id: string; total: number; units?: number; contentIds?: string[] }) => trackPurchase(order, 'Pix gerado');
