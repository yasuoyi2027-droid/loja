// E-mails automáticos. Duas identidades: a da loja (compra e pagamento) e a da transportadora (tudo de rastreio).
// Montados em tabelas com estilo em linha, que é o que Gmail, Outlook e celular mostram igual.
import type { Config, Order } from './db';
import type { Ticket } from './tickets';
import { carrierMark } from './carrier-mark';
import { carrierHref, carrierUrl } from './carrier-url';
import { carrierContacts, contacts, siteUrl } from './site';
import { CARRIER_STEPS, carrierStep, deliveryTerm, type TrackingEvent } from './tracking';
import { fmtCnpj } from './validators';

export type Sender = 'store' | 'carrier';
export type Mail = { who: Sender; subject: string; html: string };

// dados do cliente entram no HTML do e-mail: sempre escapar
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const TZ = 'America/Sao_Paulo';
const day = (d: string | Date) => new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
const hour = (d: string | Date) => new Date(d).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const addr = (v: string) => esc(v).replace(/(\d{5})-(\d{3})/g, '$1&#8209;$2'); // o CEP não quebra no meio
const firstName = (o: Order) => esc((o.customer.name || '').trim().split(/\s+/)[0] || 'cliente');

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "font-family:'SF Mono',Menlo,Consolas,'Courier New',monospace";

type Skin = { page: string; accent: string; ink: string; soft: string; line: string; muted: string };
const STORE: Skin = { page: '#f5f5f5', accent: '#EE4D2D', ink: '#222222', soft: '#fff6f3', line: '#f0e4e0', muted: '#757575' };
const RN: Skin = { page: '#eef2f8', accent: '#1257e0', ink: '#071a35', soft: '#f3f7ff', line: '#dfe7f3', muted: '#5b6b85' };

