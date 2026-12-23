import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { isPlace, markLive } from '@/lib/live';
import { clientIp } from '@/lib/ratelimit';
import { dbMode } from '@/lib/sqlite';
import { cleanVisitor } from '@/lib/visits';

const ROBOT = /bot|crawl|spider|slurp|preview|externalhit|headless|lighthouse/i;

// Freio na memória do servidor: o sinal é frequente e não vale uma gravação a mais no banco para cada um.
const seen = new Map<string, { n: number; until: number }>();
function flood(ip: string) {
  const now = Date.now();
  if (seen.size > 5000) seen.clear();
  const s = seen.get(ip);
  if (!s || s.until < now) { seen.set(ip, { n: 1, until: now + 60_000 }); return false; }
  return ++s.n > 200; // folgado: no celular muita gente sai pelo mesmo IP da operadora
}

/** Sinal de "estou com a loja aberta". Robôs e o próprio lojista ficam de fora. Falhar aqui nunca chega ao cliente. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const id = cleanVisitor(b?.id);
  if (!id || !isPlace(b.place)) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    if (dbMode() !== 'none' && !ROBOT.test(req.headers.get('user-agent') || 'bot') && !flood(clientIp(req.headers)) && !(await isAdmin())) await markLive(id, b.place);
  } catch (e) {
    console.error('[agora]', e);
  }
  return NextResponse.json({ ok: true });
}
