import { NextResponse, after } from 'next/server';
import { clientIp, tooMany } from '@/lib/ratelimit';
import { dbMode } from '@/lib/sqlite';
import { notifyTicket } from '@/lib/sac';
import { cleanText, forClient, Tickets } from '@/lib/tickets';
import { normalizeCode } from '@/lib/tracking';
import { validEmail } from '@/lib/validators';

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

/** O cliente abre um atendimento pelo SAC do site. */
export async function POST(req: Request) {
  if (dbMode() === 'none') return bad('O atendimento está indisponível no momento.', 503);
  const ip = clientIp(req.headers);
  if (await tooMany('sac:' + ip, 5, 15 * 60_000) || await tooMany('sac:*', 300, 15 * 60_000)) return bad('Muitas mensagens em sequência. Aguarde alguns minutos.', 429);
  const b = await req.json().catch(() => ({}));
  if (b.site) return bad('Não foi possível enviar.'); // campo invisível: só robô preenche
  const name = cleanText(b.name, 80).replace(/\n/g, ' ');
  const email = cleanText(b.email, 160).toLowerCase();
  const text = cleanText(b.text, 2000);
  if (name.length < 2) return bad('Informe o seu nome.');
  if (!validEmail(email)) return bad('Informe um e-mail válido.');
  if (text.length < 3) return bad('Escreva a sua dúvida.');
  const code = normalizeCode(b.code).replace(/[^A-Z0-9-]/g, '').slice(0, 40);
  const t = await Tickets.create({ name, email, code: code || undefined, topic: cleanText(b.topic, 160) || undefined }, text);
  after(() => notifyTicket(t, text));
  return NextResponse.json({ ok: true, token: t.token, ticket: forClient(t) });
}
