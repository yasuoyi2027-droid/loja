import { NextResponse, after } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { runJobsIfDue } from '@/lib/jobs';
import { isOpenReturn } from '@/lib/returns';
import { Tickets } from '@/lib/tickets';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Contadores usados no menu e nas notificações do painel. */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  after(runJobsIfDue);
  const [orders, cfg, tickets] = await Promise.all([DB.orders.list(), DB.config.get(), Tickets.unread()]);
  const count = (s: string) => orders.filter((o) => o.status === s).length;
  return NextResponse.json({
    ok: true,
    store: cfg.store.name,
    counts: {
      tickets,
      pending: count('pix_pending'),
      toShip: count('paid'),
      shipped: count('shipped'),
      noCode: orders.filter((o) => (o.status === 'paid' || o.status === 'shipped') && !o.trackingCode).length,
      returns: orders.flatMap((o) => o.returns ?? []).filter((r) => isOpenReturn(r.status)).length,
    },
  });
}
