import { DB } from './db';
import { sendEmail } from './email';
import { mailNotice, mailSupport } from './email-templates';
import type { EmailOutcome } from './orders';
import type { Ticket } from './tickets';

/** Avisa o lojista por e-mail, se ele informou um endereço em E-mails. */
export async function notifyTicket(t: Ticket, text: string) {
  const cfg = await DB.config.get();
  if (!cfg.email.notifyEmail) return;
  await sendEmail(cfg.email.notifyEmail, mailNotice(cfg, `Atendimento ${t.id}: ${t.name}`, `${t.name} (${t.email}) escreveu no SAC:\n\n${text}`, `/admin/atendimento?id=${t.id}`));
}

/** Manda a resposta para o e-mail do cliente, a não ser que ele esteja com a conversa aberta na tela agora. */
export async function emailReply(t: Ticket, text: string): Promise<EmailOutcome | 'online'> {
  if (t.seenAt && Date.now() - new Date(t.seenAt).getTime() < 25_000) return 'online';
  const r = await sendEmail(t.email, mailSupport(t, await DB.config.get(), text));
  return r.ok ? 'sent' : r.reason === 'no-api-key' ? 'not-configured' : 'failed';
}
