import { NextResponse } from 'next/server';
import { auditHere, isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { kvSet } from '@/lib/sqlite';

export const dynamic = 'force-dynamic';

/** Confere se o domínio da transportadora já abre esta loja. Só então os links passam a usar ele. */
export async function POST() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const { domain } = (await DB.config.get()).carrier;
  if (!domain) return NextResponse.json({ ok: false, error: 'Salve o domínio antes de conferir.' }, { status: 400 });
  const code = crypto.randomUUID();
  await kvSet('dominio-teste', code);
  let found = false;
  try {
    const r = await fetch(`https://${domain}/api/dominio`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    found = r.ok && (await r.json().catch(() => null))?.teste === code;
  } catch { /* sem DNS ou sem certificado ainda */ }
  await DB.config.patch({ carrier: { domainOn: found } });
  if (!found) return NextResponse.json({ ok: false, error: `${domain} ainda não abre esta loja. Confira o domínio na Vercel e o DNS. Depois de configurar, pode levar de minutos a algumas horas.` });
  await auditHere('config', `domínio da transportadora: ${domain}`);
  return NextResponse.json({ ok: true });
}
