import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { capiStatus, testCapi } from '@/lib/meta-capi';
import { clientIp } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';
const no = () => NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });

/** Resultado do último envio de compra ao Meta. */
export async function GET() {
  if (!(await isAdmin())) return no();
  return NextResponse.json({ ok: true, last: (await capiStatus()) ?? null });
}

/** Manda um evento de teste com o código da aba "Testar eventos". */
export async function POST(req: Request) {
  if (!(await isAdmin())) return no();
  const code = String((await req.json().catch(() => ({})))?.code ?? '').trim().toUpperCase();
  if (!/^TEST\d{1,10}$/.test(code)) return NextResponse.json({ ok: false, error: 'Cole o código da aba “Testar eventos” do Meta. Ex.: TEST12345' }, { status: 400 });
  return NextResponse.json(await testCapi(code, clientIp(req.headers), req.headers.get('user-agent')));
}
