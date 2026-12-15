import { NextResponse } from 'next/server';
import { auditHere, isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { hashKey, newInboundKey } from '@/lib/integration';

/** Gera ou revoga a chave do sistema de entregas. A chave aparece uma única vez; a loja guarda só o hash. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const { action } = await req.json().catch(() => ({}));
  if (action === 'create') {
    const key = newInboundKey();
    await DB.config.patch({ carrier: { inboundKeyHash: hashKey(key), inboundKeyHint: key.slice(-4) } });
    await auditHere('secret', 'chave da integração de entregas');
    return NextResponse.json({ ok: true, key, hint: key.slice(-4) });
  }
  if (action === 'revoke') {
    await DB.config.patch({ carrier: { inboundKeyHash: '', inboundKeyHint: '' } });
    await auditHere('secret', 'chave da integração revogada');
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false, error: 'Ação desconhecida.' }, { status: 400 });
}
