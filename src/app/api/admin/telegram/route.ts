import { NextResponse } from 'next/server';
import { auditHere, isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { botInfo, findChats, sendTest } from '@/lib/telegram';

export const dynamic = 'force-dynamic';
const no = () => NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
const fail = (error: string) => NextResponse.json({ ok: false, error });

/** Nome do bot salvo, para o link que abre a conversa. */
export async function GET() {
  if (!(await isAdmin())) return no();
  const token = (await DB.config.get()).alerts.telegramToken;
  return NextResponse.json(token ? await botInfo(token) : { ok: true, username: '' });
}

/** find: acha quem falou com o bot e liga se for um só. use: liga a conversa escolhida. test: manda um aviso de teste. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return no();
  const b = await req.json().catch(() => ({}));
  const cfg = await DB.config.get();
  const token = cfg.alerts.telegramToken;
  if (!token) return fail('Salve o token do bot antes.');
  if (b.action === 'test') {
    if (!cfg.alerts.telegramChat) return fail('Ligue a sua conversa antes de testar.');
    const r = await sendTest(cfg, '✅ Teste do painel', ['Os avisos da loja estão chegando aqui.']);
    return r.ok ? NextResponse.json({ ok: true }) : fail(r.error!);
  }
  // a conversa escolhida precisa estar na lista do próprio Telegram: o número não é aceito de fora
  const found = await findChats(token);
  if (!found.ok) return fail(found.error);
  if (!found.chats.length) return fail('Ninguém falou com o bot ainda. Abra a conversa com ele, toque em Iniciar, mande um “oi” e clique aqui de novo.');
  const chat = b.action === 'use' ? found.chats.find((c) => c.id === String(b.chat)) : found.chats.length === 1 ? found.chats[0] : undefined;
  if (!chat) return NextResponse.json({ ok: true, chats: found.chats });
  const next = { ...cfg, alerts: { ...cfg.alerts, telegramChat: chat.id, telegramName: chat.name } };
  const r = await sendTest(next, '✅ Telegram ligado', ['Você vai receber aqui os avisos da loja.']);
  if (!r.ok) return fail(r.error!);
  await DB.config.patch({ alerts: { telegramChat: chat.id, telegramName: chat.name } });
  await auditHere('config', 'Telegram ligado');
  return NextResponse.json({ ok: true, linked: chat.name });
}
