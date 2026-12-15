import { NextResponse } from 'next/server';
import { auditHere, isAdmin } from '@/lib/auth';
import { DB, newEventId, type ReturnRequest } from '@/lib/db';
import { KIND_LABEL, RETURN_STATUS } from '@/lib/returns';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

const rows = async () =>
  (await DB.orders.list()).flatMap((o) => (o.returns ?? []).map((r) => ({ ...r, orderId: o.id, customer: o.customer, total: o.total, orderStatus: o.status, method: o.payment.method })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export async function GET() {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  return NextResponse.json({ ok: true, returns: await rows() });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  const b = await req.json().catch(() => ({}));
  const now = new Date().toISOString();
  let fail: NextResponse | null = null;
  let refunded = '';
  const no = (error: string, status = 400) => { fail = bad(error, status); return null; };
  const res = await DB.orders.change(String(b.orderId ?? ''), (order) => {
    const list = structuredClone(order.returns ?? []);

    if (b.create) {
      const kind = b.create.kind as ReturnRequest['kind'];
      const reason = text(b.create.reason, 1000);
      if (!KIND_LABEL[kind]) return no('Escolha o tipo.');
      if (!reason) return no('Descreva o motivo.');
      list.push({ id: newEventId(), createdAt: now, updatedAt: now, kind, reason, status: 'aberto', source: 'loja' });
    } else {
      const r = list.find((x) => x.id === b.id);
      if (!r) return no('Solicitação não encontrada.', 404);
      if (b.status !== undefined) {
        if (!RETURN_STATUS.includes(b.status)) return no('Situação inválida.');
        r.status = b.status;
      }
      if (b.note !== undefined) r.note = text(b.note, 1000) || undefined;
      if (b.refund !== undefined) {
        const v = Math.round(Number(b.refund) * 100) / 100;
        const others = list.filter((x) => x.id !== r.id && x.refundedAt).reduce((n, x) => n + (x.refund ?? 0), 0);
        if (!Number.isFinite(v) || v <= 0 || v + others > order.total + 0.001) return no(`Informe um valor de até R$ ${(order.total - others).toFixed(2).replace('.', ',')}.`);
        r.refund = v;
        r.refundedAt = now;
        refunded = `${order.id} · R$ ${v.toFixed(2).replace('.', ',')}`;
      }
      r.updatedAt = now;
    }
    return { returns: list };
  });
  if (fail) return fail;
  if (!res) return bad('Pedido não encontrado.', 404);
  if (refunded) await auditHere('refund', refunded);
  return NextResponse.json({ ok: true, returns: await rows() });
}
