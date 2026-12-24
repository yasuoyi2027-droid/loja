import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { DB, type Config } from '@/lib/db';
import { auditHere, isAdmin } from '@/lib/auth';
import { requestHost } from '@/lib/carrier-host';
import { cleanDomain, validDomain } from '@/lib/carrier-url';
import type { DeliveryOption } from '@/lib/delivery';
import { cleanCnpj, onlyDigits, validCnpj, validEmail } from '@/lib/validators';

export const dynamic = 'force-dynamic';

// Chaves secretas nunca voltam inteiras para o navegador: só os 4 últimos caracteres, para conferência.
const mask = (v?: string) => (v ? '••••••••••••' + (v.length >= 12 ? v.slice(-4) : '') : '');
const publicView = (c: Config) => ({
  ...c,
  pixel: { ...c.pixel, metaToken: mask(c.pixel.metaToken), utmifyToken: mask(c.pixel.utmifyToken) },
  gateway: { ...c.gateway, secretKey: mask(c.gateway.secretKey), paradiseKey: mask(c.gateway.paradiseKey), fruitfyToken: mask(c.gateway.fruitfyToken), atomicfyKey: mask(c.gateway.atomicfyKey), webhookSecret: mask(c.gateway.webhookSecret) },
  email: { ...c.email, resendApiKey: mask(c.email.resendApiKey) },
  alerts: { ...c.alerts, telegramToken: mask(c.alerts.telegramToken) },
  carrier: { ...c.carrier, apiKey: mask(c.carrier.apiKey), inboundKeyHash: undefined },
});

class Invalid extends Error {}
const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const bool = (v: unknown) => v === true;
const int = (v: unknown, min: number, max: number, label: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Invalid(`${label}: use um número de ${min} a ${max}.`);
  return n;
};
/** Valor mascarado sem alteração mantém a chave atual; chave nova precisa vir inteira. */
const secret = (v: unknown, current: string | undefined, label: string) => {
  const s = text(v, 1000);
  if (s === mask(current)) return current ?? '';
  if (s.includes('•')) throw new Invalid(`${label}: apague o campo inteiro e cole a chave nova.`);
  return s;
};
const url = (v: unknown, label: string) => {
  const s = text(v, 300).replace(/\/+$/, '');
  if (!s) return '';
  try { const u = new URL(s); if (u.protocol !== 'https:' && u.protocol !== 'http:') throw 0; return s; } catch { throw new Invalid(`${label}: use o endereço completo, começando com https://`); }
};

/** Código da IronPay. Aceita o link de checkout inteiro: o código é o final dele. */
const hashCode = (v: unknown, label: string) => {
  const s = text(v, 300).replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? '';
  if (s && !/^[\w-]{3,60}$/.test(s)) throw new Invalid(`${label}: cole só o código ou o link da oferta.`);
  return s;
};

