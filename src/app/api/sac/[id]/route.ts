import { NextResponse, after } from 'next/server';
import { clientIp, tooMany } from '@/lib/ratelimit';
import { notifyTicket } from '@/lib/sac';
import { cleanText, forClient, MAX_MESSAGES, newMessage, Tickets, tokenOk } from '@/lib/tickets';

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
type Ctx = { params: Promise<{ id: string }> };

async function mine(req: Request, { params }: Ctx) {
  const t = await Tickets.get((await params).id.slice(0, 20));
  return t && tokenOk(t, req.headers.get('x-sac-token')) ? t : null;
}

/** A conversa do próprio cliente. ?aberta=1 avisa que ele está com ela na tela. */
export async function GET(req: Request, ctx: Ctx) {
  const t = await mine(req, ctx);
  if (!t) return bad('Atendimento não encontrado.', 404);
  if (new URL(req.url).searchParams.get('aberta') && Date.now() - new Date(t.seenAt ?? 0).getTime() > 10_000) {
    const seenAt = new Date().toISOString();
    after(() => Tickets.change(t.id, () => ({ seenAt })).then(() => {}));
  }
  return NextResponse.json({ ok: true, ticket: forClient(t) });
}

/** Nova mensagem do cliente. Escrever num atendimento encerrado abre ele de novo. */
export async function POST(req: Request, ctx: Ctx) {
  if (await tooMany('sacmsg:' + clientIp(req.headers), 20, 5 * 60_000)) return bad('Muitas mensagens em sequência. Aguarde um pouco.', 429);
  const t = await mine(req, ctx);
  if (!t) return bad('Atendimento não encontrado.', 404);
  const text = cleanText((await req.json().catch(() => ({}))).text, 2000);
  if (!text) return bad('Escreva a mensagem.');
  const msg = newMessage('client', text);
  let first = false; // avisa o lojista uma vez por leva de mensagens, não a cada linha
  const r = await Tickets.change(t.id, (c) => {
    if (c.messages.length >= MAX_MESSAGES) return null;
    first = !c.unread;
    return { messages: [...c.messages, msg], updatedAt: msg.at, seenAt: msg.at, status: 'open', unread: true };
  });
  if (!r?.changed) return bad('Esta conversa ficou longa demais. Abra um novo atendimento.', 409);
  if (first) after(() => notifyTicket(r.ticket, text));
  return NextResponse.json({ ok: true, ticket: forClient(r.ticket) });
}
