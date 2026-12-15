import { NextResponse } from 'next/server';
import { dbMode, DbMissing } from '@/lib/sqlite';
import { hasUsablePassword, login, logout } from '@/lib/auth';

export async function POST(req: Request) {
  if (dbMode() === 'none') return NextResponse.json({ ok: false, error: new DbMissing().message }, { status: 503 });
  if (!(await hasUsablePassword())) {
    return NextResponse.json({ ok: false, error: 'Defina ADMIN_PASSWORD no servidor (10 caracteres ou mais, diferente da senha de exemplo) para liberar o painel.' }, { status: 503 });
  }
  const { password, code } = await req.json().catch(() => ({}));
  const r = await login(String(password ?? ''), String(code ?? ''));
  if (r.ok) return NextResponse.json({ ok: true });
  return NextResponse.json({ ok: false, error: r.error, need: r.need }, { status: r.status });
}

export async function DELETE() {
  await logout();
  return NextResponse.json({ ok: true });
}