function clean(body: any, cur: Config, host: string) {
  const out: { [K in keyof Config]?: Partial<Config[K]> } = {};
  const changedSecrets: string[] = [];
  const track = (label: string, next: string, prev?: string) => { if (next !== (prev ?? '')) changedSecrets.push(label); return next; };

  if (body.pixel) {
    // os IDs entram no endereço dos scripts dos pixels: só aceita o formato de cada plataforma
    const metaId = text(body.pixel.metaId, 40);
    const tiktokId = text(body.pixel.tiktokId, 60).toUpperCase();
    if (metaId && !/^\d{8,20}$/.test(metaId)) throw new Invalid('ID do Meta Pixel inválido: use só os números do pixel.');
    if (tiktokId && !/^[A-Z0-9]{10,40}$/.test(tiktokId)) throw new Invalid('ID do TikTok Pixel inválido: use só letras e números.');
    const events: Record<string, boolean> = {};
    for (const k of Object.keys(cur.pixel.events)) events[k] = bool(body.pixel.events?.[k]);
    const metaToken = body.pixel.metaToken === undefined ? cur.pixel.metaToken ?? '' : secret(body.pixel.metaToken, cur.pixel.metaToken, 'Token do Meta');
    if (metaToken && !/^[A-Za-z0-9_|-]{40,900}$/.test(metaToken)) throw new Invalid('Token do Meta inválido: cole ele inteiro, sem espaços. Costuma começar com EAA.');
    if (metaToken && !metaId) throw new Invalid('Para usar o token, preencha também o ID do Meta Pixel.');
    const utmifyToken = body.pixel.utmifyToken === undefined ? cur.pixel.utmifyToken ?? '' : secret(body.pixel.utmifyToken, cur.pixel.utmifyToken, 'Token da UTMify');
    if (utmifyToken && !/^[A-Za-z0-9_-]{20,120}$/.test(utmifyToken)) throw new Invalid('Token da UTMify inválido: cole ele inteiro, sem espaços.');
    out.pixel = { metaId, metaToken: track('token do Meta', metaToken, cur.pixel.metaToken), tiktokId, utmifyToken: track('token da UTMify', utmifyToken, cur.pixel.utmifyToken), events };
  }
  if (body.gateway) {
    const g = body.gateway;
    const provider = ['ironpay', 'paradise', 'fruitfy', 'atomicfy', 'mercadopago', 'pagarme', 'asaas', 'maree', 'custom'].includes(g.provider) ? g.provider : cur.gateway.provider;
    const cardOn = bool(g.cardOn) && provider !== 'paradise' && provider !== 'fruitfy' && provider !== 'atomicfy'; // estes só cobram no Pix
    const paradiseKey = g.paradiseKey === undefined ? cur.gateway.paradiseKey ?? '' : secret(g.paradiseKey, cur.gateway.paradiseKey, 'Chave da Paradise');
    if (paradiseKey && !/^[\w-]{20,200}$/.test(paradiseKey)) throw new Invalid('Chave da Paradise inválida: cole ela inteira, sem espaços. Costuma começar com sk_.');
    const fruitfyToken = g.fruitfyToken === undefined ? cur.gateway.fruitfyToken ?? '' : secret(g.fruitfyToken, cur.gateway.fruitfyToken, 'Token da Fruitfy');
    if (fruitfyToken && !/^[A-Za-z0-9._|/+=-]{20,500}$/.test(fruitfyToken)) throw new Invalid('Token da Fruitfy inválido: cole ele inteiro, sem espaços.');
    const fruitfyStore = g.fruitfyStore === undefined ? cur.gateway.fruitfyStore ?? '' : text(g.fruitfyStore, 60);
    if (fruitfyStore && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(fruitfyStore)) throw new Invalid('Store-Id da Fruitfy inválido: é o UUID da loja, com hífens.');
    const fruitfyProduct = g.fruitfyProduct === undefined ? cur.gateway.fruitfyProduct ?? '' : text(g.fruitfyProduct, 100);
    const atomicfyKey = g.atomicfyKey === undefined ? cur.gateway.atomicfyKey ?? '' : secret(g.atomicfyKey, cur.gateway.atomicfyKey, 'Chave da AtomicfyPag');
    if (atomicfyKey && !/^[\w-]{20,300}$/.test(atomicfyKey)) throw new Invalid('Chave da AtomicfyPag inválida: cole ela inteira, sem espaços. Costuma começar com lgprod_sk_.');
    if (provider === 'paradise' && !bool(g.pixEnabled)) throw new Invalid('A Paradise só cobra no Pix: deixe o Pix ligado.');
    if (provider === 'fruitfy' && !bool(g.pixEnabled)) throw new Invalid('A Fruitfy só cobra no Pix: deixe o Pix ligado.');
    if (provider === 'atomicfy' && !bool(g.pixEnabled)) throw new Invalid('A AtomicfyPag só cobra no Pix: deixe o Pix ligado.');
    if (!bool(g.pixEnabled) && !cardOn) throw new Invalid('Deixe pelo menos um método de pagamento ativo.');
    out.gateway = {
      provider, offerHash: hashCode(g.offerHash, 'Código da oferta'), productHash: hashCode(g.productHash, 'Código do produto'), publicKey: text(g.publicKey, 400), pixEnabled: bool(g.pixEnabled), cardOn, backup: g.backup === undefined ? cur.gateway.backup : bool(g.backup),
      paradiseKey: track('chave da Paradise', paradiseKey, cur.gateway.paradiseKey),
      fruitfyToken: track('token da Fruitfy', fruitfyToken, cur.gateway.fruitfyToken), fruitfyStore, fruitfyProduct,
      payeeName: g.payeeName === undefined ? cur.gateway.payeeName ?? '' : text(g.payeeName, 80),
      atomicfyKey: track('chave da AtomicfyPag', atomicfyKey, cur.gateway.atomicfyKey),
      secretKey: track('chave do gateway', secret(g.secretKey, cur.gateway.secretKey, 'Chave secreta'), cur.gateway.secretKey),
      webhookSecret: track('segredo do webhook', secret(g.webhookSecret, cur.gateway.webhookSecret, 'Segredo do webhook'), cur.gateway.webhookSecret),
    };
    const wh = out.gateway.webhookSecret;
    if (wh && wh !== cur.gateway.webhookSecret && wh.length < 16) throw new Invalid('Segredo do webhook: use pelo menos 16 caracteres.');
  }
  if (body.email) {
    const e = body.email;
    const fromEmail = text(e.fromEmail, 160).toLowerCase();
    const notifyEmail = text(e.notifyEmail, 160).toLowerCase();
    if (fromEmail && !validEmail(fromEmail)) throw new Invalid('E-mail do remetente inválido.');
    if (notifyEmail && !validEmail(notifyEmail)) throw new Invalid('E-mail para avisos de venda inválido.');
    const t = e.templates ?? {};
    out.email = {
      resendApiKey: track('chave do Resend', secret(e.resendApiKey, cur.email.resendApiKey, 'API key'), cur.email.resendApiKey),
      fromEmail, notifyEmail, fromName: text(e.fromName, 80).replace(/[<>"]/g, ''),
      templates: { received: bool(t.received), reminder: bool(t.reminder), paid: bool(t.paid), code: bool(t.code), shipped: bool(t.shipped), movement: bool(t.movement), progress: bool(t.progress), delivered: bool(t.delivered), newSale: bool(t.newSale) },
      progressDays: int(e.progressDays ?? cur.email.progressDays, 2, 30, 'Intervalo do aviso de prazo'),
    };
  }
  if (body.carrier) {
    const c = body.carrier;
    const name = text(c.name, 60);
    if (!name) throw new Invalid('Informe o nome da transportadora.');
    const cnpj = cleanCnpj(c.cnpj);
    if (cnpj && !validCnpj(cnpj)) throw new Invalid('CNPJ da transportadora inválido. Confira os números.');
    const phone = onlyDigits(c.phone);
    if (phone && phone.length !== 10 && phone.length !== 11) throw new Invalid('Telefone da transportadora: use DDD + número. Ex.: 11987654321');
    const sacEmail = text(c.sacEmail, 160).toLowerCase();
    if (sacEmail && !validEmail(sacEmail)) throw new Invalid('E-mail do SAC inválido.');
    const domain = cleanDomain(c.domain);
    if (domain && !validDomain(domain)) throw new Invalid('Domínio da transportadora inválido. Ex.: transportadorarn.com.br');
    if (domain && (domain === cleanDomain(cur.store.siteUrl) || domain === host)) throw new Invalid('Este é o endereço da loja. Use outro domínio para a transportadora.');
    out.carrier = {
      domain, domainOn: domain === cur.carrier.domain && !!cur.carrier.domainOn, name, cnpj, phone, sacEmail, address: text(c.address, 200), baseUrl: url(c.baseUrl, 'URL base da API'), totalDays: int(c.totalDays, 1, 180, 'Prazo máximo de entrega'),
      autoShip: c.autoShip === undefined ? cur.carrier.autoShip : bool(c.autoShip), autoShipHour: int(c.autoShipHour ?? cur.carrier.autoShipHour, 8, 22, 'Horário do envio automático'),
      apiKey: track('chave da transportadora', secret(c.apiKey, cur.carrier.apiKey, 'Chave da API'), cur.carrier.apiKey),
    };
  }
  if (body.alerts) {
    const a = body.alerts;
    const telegramToken = secret(a.telegramToken, cur.alerts.telegramToken, 'Token do bot');
    if (telegramToken && !/^\d{5,15}:[\w-]{30,80}$/.test(telegramToken)) throw new Invalid('Token do bot inválido: copie ele inteiro do BotFather. Ex.: 123456789:AAE…');
    const sameBot = telegramToken === cur.alerts.telegramToken; // bot novo: a conversa precisa ser ligada de novo
    out.alerts = {
      telegramToken: track('token do Telegram', telegramToken, cur.alerts.telegramToken), pix: bool(a.pix), login: bool(a.login), site: bool(a.site),
      ...(sameBot ? {} : { telegramChat: '', telegramName: '' }),
    };
  }
  if (body.delivery) {
    const list: unknown[] = Array.isArray(body.delivery.options) ? body.delivery.options : [];
    if (list.length > 10) throw new Invalid('No máximo 10 opções de entrega.');
    const options = list.map((v): DeliveryOption => {
      const o = (v ?? {}) as Record<string, unknown>;
      const name = text(o.name, 40);
      if (!name) throw new Invalid('Dê um nome para cada opção de entrega.');
      const date = text(o.date, 10);
      if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))) throw new Invalid(`${name}: data inválida.`);
      const price = Math.round(Number(String(o.price ?? 0).replace(',', '.')) * 100) / 100;
      if (!(price >= 0 && price <= 1000)) throw new Invalid(`${name}: acréscimo no frete inválido.`);
      return { id: text(o.id, 20).replace(/[^\w-]/g, '') || crypto.randomBytes(4).toString('hex'), name, text: text(o.text, 80) || 'Receba até {data}', days: int(o.days, 1, 120, `${name}, dias para entregar`), date, price, active: bool(o.active) };
    });
    if (!options.some((o) => o.active)) throw new Invalid('Deixe pelo menos uma opção de entrega ligada.');
    if (new Set(options.map((o) => o.id)).size !== options.length) throw new Invalid('Opção de entrega repetida. Recarregue a página e tente de novo.');
    out.delivery = { options };
  }
  if (body.store) {
    const s = body.store;
    const name = text(s.name, 60);
    if (!name) throw new Invalid('Informe o nome da loja.');
    const supportEmail = text(s.supportEmail, 160).toLowerCase();
    if (supportEmail && !validEmail(supportEmail)) throw new Invalid('E-mail do suporte inválido.');
    const wa = onlyDigits(s.supportWhatsapp).slice(0, 15);
    if (wa && wa.length < 12) throw new Invalid('WhatsApp: use DDI + DDD + número. Ex.: 5511987654321');
    const cnpj = cleanCnpj(s.cnpj);
    if (cnpj && !validCnpj(cnpj)) throw new Invalid('CNPJ inválido. Confira os números.');
    if (s.siteUrl && cur.carrier.domain && cleanDomain(s.siteUrl) === cur.carrier.domain) throw new Invalid('Este domínio está em uso no site da transportadora.');
    const campaignEnds = text(s.campaignEnds, 10);
    if (campaignEnds && !/^\d{4}-\d{2}-\d{2}$/.test(campaignEnds)) throw new Invalid('Último dia da promoção: data inválida.');
    // painel aberto antes desta versão não manda o campo: fica como está
    const promoCoupon = s.promoCoupon === undefined ? cur.store.promoCoupon : text(s.promoCoupon, 20).toUpperCase();
    if (promoCoupon && !/^[A-Z0-9]{2,20}$/.test(promoCoupon)) throw new Invalid('Cupom da promoção: use só letras e números, sem espaço.');
    out.store = {
      name, supportEmail, supportWhatsapp: wa, siteUrl: url(s.siteUrl, 'Endereço do site'),
      promoName: text(s.promoName, 30), campaignEnds, promoCoupon, cnpj, companyName: text(s.companyName, 120), companyAddress: text(s.companyAddress, 200),
      expireDays: int(s.expireDays, 0, 60, 'Cancelar pedido não pago'), reminderHours: int(s.reminderHours, 0, 47, 'Lembrete de pagamento'),
    };
  }
  return { out, changedSecrets };
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  return NextResponse.json(publicView(await DB.config.get()));
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ ok: false, error: 'requisição inválida' }, { status: 400 });
  try {
    const { out, changedSecrets } = clean(body, await DB.config.get(), requestHost(req.headers));
    const next = await DB.config.patch(out);
    const names: Record<string, string> = { pixel: 'pixels', gateway: 'pagamento', email: 'e-mails', carrier: 'transportadora', alerts: 'avisos no Telegram', delivery: 'entrega', store: 'loja' };
    await auditHere('config', Object.keys(out).map((k) => names[k]).join(', '));
    for (const c of changedSecrets) await auditHere('secret', c);
    return NextResponse.json({ ok: true, config: publicView(next) });
  } catch (e) {
    if (e instanceof Invalid) return NextResponse.json({ ok: false, error: e.message }, { status: 400 });
    throw e;
  }
}
