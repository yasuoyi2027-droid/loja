import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { DB, type Order } from '@/lib/db';
import { emailReply } from '@/lib/sac';
import { cleanText, MAX_MESSAGES, newMessage, Tickets, type Ticket } from '@/lib/tickets';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

const brief = (o: Order) => ({ id: o.id, trackingCode: o.trackingCode, status: o.status, name: o.customer.name, total: o.total });

/** Junta cada conversa com o pedido do cliente: pelo código informado ou pelo mesmo e-mail. O token nunca sai daqui. */
async function rows() {
  const [tickets, orders] = await Promise.all([Tickets.list(), DB.orders.list()]);
  return tickets.map(({ token: _token, ...t }: Ticket) => {
    const byCode = t.code ? orders.find((o) => o.trackingCode === t.code || o.id === t.code) : undefined;
    const byEmail = orders.filter((o) => o.customer.email.toLowerCase() === t.email);
    const order = byCode ?? byEmail[0];
    return { ...t, order: order ? brief(order) : null, sameEmail: !!order && order.customer.email.toLowerCase() === t.email };
  });
}

export async function GET() {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  return NextResponse.json({ ok: true, tickets: await rows() });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? '');
  if (b.remove === true) {
    await Tickets.remove(id);
    return NextResponse.json({ ok: true, tickets: await rows() });
  }
  let email = 'none';
  if (b.reply !== undefined) {
    const text = cleanText(b.reply, 4000);
    if (!text) return bad('Escreva a resposta.');
    const msg = newMessage('team', text);
    const r = await Tickets.change(id, (c) => (c.messages.length >= MAX_MESSAGES + 50 ? null : { messages: [...c.messages, msg], updatedAt: msg.at, status: 'answered', unread: false }));
    if (!r) return bad('Atendimento não encontrado.', 404);
    if (!r.changed) return bad('Esta conversa ficou longa demais.', 409);
    email = await emailReply(r.ticket, text);
  } else if (b.read === true || b.status === 'closed' || b.status === 'open') {
    const r = await Tickets.change(id, (c) => (b.read === true ? (c.unread ? { unread: false } : null) : { status: b.status, unread: false }));
    if (!r) return bad('Atendimento não encontrado.', 404);
  } else return bad('Ação inválida.');
  return NextResponse.json({ ok: true, email, tickets: await rows() });
}
