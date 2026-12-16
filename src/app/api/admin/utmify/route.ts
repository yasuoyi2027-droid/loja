import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { utmifyStatus } from '@/lib/utmify';

export const dynamic = 'force-dynamic';

/** Resultado do último envio de venda à UTMify. */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  return NextResponse.json({ ok: true, last: (await utmifyStatus()) ?? null });
}
