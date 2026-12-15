import { DB, type Config, type Order } from './db';
import { carrierHref, carrierUrl } from './carrier-url';
import { siteUrl } from './site';

export async function sendEmail(to: string, subject: string, html: string): Promise<{ ok: boolean; reason?: string; detail?: string }> {
  const cfg = await DB.config.get();
  const apiKey = cfg.email.resendApiKey || process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, reason: 'no-api-key' };
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ from: `${cfg.email.fromName} <${cfg.email.fromEmail}>`, to: [to], subject, html }),
    });
    if (r.ok) return { ok: true };
    const j = await r.json().catch(() => ({}));
    return { ok: false, reason: 'rejected', detail: j?.message || `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, reason: 'exception', detail: String(e) };
  }
}

// dados do cliente entram no HTML do e-mail: sempre escapar
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function shell(cfg: Config, title: string, body: string) {
  const store = esc(cfg.store.name);
  return `
<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:auto;color:#222">
  <div style="background:#EE4D2D;color:#fff;padding:18px 20px;border-radius:10px 10px 0 0;font-weight:800;font-size:18px">${store}</div>
  <div style="border:1px solid #eee;border-top:0;border-radius:0 0 10px 10px;padding:20px">
    <h2 style="margin:0 0 12px;font-size:20px">${title}</h2>
    ${body}
    <p style="color:#999;font-size:12px;margin-top:24px">${store}.</p>
  </div>
</div>`;
}

const firstName = (o: Order) => esc((o.customer.name || '').split(' ')[0] || 'cliente');

const itemsList = (o: Order) =>
  `<p style="margin:12px 0">${o.items.map((i) => `${i.qty}× ${esc(i.variant)}`).join('<br/>')}</p>`;

/** Bloco do rastreio: código em destaque + botão para o site da transportadora. */
function trackBox(o: Order, cfg: Config) {
  const carrier = esc(cfg.carrier.name);
  const code = o.trackingCode || o.id;
  const own = carrierUrl(cfg);
  const base = own || siteUrl(cfg);
  const path = `/transportadora/rastreio/${encodeURIComponent(code)}`;
  const button = base
    ? `<a href="${own ? carrierHref(own, path) : base + path}" style="display:inline-block;margin-top:12px;background:#1257e0;color:#fff;font-weight:700;font-size:14px;text-decoration:none;padding:11px 18px;border-radius:8px">Rastrear na ${carrier}</a>`
    : '';
  return `
    <div style="margin:16px 0;border:1px solid #dbe5f5;background:#f4f8ff;border-radius:10px;padding:16px">
      <div style="font-size:12px;color:#5b6b85;text-transform:uppercase;letter-spacing:.06em;font-weight:700">Código de rastreio · ${carrier}</div>
      <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:22px;font-weight:800;letter-spacing:.04em;color:#071a35;margin-top:4px">${esc(code)}</div>
      ${button}
    </div>`;
}

const btn = (href: string, label: string, color = '#EE4D2D') =>
  `<p style="margin:16px 0"><a href="${esc(href)}" style="display:inline-block;background:${color};color:#fff;font-weight:700;font-size:14px;text-decoration:none;padding:11px 18px;border-radius:8px">${label}</a></p>`;

const payLink = (o: Order, cfg: Config) => {
  const base = siteUrl(cfg);
  return base ? btn(`${base}/obrigado?order=${encodeURIComponent(o.id)}`, 'Ver pedido e pagamento') : '';
};

const pixBox = (o: Order) =>
  o.payment.pixCode && o.payment.txStatus === 'pending'
    ? `<div style="margin:16px 0;border:1px solid #f3d3ca;background:#fff8f6;border-radius:10px;padding:16px">
      <div style="font-weight:700;margin-bottom:6px">Pix copia e cola (vale por 24 horas)</div>
      <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;word-break:break-all">${esc(o.payment.pixCode)}</div>
    </div>`
    : '';

export function tplReceived(o: Order, cfg: Config) {
  return shell(cfg, 'Recebemos seu pedido', `
    <p>Olá, ${firstName(o)}. Seu pedido foi registrado e está aguardando o pagamento.</p>
    <p><b>Pedido:</b> ${esc(o.id)}<br/><b>Forma de pagamento:</b> ${o.payment.method === 'pix' ? 'Pix' : 'Cartão de crédito'}<br/><b>Total:</b> ${money(o.total)} (frete de ${money(o.freight)} incluído)</p>
    ${itemsList(o)}
    ${pixBox(o)}
    ${payLink(o, cfg)}
    ${trackBox(o, cfg)}`);
}

export function tplReminder(o: Order, cfg: Config) {
  const days = cfg.store.expireDays;
  return shell(cfg, 'Seu pedido está aguardando o pagamento', `
    <p>Olá, ${firstName(o)}. Ainda não identificamos o pagamento do pedido <b>${esc(o.id)}</b>, no valor de ${money(o.total)}.</p>
    ${itemsList(o)}
    ${payLink(o, cfg)}
    <p>Se você já pagou, desconsidere este aviso.${days > 0 ? ` Pedidos sem pagamento são cancelados automaticamente depois de ${days} ${days === 1 ? 'dia' : 'dias'}.` : ''}</p>`);
}

export function tplNewSale(o: Order, cfg: Config, paid: boolean) {
  const base = siteUrl(cfg);
  return shell(cfg, paid ? 'Pagamento confirmado' : 'Novo pedido na loja', `
    <p><b>${money(o.total)}</b> · ${o.payment.method === 'pix' ? 'Pix' : 'Cartão'} · ${paid ? 'pago' : 'aguardando pagamento'}</p>
    <p><b>Pedido:</b> ${esc(o.id)}<br/><b>Cliente:</b> ${esc(o.customer.name)}<br/><b>Destino:</b> ${esc(o.address.city)}/${esc(o.address.state)}</p>
    ${itemsList(o)}
    ${base ? btn(`${base}/admin/pedidos?q=${encodeURIComponent(o.id)}`, 'Abrir no painel', '#0b1120') : ''}`);
}

export function tplPaid(o: Order, cfg: Config) {
  return shell(cfg, 'Pagamento confirmado', `
    <p>Olá, ${firstName(o)}. Recebemos seu pagamento.</p>
    <p><b>Pedido:</b> ${esc(o.id)}<br/><b>Total:</b> ${money(o.total)}</p>
    ${itemsList(o)}
    <p>Seu pedido entrou em preparação. Com o código abaixo você acompanha cada etapa da entrega.</p>
    ${trackBox(o, cfg)}`);
}

export function tplShipped(o: Order, cfg: Config) {
  const days = cfg.carrier.totalDays;
  return shell(cfg, 'Seu pedido foi enviado', `
    <p>Olá, ${firstName(o)}. Seu pedido foi postado pela ${esc(cfg.carrier.name)}.</p>
    <p><b>Pedido:</b> ${esc(o.id)}<br/>Prazo máximo de entrega: ${days} dias.</p>
    ${trackBox(o, cfg)}`);
}

export function tplDelivered(o: Order, cfg: Config) {
  return shell(cfg, 'Pedido entregue', `
    <p>Olá, ${firstName(o)}. Seu pedido ${esc(o.id)} foi entregue.</p>
    <p>Qualquer problema com o produto, responda este e-mail ou fale com o suporte.</p>`);
}

export function tplTest(cfg: Config) {
  return shell(cfg, 'E-mail de teste', `<p>Se você recebeu esta mensagem, a integração com o Resend está funcionando.</p>`);
}
