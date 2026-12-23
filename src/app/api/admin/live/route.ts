import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { liveNow } from '@/lib/live';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await liveNow()) });
}
