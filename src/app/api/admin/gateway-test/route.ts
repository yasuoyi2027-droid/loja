import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { gatewayStatus } from '@/lib/gateway';
import { accountName } from '@/lib/paradise';
import { GatewayError } from '@/lib/tx';

/** Último Pix gerado, ou a última falha, em cada gateway. */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  return NextResponse.json({ ok: true, ironpay: (await gatewayStatus('ironpay')) ?? null, paradise: (await gatewayStatus('paradise')) ?? null });
}

/** Confere a chave da Paradise lendo o nome da conta. Não gera cobrança. */
export async function POST() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  if (!(await DB.config.get()).gateway.paradiseKey) return NextResponse.json({ ok: false, error: 'Salve a chave antes de testar.' }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, name: await accountName() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof GatewayError ? e.message : 'Não foi possível testar a chave.' }, { status: 502 });
  }
}
