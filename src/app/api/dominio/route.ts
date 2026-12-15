import { NextResponse } from 'next/server';
import { kvGet } from '@/lib/sqlite';

export const dynamic = 'force-dynamic';

// O painel chama este endereço pelo domínio da transportadora para saber se ele já chega nesta loja.
export async function GET() {
  return NextResponse.json({ teste: await kvGet<string>('dominio-teste') });
}
