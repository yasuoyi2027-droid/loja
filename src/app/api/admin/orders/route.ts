import { NextResponse } from 'next/server';
import { DB } from '@/lib/db';
import { isAdmin } from '@/lib/auth';
import { addEvent, notifyMovement, setOrderStatus } from '@/lib/orders';
import { ORDER_STATUSES, type OrderStatus } from '@/lib/tracking';

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const cleanCode = (v: unknown) => String(v ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);

export async function GET() {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  const { carrier } = await DB.config.get();
  return NextResponse.json({ ok: true, orders: await DB.orders.list(), maxDays: carrier.totalDays, autoShip: { autoShip: carrier.autoShip, autoShipHour: carrier.autoShipHour } });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  let body: any;
  try { body = await req.json(); } catch { return bad('requisição inválida'); }

  // 1) vários códigos de rastreio de uma vez
  if (Array.isArray(body.bulkTracking)) {
    let saved = 0;
    for (const row of body.bulkTracking.slice(0, 500)) {
      const code = cleanCode(row?.trackingCode);
      if (!row?.id || !code) continue;
      const other = await DB.orders.byTracking(code);
      if (other && other.id !== row.id) continue; // código já usado em outro pedido
      if (await DB.orders.update(String(row.id), { trackingCode: code })) saved++;
    }
    return NextResponse.json({ ok: true, saved, orders: await DB.orders.list() });
  }

  const id = String(body.id ?? '');
  const order = await DB.orders.get(id);
  if (!order) return bad('Pedido não encontrado.', 404);

  // 2) código de rastreio
  if (body.trackingCode !== undefined) {
    const code = cleanCode(body.trackingCode);
    if (code) {
      const other = await DB.orders.byTracking(code);
      if (other && other.id !== id) return bad(`Este código já está no pedido ${other.id}.`);
    }
    await DB.orders.update(id, { trackingCode: code || undefined });
  }

  // segurar ou liberar o envio automático
  if (typeof body.holdShip === 'boolean') await DB.orders.update(id, { holdShip: body.holdShip });

  let email: string = 'none';

  // 3) movimentação manual
  if (body.addEvent) {
    const status = String(body.addEvent.status ?? '').trim().slice(0, 120);
    if (!status) return bad('Escolha a etapa da movimentação.');
    const date = body.addEvent.date ? new Date(body.addEvent.date) : new Date();
    if (isNaN(date.getTime())) return bad('Data inválida.');
    if (date.getTime() > Date.now() + 60_000) return bad('A data da movimentação não pode estar no futuro.');
    const ev = { date: date.toISOString(), status, location: String(body.addEvent.location ?? '').trim().slice(0, 80) || undefined, source: 'manual' as const };
    await DB.orders.change(id, (o) => ({ events: addEvent(o, ev) }));
    if (body.notify === true) email = await notifyMovement(id, { ...ev, id: '' });
  }
  if (body.removeEvent) {
    await DB.orders.change(id, (o) => ({ events: (o.events ?? []).filter((e) => e.id !== body.removeEvent) }));
  }

  // 4) status (dispara e-mail e registra a movimentação com a hora real)
  if (body.status !== undefined) {
    if (!ORDER_STATUSES.includes(body.status)) return bad('Status inválido.');
    const res = await setOrderStatus(id, body.status as OrderStatus);
    if (res.error) return bad(res.error);
    email = res.email;
  }

  return NextResponse.json({ ok: true, order: await DB.orders.get(id), email });
}
