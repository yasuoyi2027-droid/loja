import { NextResponse } from 'next/server';
import { lookupTracking } from '@/lib/track';

// Consulta pública em JSON (a mesma do site da transportadora). Só movimentações reais.
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const data = await lookupTracking(decodeURIComponent((await params).code));
  if (!data) return NextResponse.json({ ok: false, error: 'não encontrado' }, { status: 404 });
  return NextResponse.json({ ok: true, ...data });
}
