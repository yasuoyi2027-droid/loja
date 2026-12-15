// Tarefas automáticas da loja, executadas a cada 5 minutos enquanto o servidor está no ar.
import { DB } from './db';
import { setOrderStatus } from './orders';
import { sendEmail, tplReminder } from './email';
import { syncPayment } from './payments';
import { createBackup, listBackups } from './backup';

const HOUR = 3_600_000;

export async function runJobs() {
  const { store, email, gateway } = DB.config.get();
  const now = Date.now();
  for (const o of DB.orders.byStatus('pix_pending')) {
    const age = now - new Date(o.createdAt).getTime();
    // confere na IronPay quem já tem cobrança: cobre o caso de o aviso de pagamento não chegar
    if (o.payment.txHash && gateway.secretKey) {
      try { await syncPayment(o.id); } catch {
        // sem resposta: não cancela por enquanto um pedido que pode estar pago
        if (age < (store.expireDays + 1) * 24 * HOUR) continue;
      }
      if (DB.orders.get(o.id)?.status !== 'pix_pending') continue;
    }
    if (store.expireDays > 0 && age > store.expireDays * 24 * HOUR) {
      await setOrderStatus(o.id, 'canceled');
      DB.orders.update(o.id, { expired: true });
      continue;
    }
    const due = store.reminderHours > 0 && age > store.reminderHours * HOUR && age < 48 * HOUR;
    if (due && !o.reminderAt && email.templates.reminder && o.customer.email) {
      const r = await sendEmail(o.customer.email, `Seu pedido está aguardando o pagamento — ${store.name}`, tplReminder(o));
      if (r.ok) DB.orders.update(o.id, { reminderAt: new Date().toISOString() });
    }
  }
  const last = listBackups()[0];
  if (!last || now - last.at > 24 * HOUR) await createBackup();
}

const g = globalThis as unknown as { __lojaJobs?: NodeJS.Timeout };

export function startJobs() {
  if (g.__lojaJobs) return;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await runJobs(); } catch (e) { console.error('[tarefas]', e); } finally { running = false; }
  };
  g.__lojaJobs = setInterval(tick, 5 * 60_000);
  g.__lojaJobs.unref?.();
  setTimeout(tick, 10_000).unref?.();
}
