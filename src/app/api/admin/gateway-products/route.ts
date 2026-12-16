import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { listProducts } from '@/lib/ironpay';
import { GatewayError } from '@/lib/tx';

// Lista os produtos da conta IronPay para o lojista escolher no painel. Só consulta.
export async function POST() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  if (!(await DB.config.get()).gateway.secretKey) return NextResponse.json({ ok: false, error: 'Salve o token antes de buscar.' }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, products: await listProducts() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof GatewayError ? e.message : 'Não foi possível buscar os produtos.' }, { status: 502 });
  }
}
