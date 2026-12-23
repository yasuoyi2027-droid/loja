// Envio pelo Resend. Os textos e o visual ficam em email-templates.ts.
import { DB, type Config } from './db';
import { alertOwner } from './telegram';
import type { Mail, Sender } from './email-templates';

export type SendResult = { ok: boolean; reason?: 'no-api-key' | 'rejected' | 'exception'; detail?: string; from?: string };

const clean = (v: string) => v.replace(/[<>"\r\n]/g, '').trim();

/** Quem assina o e-mail. Os de rastreio saem do domínio da transportadora e as respostas caem no SAC dela. */
function senders(cfg: Config, who: Sender): { from: string; replyTo?: string }[] {
  const { email, carrier, store } = cfg;
  const domain = carrier.domain || '';
  const sac = carrier.sacEmail || undefined;
  const shop = email.fromEmail ? [{ from: `${clean(email.fromName || store.name)} <${email.fromEmail}>`, replyTo: store.supportEmail || undefined }] : [];
  if (!domain) return shop;
  if (who === 'carrier') return [{ from: `${clean(carrier.name)} <rastreio@${domain}>`, replyTo: sac }, ...shop];
  // enquanto o domínio da loja não estiver verificado no Resend, o e-mail dela sai pelo domínio da transportadora
  return [...shop, { from: `${clean(email.fromName || store.name)} <pedidos@${domain}>`, replyTo: sac }];
}

/** Versão só texto: ajuda a mensagem a não cair no spam. */
export const toText = (html: string) =>
  html
    .replace(/<head[\s\S]*?<\/head>|<!--[\s\S]*?-->|<div data-pre[\s\S]*?<\/div>/gi, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => (h.startsWith('mailto:') ? t : `${t}: ${h}`))
    .replace(/<br\s*\/?>|<\/(p|tr|h1|h2|div|table)>/gi, '\n')
    .replace(/<\/td>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#8202;/g, ' ').replace(/&#8209;/g, '-').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function sendEmail(to: string, mail: Mail): Promise<SendResult> {
  const cfg = await DB.config.get();
  const apiKey = cfg.email.resendApiKey || process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, reason: 'no-api-key' };
  let last: SendResult = { ok: false, reason: 'rejected', detail: 'Nenhum remetente configurado.' };
  for (const s of senders(cfg, mail.who)) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(`${process.env.RESEND_BASE_URL || 'https://api.resend.com'}/emails`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(15_000),
          body: JSON.stringify({ from: s.from, to: [to], subject: mail.subject, html: mail.html, text: toText(mail.html), ...(s.replyTo ? { reply_to: s.replyTo } : {}) }),
        });
        if (r.ok) return { ok: true, from: s.from };
        const j = await r.json().catch(() => ({}));
        last = { ok: false, reason: 'rejected', detail: j?.message || `HTTP ${r.status}`, from: s.from };
        if (r.status !== 429) break;
        await wait(1_100); // o Resend limita os envios por segundo
      } catch (e) {
        // sem resposta o e-mail pode ter saído: não tenta de novo para não mandar duas vezes
        return { ok: false, reason: 'exception', detail: String(e), from: s.from };
      }
    }
    // só passa para o próximo remetente quando o problema é o domínio
    if (!/domain|verif/i.test(last.detail || '')) break;
  }
  alertOwner({ kind: 'site', key: 'email', min: 2, minutes: 60, title: '🟡 E-mails não estão saindo', lines: [last.detail || 'O Resend recusou o envio.'] });
  return last;
}
