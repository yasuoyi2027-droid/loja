import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { auditHere, isAdmin, verify } from '@/lib/auth';
import { clientIp } from '@/lib/ratelimit';
import { createBackup, listBackups, readBackup } from '@/lib/backup';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400, extra = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });

export async function GET() {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  return NextResponse.json({ ok: true, backups: await listBackups() });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  const b = await req.json().catch(() => ({}));
  if (b.action === 'create') {
    await createBackup();
    await auditHere('backup');
    return NextResponse.json({ ok: true, backups: await listBackups() });
  }
  if (b.action === 'download') {
    // o arquivo leva dados dos clientes e as chaves: pede a senha de novo
    const r = await verify(String(b.password ?? ''), String(b.code ?? ''), clientIp(await headers()));
    if (!r.ok) return bad(r.error, r.status === 401 ? 403 : r.status, { need: r.need });
    const file = await readBackup(String(b.name ?? ''));
    if (!file) return bad('Cópia não encontrada.', 404);
    await auditHere('backup-download', String(b.name));
    return new NextResponse(file, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${b.name}"` } });
  }
  return bad('Ação desconhecida.');
}
