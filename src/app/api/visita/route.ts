import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { clientIp, tooMany } from '@/lib/ratelimit';
import { dbMode } from '@/lib/sqlite';
import { cleanVisitor, markVisit, visitOf } from '@/lib/visits';

const ROBOT = /bot|crawl|spider|slurp|preview|externalhit|headless|lighthouse/i;

/** Conta a visita de um aparelho. Robôs e o próprio lojista (com o painel aberto) ficam de fora. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const id = cleanVisitor(b?.id);
  if (!id || (b.step !== 'visit' && b.step !== 'checkout')) return NextResponse.json({ ok: false }, { status: 400 });
  if (dbMode() === 'none' || ROBOT.test(req.headers.get('user-agent') || 'bot') || (await isAdmin())) return NextResponse.json({ ok: true });
  // limite folgado: no celular muita gente sai pelo mesmo IP da operadora
  if (await tooMany('visit:' + clientIp(req.headers), 300, 10 * 60_000)) return NextResponse.json({ ok: false }, { status: 429 });
  await markVisit(visitOf(id), b.step);
  return NextResponse.json({ ok: true });
}