const table = (inner: string, style = '', attrs = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${attrs} style="border-collapse:separate;${style}">${inner}</table>`;
const p = (html: string, style = '') => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3a4558;${style}">${html}</p>`;
const button = (href: string, label: string, color: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr><td bgcolor="${color}" style="border-radius:8px"><a href="${esc(href)}" target="_blank" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;${FONT}">${label}</a></td></tr></table>`;
const rows = (s: Skin, list: [string, string][]) =>
  table(list.map(([k, v], i) => `<tr><td style="padding:11px 0;font-size:13.5px;color:${s.muted};${i ? `border-top:1px solid ${s.line};` : ''}vertical-align:top">${k}</td><td align="right" style="padding:11px 0 11px 16px;font-size:13.5px;font-weight:600;color:${s.ink};${i ? `border-top:1px solid ${s.line};` : ''}vertical-align:top">${v}</td></tr>`).join(''));
const block = (inner: string, top = 24) => `<tr><td class="px" style="padding:${top}px 36px 0">${inner}</td></tr>`;

function page(s: Skin, preheader: string, title: string, header: string, body: string, footer: string) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${title}</title><style>@media(max-width:600px){.px{padding-left:22px!important;padding-right:22px!important}.wrap{padding:0!important}.card{border-radius:0!important}.h1{font-size:23px!important}}</style></head>
<body style="margin:0;padding:0;background:${s.page};${FONT};-webkit-text-size-adjust:100%">
<div data-pre style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}${'&#8202;&nbsp;'.repeat(60)}</div>
${table(`<tr><td class="wrap" align="center" style="padding:28px 12px">
${table(`${header}${body}<tr><td style="height:32px;line-height:32px;font-size:0">&nbsp;</td></tr>`, 'max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden', 'class="card"')}
${table(`<tr><td class="px" align="center" style="padding:22px 36px 30px;font-size:12px;line-height:1.65;color:${s.muted}">${footer}</td></tr>`, 'max-width:600px')}
</td></tr>`, `background:${s.page}`, `bgcolor="${s.page}"`)}
</body></html>`;
}

// ── Transportadora ─────────────────────────────────────────────────────────

const assetBase = (cfg: Config, who: Sender) => (who === 'carrier' && carrierUrl(cfg)) || siteUrl(cfg) || carrierUrl(cfg);

function carrierLogo(cfg: Config) {
  const base = assetBase(cfg, 'carrier');
  const mark = carrierMark(cfg.carrier.name);
  return base && mark === 'RN'
    ? `<img src="${base}/images/marca/rn.png" width="44" height="44" alt="RN" style="display:block;width:44px;height:44px;border:0;border-radius:10px;color:#ffffff;font-weight:800">`
    : `<div style="width:44px;height:44px;line-height:44px;text-align:center;border-radius:10px;background:#1257e0;color:#ffffff;font-size:17px;font-weight:800;font-style:italic">${esc(mark)}</div>`;
}

const trackLink = (o: Order, cfg: Config) => {
  const own = carrierUrl(cfg), base = own || siteUrl(cfg);
  const path = `/transportadora/rastreio/${encodeURIComponent(o.trackingCode || o.id)}`;
  return base ? (own ? carrierHref(own, path) : base + path) : '';
};

function steps(now: number, done: boolean) {
  const on = done ? '#12a150' : '#1257e0';
  return table(`<tr>${CARRIER_STEPS.map((l, i) => `<td width="20%" style="padding:0 ${i === 4 ? 0 : 5}px 0 0;vertical-align:top"><div style="height:5px;line-height:5px;font-size:0;border-radius:3px;background:${i <= now ? on : '#dfe7f3'}">&nbsp;</div><div style="padding-top:7px;font-size:11px;line-height:1.3;font-weight:${i === now ? 700 : 500};color:${i === now ? on : i < now ? '#071a35' : '#8a97ab'}">${l}</div></td>`).join('')}</tr>`, 'table-layout:fixed');
}

function carrierHeader(cfg: Config, pill: string, title: string, done = false) {
  const tone = done ? ['#e7f7ee', '#0b7a3b'] : ['#ffffff', '#1257e0'];
  const name = esc(cfg.carrier.name);
  return `<tr><td class="px" bgcolor="#071a35" style="background:#071a35;padding:22px 36px">
${table(`<tr><td width="44" style="vertical-align:middle">${carrierLogo(cfg)}</td><td style="padding-left:13px;vertical-align:middle"><div style="font-size:17px;font-weight:800;color:#ffffff;line-height:1.2">${name}</div><div style="font-size:11.5px;color:#9fb2d0;padding-top:3px">Rastreamento de encomendas</div></td></tr>`)}
</td></tr>
<tr><td class="px" bgcolor="#0b2752" style="background:#0b2752;padding:30px 36px 32px">
<span style="display:inline-block;background:${tone[0]};color:${tone[1]};font-size:12px;font-weight:700;padding:5px 12px;border-radius:99px">${esc(pill)}</span>
<h1 class="h1" style="margin:14px 0 0;font-size:27px;line-height:1.25;font-weight:800;color:#ffffff">${esc(title)}</h1>
</td></tr>`;
}

const carrierFooter = ({ carrier }: Config, why: string) =>
  `<b style="color:#071a35">${esc(carrier.name)}</b>${carrier.cnpj ? `<br>CNPJ ${fmtCnpj(carrier.cnpj)}` : ''}${carrier.address ? `<br>${addr(carrier.address)}` : ''}<br><br>${why}`;

type CarrierMail = { o: Order; cfg: Config; subject: string; pill: string; title: string; text: string; latest?: TrackingEvent };

function carrierMail({ o, cfg, subject, pill, title, text, latest }: CarrierMail): Mail {
  const { carrier, store } = cfg;
  const { wa, email } = carrierContacts(cfg);
  const code = o.trackingCode || o.id;
  const events = [{ date: o.createdAt, status: 'Pedido recebido', location: undefined as string | undefined }, ...(o.events ?? [])].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const posted = o.events?.find((e) => /objeto postado/i.test(e.status));
  const done = o.status === 'delivered';
  const limit = posted ? new Date(+new Date(posted.date) + carrier.totalDays * 864e5) : null;
  const link = trackLink(o, cfg);
  const header = carrierHeader(cfg, pill, title, done);

  const body = [
    block(p(`Olá, ${firstName(o)}. ${text}`, 'margin:0'), 28),
    latest ? block(table(`<tr><td style="padding:15px 18px"><div style="font-size:15px;font-weight:700;color:#071a35">${esc(latest.status)}</div><div style="font-size:13px;color:#5b6b85;padding-top:4px">${day(latest.date)} às ${hour(latest.date)}${latest.location ? ` · ${esc(latest.location)}` : ''}</div></td></tr>`, 'background:#f3f7ff;border-left:4px solid #1257e0;border-radius:6px'), 18) : '',
    block(table(`<tr><td align="center" style="padding:22px 16px 24px"><div style="font-size:12.5px;color:#5b6b85">Código de rastreio</div><div style="${MONO};font-size:27px;font-weight:700;letter-spacing:1.5px;color:#071a35;padding:6px 0 ${link ? 18 : 0}px">${esc(code)}</div>${link ? `<div align="center">${button(link, 'Acompanhar encomenda', '#1257e0')}</div>` : ''}</td></tr>`, 'background:#f3f7ff;border:1px solid #dbe6fa;border-radius:12px'), 22),
    block(steps(carrierStep(o.status, o.events ?? []), done), 26),
    block(rows(RN, [
      ['Destino', `${esc(o.address.city)}/${esc(o.address.state)}`],
      ...(done ? [] : o.delivery ? [['Entrega', `até ${day(new Date(`${o.delivery.until}T12:00:00-03:00`))}`] as [string, string]] : [['Prazo máximo', limit ? `até ${day(limit)}` : `${carrier.totalDays} dias após a postagem`] as [string, string]]),
      ['Remetente', esc(store.name)],
      ['Pedido', esc(o.id)],
    ]), 20),
    block(`<div style="font-size:15px;font-weight:700;color:#071a35;padding-bottom:6px">Últimas movimentações</div>${table(events.slice(0, 4).map((e, i) => `<tr><td width="20" style="padding:10px 0;vertical-align:top"><div style="width:10px;height:10px;margin-top:4px;border-radius:99px;background:${i ? '#c9d5e8' : done ? '#12a150' : '#1257e0'};font-size:0">&nbsp;</div></td><td style="padding:10px 0"><div style="font-size:14px;font-weight:${i ? 500 : 700};color:#071a35">${esc(e.status)}</div><div style="font-size:12.5px;color:#5b6b85;padding-top:2px">${day(e.date)} às ${hour(e.date)}${e.location ? ` · ${esc(e.location)}` : ''}</div></td></tr>`).join(''))}`, 22),
    email || wa ? block(table(`<tr><td style="padding:17px 18px;font-size:13.5px;line-height:1.6;color:#3a4558"><b style="color:#071a35">Precisa de ajuda?</b><br>${email ? `Responda este e-mail ou escreva para <a href="mailto:${esc(email)}" style="color:#1257e0;font-weight:600;text-decoration:none">${esc(email)}</a>` : ''}${wa ? `${email ? '. Se preferir, ' : ''}<a href="https://wa.me/${wa}" style="color:#1257e0;font-weight:600;text-decoration:none">${email ? 'chame no WhatsApp' : 'Chame no WhatsApp'}</a>` : ''}. Tenha o código de rastreio em mãos.</td></tr>`, 'border:1px solid #dfe7f3;border-radius:12px'), 20) : '',
  ].join('');

  const footer = carrierFooter(cfg, 'Você recebeu este aviso porque há uma encomenda em seu nome.');
  return { who: 'carrier', subject, html: page(RN, esc(`${pill}. Código ${code}.`), esc(subject), header, body, footer) };
}

const code = (o: Order) => o.trackingCode || o.id;

export const mailCode = (o: Order, cfg: Config) => carrierMail({
  o, cfg, subject: `Seu código de rastreio: ${code(o)}`, pill: 'Em preparação', title: 'Seu código de rastreio está pronto',
  text: 'O pagamento foi confirmado e a sua encomenda está sendo preparada para a postagem. Guarde o código abaixo: é com ele que você acompanha a entrega.',
});

export const mailShipped = (o: Order, cfg: Config) => carrierMail({
  o, cfg, subject: `Encomenda ${code(o)} postada`, pill: 'Em transporte', title: 'Sua encomenda foi postada',
  text: 'Sua encomenda já está na nossa rede de transporte, a caminho do seu endereço.' + (cfg.email.templates.movement ? ' Avisamos por e-mail quando houver novidade.' : ''),
});

export const mailDelivered = (o: Order, cfg: Config) => carrierMail({
  o, cfg, subject: `Encomenda ${code(o)} entregue`, pill: 'Entregue', title: 'Sua encomenda foi entregue',
  text: 'A entrega foi concluída no endereço informado. Se você não recebeu ou notou algum problema na embalagem, fale com o nosso SAC.',
});

export function mailMovement(o: Order, cfg: Config, ev: TrackingEvent) {
  const out = /sa[ií](da|u) para entrega/i.test(ev.status);
  return carrierMail({
    o, cfg, latest: ev,
    subject: out ? `Encomenda ${code(o)} saiu para entrega` : `Encomenda ${code(o)}: ${ev.status}`,
    pill: out ? 'Saiu para entrega' : o.status === 'paid' ? 'Em preparação' : 'Em transporte',
    title: out ? 'Sua encomenda saiu para entrega' : 'Sua encomenda tem uma nova movimentação',
    text: out ? 'O entregador está a caminho do seu endereço. Deixe alguém avisado para receber.' : 'Veja a atualização mais recente:',
  });
}

/** Aviso automático de prazo: dias desde a postagem, data limite e a última movimentação registrada. Não cria etapa nenhuma. */
export function mailProgress(o: Order, cfg: Config, now = Date.now()) {
  const t = deliveryTerm(o.events, cfg.carrier.totalDays, o.delivery?.until, now)!;
  const last = [...(o.events ?? [])].sort((a, b) => +new Date(b.date) - +new Date(a.date))[0];
  return carrierMail({
    o, cfg, subject: `Encomenda ${code(o)}: dia ${t.day} de ${t.total} do prazo de entrega`,
    pill: carrierStep(o.status, o.events ?? []) === 3 ? 'Saiu para entrega' : 'Em transporte', title: 'Sua encomenda está dentro do prazo',
    text: `Hoje é o dia <b>${t.day} de ${t.total}</b> do prazo, contado a partir da postagem. A data limite é <b>${day(new Date(t.limit))}</b>, mas a encomenda pode chegar antes. A última movimentação registrada foi “${esc(last.status)}”, em ${day(last.date)}. Se você já recebeu, desconsidere este aviso.`,
  });
}

/** Resposta do SAC. O botão abre a mesma conversa no site, em qualquer aparelho. */
export function mailSupport(t: Pick<Ticket, 'id' | 'token' | 'name' | 'messages'>, cfg: Config, text: string): Mail {
  const own = carrierUrl(cfg), base = own || (siteUrl(cfg) && `${siteUrl(cfg)}/transportadora`);
  const asked = [...t.messages].reverse().find((m) => m.from === 'client');
  const nl = (v: string) => esc(v).replace(/\n/g, '<br>');
  const body = [
    block(p(`Olá, ${esc(t.name.split(' ')[0])}. Respondemos a sua mensagem:`, 'margin:0'), 28),
    block(table(`<tr><td style="padding:17px 18px;font-size:15px;line-height:1.6;color:#071a35">${nl(text)}</td></tr>`, 'background:#f3f7ff;border-left:4px solid #1257e0;border-radius:6px'), 18),
    base ? block(button(`${base}/#sac=${t.id}.${t.token}`, 'Continuar a conversa', '#1257e0')) : '',
    asked ? block(`<div style="font-size:13px;color:#5b6b85;padding-bottom:4px">Você escreveu:</div><div style="font-size:13.5px;line-height:1.6;color:#3a4558">${nl(asked.text.slice(0, 600))}</div>`) : '',
  ].join('');
  return { who: 'carrier', subject: `Resposta do SAC, protocolo ${t.id}`, html: page(RN, esc(text.slice(0, 120)), 'Resposta do SAC', carrierHeader(cfg, `Protocolo ${t.id}`, 'O SAC respondeu você'), body, carrierFooter(cfg, 'Você recebeu este e-mail porque abriu um atendimento no nosso site.')) };
}

