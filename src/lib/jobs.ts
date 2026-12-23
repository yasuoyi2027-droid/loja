// Tarefas automáticas: conferir pagamentos, cancelar pedidos vencidos, lembrar o cliente e fazer a cópia diária.
// Servidor ligado direto: a cada 5 minutos. Na Vercel: as visitas à loja e ao painel acionam (no máximo a cada 5 minutos),
// e uma chamada diária (vercel.json) garante que rodem mesmo sem visitas.
import { DB, type Config, type Order } from './db';
import { setOrderStatus } from './orders';
import { sendEmail } from './email';
import { mailNotice, mailProgress, mailReminder } from './email-templates';
import { deliveryTerm, shipPlan } from './tracking';
import { checkCarrierDomain } from './carrier-domain';
import { retryPurchases } from './meta-capi';
import { retryUtmify } from './utmify';
import { syncPayment } from './payments';
import { canCheck } from './gateway';
import { createBackup, listBackups } from './backup';
import { cleanLimits } from './ratelimit';
import { deliverAlert } from './telegram';
import { cleanVisits } from './visits';
import { dbMode, tryLock } from './sqlite';

const HOUR = 3_600_000;
const EVERY = 5 * 60_000;
const BUDGET = 40_000; // na Vercel cada execução tem tempo contado; o que faltar fica para a próxima

/**
 * Encomendas a caminho: avisa o cliente de quanto do prazo já passou e avisa a loja quando ele está acabando.
 * O intervalo conta da última novidade de verdade, então quem acabou de receber uma movimentação não recebe outro e-mail.
 */
async function followDeliveries(cfg: Config, started: number) {
  const { email, carrier } = cfg;
  for (const { id } of await DB.orders.byStatus('shipped')) {
    if (Date.now() - started > BUDGET) break;
    const o = await DB.orders.get(id);
    const term = o && o.status === 'shipped' ? deliveryTerm(o.events, carrier.totalDays, o.delivery?.until) : null;
    if (!o || !term) continue;
    const now = Date.now();
    const lastNews = Math.max(term.start, +new Date(o.progressAt || 0), ...(o.events ?? []).map((e) => +new Date(e.date)));
    if (email.templates.progress && o.customer.email && !term.late && now - lastNews >= email.progressDays * 24 * HOUR) {
      const r = await sendEmail(o.customer.email, mailProgress(o, cfg, now));
      // sem resposta do Resend o e-mail pode ter saído: conta como enviado para não repetir
      if (r.ok || r.reason === 'exception') await DB.orders.update(id, { progressAt: new Date(now).toISOString() });
    }
    const stage = term.late ? 'late' : term.limit - now < Math.min(5, Math.ceil(term.total / 3)) * 24 * HOUR ? 'near' : undefined;
    if (stage && o.termWarned !== stage && email.notifyEmail) {
      const code = o.trackingCode || id, limit = new Date(term.limit).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      const r = await sendEmail(email.notifyEmail, mailNotice(cfg,
        stage === 'late' ? `Encomenda ${code} passou do prazo` : `Encomenda ${code} perto do fim do prazo`,
        `${o.customer.name}, ${o.address.city}/${o.address.state}.\nPrazo de ${term.total} ${term.total === 1 ? 'dia' : 'dias'}: ${stage === 'late' ? 'terminou' : 'termina'} em ${limit}.\nSe já foi entregue, marque como entregue. Se não foi, confira onde está e fale com o cliente.`,
        `/admin/rastreio?id=${encodeURIComponent(id)}`));
      if (r.ok || r.reason === 'exception') await DB.orders.update(id, { termWarned: stage });
    }
  }
}

/** Pedidos pagos ontem: marca como enviados na hora combinada, avisa o cliente e manda a lista para a loja conferir. */
async function shipPaid(cfg: Config, started: number) {
  const sent: string[] = [];
  const due = (o: Order) => shipPlan(o, cfg.carrier)?.state === 'due' && shipPlan(o, cfg.carrier)!.at <= Date.now();
  for (const o of await DB.orders.byStatus('paid')) {
    if (Date.now() - started > BUDGET) break;
    if (!due(o)) continue;
    const r = await setOrderStatus(o.id, 'shipped', { only: due });
    if (r.changed && r.order) sent.push(`${r.order.trackingCode} · ${r.order.customer.name}, ${r.order.address.city}/${r.order.address.state}`);
  }
  if (!sent.length || !cfg.email.notifyEmail) return;
  await sendEmail(cfg.email.notifyEmail, mailNotice(cfg,
    sent.length === 1 ? '1 pedido marcado como enviado' : `${sent.length} pedidos marcados como enviados`,
    `${sent.join('\n')}\n\nAlgum não foi postado? Em Pedidos, volte o status dele para Pago: a postagem sai do rastreio e ele só segue quando você marcar.`,
    '/admin/pedidos'));
}

async function runJobs() {
  const started = Date.now();
  const cfg = await DB.config.get();
  const { store, email } = cfg;
  const open = await DB.orders.byStatus('pix_pending');
  // começa de um ponto sorteado: se o tempo acabar, não são sempre os mesmos que ficam de fora
  const at = Math.floor(Math.random() * open.length);
  for (const o of [...open.slice(at), ...open.slice(0, at)]) {
    if (Date.now() - started > BUDGET) break;
    const age = Date.now() - new Date(o.createdAt).getTime();
    // confere no gateway quem já tem cobrança: cobre o caso de o aviso de pagamento não chegar
    if (o.payment.txHash && canCheck(cfg, o.payment.gateway)) {
      try { await syncPayment(o.id); } catch {
        // sem resposta: não cancela por enquanto um pedido que pode estar pago
        if (age < (store.expireDays + 1) * 24 * HOUR) continue;
      }
      if ((await DB.orders.get(o.id))?.status !== 'pix_pending') continue;
    }
    if (store.expireDays > 0 && age > store.expireDays * 24 * HOUR) {
      await setOrderStatus(o.id, 'canceled', { only: (c) => c.status === 'pix_pending', extra: { expired: true, ad: undefined } });
      continue;
    }
    const due = store.reminderHours > 0 && age > store.reminderHours * HOUR && age < 48 * HOUR;
    if (due && !o.reminderAt && email.templates.reminder && o.customer.email) {
      const r = await sendEmail(o.customer.email, mailReminder(o, cfg));
      if (r.ok) await DB.orders.update(o.id, { reminderAt: new Date().toISOString() });
    }
  }
  await shipPaid(cfg, started);
  await followDeliveries(cfg, started);
  await retryPurchases(() => Date.now() - started > BUDGET);
  await retryUtmify(() => Date.now() - started > BUDGET);
  await cleanLimits();
  await cleanVisits();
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
  try { if (await tryLock('tarefas', EVERY - 20_000)) await runJobs(); } catch (e) {
    console.error('[tarefas]', e);
    await deliverAlert({ kind: 'site', key: 'tarefas', minutes: 60, title: '🟡 Tarefas automáticas com erro', lines: [e instanceof Error ? e.message : 'sem detalhe'] });
  }
}

export function startJobs() {
  if (g.__lojaJobs || process.env.VERCEL) return;
  g.__lojaJobs = setInterval(runJobsIfDue, EVERY);
  g.__lojaJobs.unref?.();
  setTimeout(runJobsIfDue, 10_000).unref?.();
}
