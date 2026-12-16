import { NextResponse, after } from 'next/server';
import { DB } from '@/lib/db';
import { livePix, syncSoft } from '@/lib/payments';
import { orderView } from '@/lib/order-view';
import { runJobsIfDue } from '@/lib/jobs';

export const maxDuration = 60;

// Consulta pública do pedido pela página de obrigado. Devolve só o necessário (sem dados pessoais).
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  let order = await DB.orders.get(decodeURIComponent((await params).id));
  if (!order) return NextResponse.json({ ok: false }, { status: 404 });
  const found = order;
  after(runJobsIfDue);
  // com um Pix na tela, a consulta ao gateway não segura a resposta: o resultado entra na próxima conferência da página
  if (livePix(found)) after(() => syncSoft(found));
  else {
    await syncSoft(found);
    order = (await DB.orders.get(found.id))!;
  }
  return NextResponse.json({ ok: true, ...(await orderView(order, await DB.config.get())) });
}