// ── Loja ───────────────────────────────────────────────────────────────────

function storeMail(cfg: Config, subject: string, preheader: string, title: string, blocks: string[], internal = false): Mail {
  const { store } = cfg;
  const base = siteUrl(cfg);
  const name = esc(store.name);
  const logo = base && /^a/i.test(store.name)
    ? `<td width="40" style="vertical-align:middle"><img src="${base}/images/marca/loja.png" width="40" height="40" alt="" style="display:block;width:40px;height:40px;border:0;border-radius:9px"></td>` : '';
  const header = `<tr><td style="height:5px;line-height:5px;font-size:0;background:#EE4D2D" bgcolor="#EE4D2D">&nbsp;</td></tr>
<tr><td class="px" style="padding:24px 36px 0">${table(`<tr>${logo}<td style="padding-left:${logo ? 12 : 0}px;vertical-align:middle;font-size:18px;font-weight:800;color:#EE4D2D">${name}</td></tr>`)}</td></tr>
<tr><td class="px" style="padding:26px 36px 0"><h1 class="h1" style="margin:0;font-size:26px;line-height:1.25;font-weight:800;color:#222222">${esc(title)}</h1></td></tr>`;
  const { wa } = contacts(cfg);
  const help = !internal && wa ? block(p(`Ficou com dúvida? <a href="https://wa.me/${wa}" style="color:#EE4D2D;font-weight:600;text-decoration:none">Fale com a gente no WhatsApp</a>.`, 'margin:0;font-size:14px')) : '';
  const footer = internal ? `Aviso automático do painel da ${name}.`
    : `<b style="color:#222222">${esc(store.companyName || store.name)}</b>${store.cnpj ? `<br>CNPJ ${fmtCnpj(store.cnpj)}` : ''}${store.companyAddress ? `<br>${addr(store.companyAddress)}` : ''}<br><br>Você recebeu este e-mail porque fez um pedido na ${name}.`;
  return { who: 'store', subject, html: page(STORE, esc(preheader), esc(subject), header, blocks.filter(Boolean).join('') + help, footer) };
}

