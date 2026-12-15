import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { sendEmail, tplTest } from '@/lib/email';

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const { to } = await req.json().catch(() => ({}));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(to ?? ''))) {
    return NextResponse.json({ ok: false, error: 'Informe um e-mail válido para o teste.' }, { status: 400 });
  }
  const cfg = await DB.config.get();
  const res = await sendEmail(String(to), `Teste de e-mail · ${cfg.store.name}`, tplTest(cfg));
  if (res.ok) return NextResponse.json({ ok: true });
  const error =
    res.reason === 'no-api-key' ? 'Salve a API key do Resend antes de testar.'
    : `O Resend recusou o envio: ${res.detail || 'erro desconhecido'}`;
  return NextResponse.json({ ok: false, error });
}
