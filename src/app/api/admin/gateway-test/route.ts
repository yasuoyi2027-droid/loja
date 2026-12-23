import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { gatewayStatus } from '@/lib/gateway';
import { accountName as paradiseAccount } from '@/lib/paradise';
import { accountName as fruitfyAccount } from '@/lib/fruitfy';
import { accountName as atomicfyAccount } from '@/lib/atomicfy';
import { GatewayError } from '@/lib/tx';

/** Último Pix gerado, ou a última falha, em cada gateway. */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  return NextResponse.json({
    ok: true,
    ironpay: (await gatewayStatus('ironpay')) ?? null,
    paradise: (await gatewayStatus('paradise')) ?? null,
    fruitfy: (await gatewayStatus('fruitfy')) ?? null,
    atomicfy: (await gatewayStatus('atomicfy')) ?? null,
  });
}

/** Confere a chave do gateway principal (Paradise, Fruitfy ou AtomicfyPag) lendo a conta. Não gera cobrança. */
export async function POST() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const g = (await DB.config.get()).gateway;
  try {
    if (g.provider === 'fruitfy') {
      if (!g.fruitfyToken || !g.fruitfyStore) return NextResponse.json({ ok: false, error: 'Salve o token e o Store-Id antes de testar.' }, { status: 400 });
      return NextResponse.json({ ok: true, name: await fruitfyAccount() });
    }
    if (g.provider === 'atomicfy') {
      if (!g.atomicfyKey) return NextResponse.json({ ok: false, error: 'Salve a chave antes de testar.' }, { status: 400 });
      return NextResponse.json({ ok: true, name: await atomicfyAccount() });
    }
    if (!g.paradiseKey) return NextResponse.json({ ok: false, error: 'Salve a chave antes de testar.' }, { status: 400 });
    return NextResponse.json({ ok: true, name: await paradiseAccount() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof GatewayError ? e.message : 'Não foi possível testar a chave.' }, { status: 502 });
  }
}