function items(o: Order) {
  const cell = `border-top:1px solid ${STORE.line};padding:13px 0;vertical-align:top`;
  const sum: [string, string][] = [['Frete', o.freight > 0 ? money(o.freight) : 'Grátis'], ...(o.discount > 0 ? [['Desconto', `- ${money(o.discount)}`] as [string, string]] : [])];
  return table(`<tr><td colspan="2" style="font-size:15px;font-weight:700;color:#222222;padding-bottom:10px">Resumo do pedido</td></tr>
${o.items.map((i) => `<tr><td style="${cell}"><div style="font-size:14px;font-weight:600;line-height:1.45;color:#222222">${esc(i.title)}</div><div style="font-size:13px;color:#757575;padding-top:3px">${esc(i.variant)} · ${i.qty} ${i.qty === 1 ? 'unidade' : 'unidades'}</div></td><td align="right" style="${cell};padding-left:16px;font-size:14px;font-weight:600;color:#222222;white-space:nowrap">${money(i.price * i.qty)}</td></tr>`).join('')}
${sum.map(([k, v]) => `<tr><td style="${cell};font-size:13.5px;color:#757575">${k}</td><td align="right" style="${cell};font-size:13.5px;color:#222222">${v}</td></tr>`).join('')}
<tr><td style="${cell};font-size:15px;font-weight:700;color:#222222">Total</td><td align="right" style="${cell};font-size:18px;font-weight:800;color:#EE4D2D;white-space:nowrap">${money(o.total)}</td></tr>`);
}

