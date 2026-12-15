import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { SAMPLE_KINDS, sampleMail, type SampleKind } from '@/lib/email-samples';
import { validEmail } from '@/lib/validators';

const kindOf = (v: unknown) => (SAMPLE_KINDS.includes(v as SampleKind) ? (v as SampleKind) : null);
async function sample(kind: SampleKind) {
  const last = (await DB.orders.list()).find((o) => o.trackingCode);
  return sampleMail(kind, await DB.config.get(), await DB.catalog.get(), last);
}

/** Mostra o e-mail pronto, com um pedido de exemplo. */
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const kind = kindOf(new URL(req.url).searchParams.get('tipo'));
  if (!kind) return NextResponse.json({ ok: false, error: 'E-mail desconhecido.' }, { status: 400 });
  return NextResponse.json({ ok: true, ...(await sample(kind)) });
}

/** Envia os e-mails de exemplo escolhidos para o endereço informado. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const to = String(b.to ?? '').trim().toLowerCase();
  if (!validEmail(to)) return NextResponse.json({ ok: false, error: 'Informe um e-mail válido para o teste.' }, { status: 400 });
  const kinds = (Array.isArray(b.kinds) ? b.kinds : ['code']).map(kindOf).filter((k: SampleKind | null): k is SampleKind => !!k).slice(0, SAMPLE_KINDS.length);
  let from = '';
  for (const k of kinds as SampleKind[]) {
    const m = await sample(k);
    const r = await sendEmail(to, { ...m, subject: `[Teste] ${m.subject}` });
    if (!r.ok) {
      return NextResponse.json({ ok: false, error: r.reason === 'no-api-key' ? 'Salve a API key do Resend antes de testar.' : r.reason === 'exception' ? 'O Resend não respondeu. Tente de novo.' : `O Resend recusou o envio: ${r.detail || 'erro desconhecido'}` });
    }
    from = r.from || from;
  }
  return NextResponse.json({ ok: true, sent: kinds.length, from });
}
