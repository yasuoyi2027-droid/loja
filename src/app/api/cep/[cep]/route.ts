import { NextResponse } from 'next/server';

export async function GET(_: Request, { params }: { params: Promise<{ cep: string }> }) {
  const cep = (await params).cep.replace(/\D/g, '');
  if (cep.length !== 8) return NextResponse.json({ erro: true, msg: 'cep inválido' }, { status: 400 });
  try {
    const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { next: { revalidate: 60 * 60 } });
    const j = await r.json();
    return NextResponse.json(j);
  } catch (e) {
    return NextResponse.json({ erro: true, msg: 'falha ao consultar viacep' }, { status: 500 });
  }
}