const address = (o: Order) => {
  const a = o.address;
  return `<div style="font-size:15px;font-weight:700;color:#222222;padding-bottom:6px">Endereço de entrega</div><div style="font-size:14px;line-height:1.6;color:#3a4558">${esc(o.customer.name)}<br>${esc(a.street)}, ${esc(a.number)}${a.complement ? `, ${esc(a.complement)}` : ''}<br>${a.neighborhood ? `${esc(a.neighborhood)}, ` : ''}${esc(a.city)}/${esc(a.state)}, CEP ${esc(a.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2'))}</div>`;
};

const orderLink = (o: Order, cfg: Config) => { const b = siteUrl(cfg); return b ? `${b}/obrigado?order=${encodeURIComponent(o.id)}` : ''; };
const livePixCode = (o: Order) => (o.status === 'pix_pending' && o.payment.txStatus === 'pending' && o.payment.pixCode) || '';

const pixBox = (o: Order, cfg: Config) => {
  const pix = livePixCode(o), link = orderLink(o, cfg);
  const btn = link ? button(link, pix ? 'Ver o QR Code e pagar' : 'Ver pedido e pagamento', '#EE4D2D') : '';
  if (!pix) return btn;
  return table(`<tr><td style="padding:20px"><div style="font-size:15px;font-weight:700;color:#222222">Pague ${money(o.total)} com Pix</div><div style="font-size:13px;color:#757575;padding:4px 0 12px">Copie o código e cole no aplicativo do seu banco. Ele vale por 24 horas.</div><div style="${MONO};font-size:12px;line-height:1.5;word-break:break-all;color:#222222;background:#ffffff;border:1px dashed #e8b9ab;border-radius:8px;padding:12px">${esc(pix)}</div>${btn ? `<div style="padding-top:16px">${btn}</div>` : ''}</td></tr>`, 'background:#fff6f3;border:1px solid #f6d9d0;border-radius:12px');
};

