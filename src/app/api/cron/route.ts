import { NextResponse } from 'next/server';
import { runJobsIfDue } from '@/lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Chamada diária da Vercel (vercel.json). Só dispara as tarefas, no máximo uma vez a cada 5 minutos: não devolve nem aceita dados.
export async function GET() {
  await runJobsIfDue();
  return NextResponse.json({ ok: true });
}
