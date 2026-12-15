// Tarefas automáticas: conferir pagamentos, cancelar pedidos vencidos, lembrar o cliente e fazer a cópia diária.
// Servidor ligado direto: a cada 5 minutos. Na Vercel: as visitas à loja e ao painel acionam (no máximo a cada 5 minutos),
// e uma chamada diária (vercel.json) garante que rodem mesmo sem visitas.
import { DB } from './db';
import { setOrderStatus } from './orders';
import { sendEmail } from './email';
import { mailReminder } from './email-templates';
import { checkCarrierDomain } from './carrier-domain';
import { syncPayment } from './payments';
import { createBackup, listBackups } from './backup';
import { cleanLimits } from './ratelimit';
import { dbMode, tryLock } from './sqlite';

const HOUR = 3_600_000;
const EVERY = 5 * 60_000;
const BUDGET = 40_000; // na Vercel cada execução tem tempo contado; o que faltar fica para a próxima

async function runJobs() {
  const started = Date.now();
  const cfg = await DB.config.get();
  const { store, email, gateway } = cfg;
  const open = await DB.orders.byStatus('pix_pending');
  // começa de um ponto sorteado: se o tempo acabar, não são sempre os mesmos que ficam de fora
  const at = Math.floor(Math.random() * open.length);
  for (const o of [...open.slice(at), ...open.slice(0, at)]) {
    if (Date.now() - started > BUDGET) break;
    const age = Date.now() - new Date(o.createdAt).getTime();
    // confere na IronPay quem já tem cobrança: cobre o caso de o aviso de pagamento não chegar
    if (o.payment.txHash && gateway.secretKey) {
      try { await syncPayment(o.id); } catch {
        // sem resposta: não cancela por enquanto um pedido que pode estar pago
        if (age < (store.expireDays + 1) * 24 * HOUR) continue;
      }
      if ((await DB.orders.get(o.id))?.status !== 'pix_pending') continue;
    }
    if (store.expireDays > 0 && age > store.expireDays * 24 * HOUR) {
      await setOrderStatus(o.id, 'canceled', { only: (c) => c.status === 'pix_pending', extra: { expired: true } });
      continue;
    }
    const due = store.reminderHours > 0 && age > store.reminderHours * HOUR && age < 48 * HOUR;
    if (due && !o.reminderAt && email.templates.reminder && o.customer.email) {
      const r = await sendEmail(o.customer.email, mailReminder(o, cfg));
      if (r.ok) await DB.orders.update(o.id, { reminderAt: new Date().toISOString() });
    }
  }
  await cleanLimits();
  // domínio da transportadora apontado para cá: os links passam a usar ele sem precisar conferir no painel
  if (process.env.VERCEL && cfg.carrier.domain && !cfg.carrier.domainOn) await checkCarrierDomain(cfg.carrier.domain);
  const last = (await listBackups())[0];
  if (!last || Date.now() - last.at > 24 * HOUR) await createBackup();
}

const g = globalThis as unknown as { __lojaJobs?: NodeJS.Timeout; __lojaNext?: number };

/** Roda as tarefas se já passou o intervalo. A trava no banco impede dois servidores de rodarem juntos. Nunca lança erro. */
export async function runJobsIfDue() {
  const now = Date.now();
  if (dbMode() === 'none' || now < (g.__lojaNext ?? 0)) return;
  g.__lojaNext = now + EVERY - 20_000;
  try { if (await tryLock('tarefas', EVERY - 20_000)) await runJobs(); } catch (e) { console.error('[tarefas]', e); }
}

export function startJobs() {
  if (g.__lojaJobs || process.env.VERCEL) return;
  g.__lojaJobs = setInterval(runJobsIfDue, EVERY);
  g.__lojaJobs.unref?.();
  setTimeout(runJobsIfDue, 10_000).unref?.();
}