export const mailReceived = (o: Order, cfg: Config) => storeMail(cfg, `Recebemos seu pedido ${o.id}`, `Total de ${money(o.total)}. Falta só o pagamento.`, 'Recebemos seu pedido', [
  block(p(`Olá, ${firstName(o)}. Seu pedido <b>${esc(o.id)}</b> foi registrado${o.payment.method === 'pix' ? ' e está aguardando o pagamento' : ' e o pagamento com cartão está em análise'}.`, 'margin:0'), 12),
  block(pixBox(o, cfg)), block(items(o), 28), block(address(o), 20),
]);

export function mailReminder(o: Order, cfg: Config) {
  const days = cfg.store.expireDays;
  return storeMail(cfg, `Seu pedido ${o.id} aguarda o pagamento`, `Total de ${money(o.total)}.`, 'Seu pedido está esperando por você', [
    block(p(`Olá, ${firstName(o)}. Ainda não identificamos o pagamento do pedido <b>${esc(o.id)}</b>.`, 'margin:0'), 12),
    block(pixBox(o, cfg)), block(items(o), 28),
    block(p(`Se você já pagou, desconsidere este aviso.${days > 0 ? ` Pedidos sem pagamento são cancelados depois de ${days} ${days === 1 ? 'dia' : 'dias'}.` : ''}`, 'margin:0;font-size:13.5px;color:#757575')),
  ]);
}

export const mailPaid = (o: Order, cfg: Config) => {
  const link = trackLink(o, cfg);
  return storeMail(cfg, `Pagamento confirmado: pedido ${o.id}`, `Recebemos ${money(o.total)}. Seu pedido já está em preparação.`, 'Pagamento confirmado', [
    block(p(`Olá, ${firstName(o)}. Recebemos o pagamento do pedido <b>${esc(o.id)}</b> e ele já está em preparação. A entrega é feita pela ${esc(cfg.carrier.name)}.`, 'margin:0'), 12),
    block(table(`<tr><td style="padding:20px"><div style="font-size:13px;color:#757575">Código de rastreio</div><div style="${MONO};font-size:22px;font-weight:700;letter-spacing:1px;color:#222222;padding:4px 0 ${link ? 14 : 0}px">${esc(code(o))}</div>${link ? button(link, 'Acompanhar entrega', '#EE4D2D') : ''}</td></tr>`, 'background:#fff6f3;border:1px solid #f6d9d0;border-radius:12px')),
    block(items(o), 28), block(address(o), 20),
  ]);
};

export function mailNewSale(o: Order, cfg: Config, paid: boolean) {
  const base = siteUrl(cfg);
  return storeMail(cfg, paid ? `Pagamento confirmado ${o.id}` : `Novo pedido ${o.id}`, `${money(o.total)} de ${o.customer.name}`, paid ? 'Pagamento confirmado' : 'Novo pedido na loja', [
    block(rows(STORE, [['Valor', money(o.total)], ['Pagamento', `${o.payment.method === 'pix' ? 'Pix' : 'Cartão'}, ${paid ? 'pago' : 'aguardando'}`], ['Cliente', esc(o.customer.name)], ['Destino', `${esc(o.address.city)}/${esc(o.address.state)}`], ['Itens', o.items.map((i) => `${i.qty}x ${esc(i.variant)}`).join('<br>')]]), 12),
    base ? block(button(`${base}/admin/pedidos?q=${encodeURIComponent(o.id)}`, 'Abrir no painel', '#0b1120')) : '',
  ], true);
}

/** Aviso interno simples para o lojista. `text` é escapado aqui. */
export const mailNotice = (cfg: Config, subject: string, text: string, path?: string) => {
  const base = siteUrl(cfg);
  return storeMail(cfg, subject, text, subject, [block(p(esc(text).replace(/\n/g, '<br>'), 'margin:0'), 12), path && base ? block(button(base + path, 'Abrir no painel', '#0b1120')) : ''], true);
};
