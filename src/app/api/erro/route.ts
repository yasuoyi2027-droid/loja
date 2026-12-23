import { NextResponse } from 'next/server';
import { clientIp, tooMany } from '@/lib/ratelimit';
import { alertOwner, deviceOf } from '@/lib/telegram';

/** A tela "Algo deu errado" apareceu para alguém. O conteúdo vem do navegador: só serve de aviso, e com limite por IP. */
export async function POST(req: Request) {
  const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  try {
    if (await tooMany('erro:' + clientIp(req.headers), 3, 10 * 60_000)) return NextResponse.json({ ok: true });
    const b = await req.json();
    const path = text(b?.path, 100).split('?')[0];
    alertOwner({ kind: 'site', key: 'tela', title: '⚠️ Um cliente viu “Algo deu errado”', lines: [`Página: ${path || '/'}`, `Aparelho: ${deviceOf(req.headers.get('user-agent') || '')}`, `Erro: ${text(b?.message, 200) || 'sem detalhe'}`] });
  } catch {}
  return NextResponse.json({ ok: true });
}
