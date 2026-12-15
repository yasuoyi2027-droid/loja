import { NextResponse, after } from 'next/server';
import { DB } from '@/lib/db';
import { addEvent, notifyMovement, setOrderStatus } from '@/lib/orders';
import { denyIntegration } from '@/lib/integration';
import { normalizeCode } from '@/lib/tracking';

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

/**
 * POST /api/integracao/movimentacoes
 * { "codigo": "RN0000000000", "status": "Em trânsito", "local": "Extrema/MG", "data": "2026-12-15T10:00:00-03:00", "situacao": "enviado" }
 * "situacao" é opcional (enviado | entregue) e muda o pedido, disparando o e-mail ao cliente.
 * Enviar a mesma movimentação de novo não duplica.
 */
export async function POST(req: Request) {
  const deny = await denyIntegration(req);
  if (deny) return deny;
  const b = await req.json().catch(() => null);
  if (!b) return bad('JSON inválido.');
  const code = normalizeCode(b.codigo);
  const order = code ? (await DB.orders.byTracking(code)) || (await DB.orders.get(code)) : undefined;
  if (!order) return bad('Código não encontrado.', 404);
  if (order.status === 'canceled') return bad('Este pedido está cancelado.', 409);
  if (order.status === 'pix_pending') return bad('Este pedido ainda não foi pago.', 409);

  const status = text(b.status, 120);
  const situacao = text(b.situacao, 20);
  if (situacao && situacao !== 'enviado' && situacao !== 'entregue') return bad('situacao: use enviado ou entregue.');
  if (!status && !situacao) return bad('Informe status ou situacao.');
  const when = b.data ? new Date(b.data) : new Date();
  if (isNaN(when.getTime())) return bad('data: use o formato 2026-12-15T10:00:00-03:00.');
  if (when.getTime() > Date.now() + 5 * 60_000) return bad('data: a movimentação não pode estar no futuro.');
  const date = when.toISOString();

  let duplicate = false;
  if (status) {
    const ev = { date, status, location: text(b.local, 80) || undefined, source: 'carrier' as const };
    const r = await DB.orders.change(order.id, (o) =>
      (o.events ?? []).some((e) => e.status.toLowerCase() === status.toLowerCase() && (b.data ? e.date === date : Math.abs(new Date(e.date).getTime() - when.getTime()) < 60_000)) ? null : { events: addEvent(o, ev) });
    duplicate = !!r && !r.changed;
    // histórico antigo importado de uma vez não vira uma enxurrada de e-mails; com situacao o aviso é o da mudança de status
    if (r?.changed && !situacao && Date.now() - when.getTime() < 48 * 3_600_000) after(() => notifyMovement(order.id, { ...ev, id: '' }));
  }
  const now = (await DB.orders.get(order.id))!.status;
  if (situacao === 'enviado' && now === 'paid') await setOrderStatus(order.id, 'shipped');
  if (situacao === 'entregue' && now !== 'delivered') await setOrderStatus(order.id, 'delivered');
  const o = (await DB.orders.get(order.id))!;
  return NextResponse.json({ ok: true, duplicada: duplicate, pedido: o.id, situacao: { paid: 'pago', shipped: 'enviado', delivered: 'entregue' }[o.status as 'paid'] ?? o.status });
}
