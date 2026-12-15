import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import QRCode from 'qrcode';
import {
  auditHere, auditList, confirmTotp, disableTotp, endOtherSessions, endSession, isAdmin, passwordProblem, renewRecovery, securityStatus, sessionList, setPassword, startTotp, verify,
} from '@/lib/auth';
import { clientIp } from '@/lib/ratelimit';
import { DB } from '@/lib/db';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400, extra = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });

export async function GET() {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  return NextResponse.json({ ok: true, ...(await securityStatus()), sessions: await sessionList(), log: await auditList() });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  const b = await req.json().catch(() => ({}));
  const ip = clientIp(await headers());
  // mudanças sensíveis pedem a senha (e o código) de novo, mesmo com a sessão aberta.
  // Responde 403 e não 401: a sessão continua válida, só a conferência falhou.
  const recheck = async () => {
    const r = await verify(String(b.password ?? ''), String(b.code ?? ''), ip);
    return r.ok ? null : bad(r.error, r.status === 401 ? 403 : r.status, { need: r.need });
  };

  switch (b.action) {
    case 'totp-start': {
      if ((await securityStatus()).totp) return bad('O autenticador já está ligado.');
      const fail = await recheck(); if (fail) return fail;
      const t = await startTotp((await DB.config.get()).store.name || 'Loja');
      return NextResponse.json({ ok: true, secret: t.secret, qr: await QRCode.toDataURL(t.url, { width: 440, margin: 1, errorCorrectionLevel: 'M' }) });
    }
    case 'totp-confirm': {
      const codes = await confirmTotp(String(b.code ?? ''));
      if (!codes) return bad('Código incorreto ou vencido. Digite o que está aparecendo agora no aplicativo.');
      await endOtherSessions();
      await auditHere('totp-on');
      return NextResponse.json({ ok: true, codes });
    }
    case 'totp-disable': {
      const fail = await recheck(); if (fail) return fail;
      await disableTotp();
      await auditHere('totp-off');
      return NextResponse.json({ ok: true });
    }
    case 'recovery-renew': {
      if (!(await securityStatus()).totp) return bad('Ligue o autenticador primeiro.');
      const fail = await recheck(); if (fail) return fail;
      const codes = await renewRecovery();
      await auditHere('recovery-new');
      return NextResponse.json({ ok: true, codes });
    }
    case 'password': {
      const next = String(b.next ?? '');
      const problem = passwordProblem(next);
      if (problem) return bad(problem);
      const fail = await recheck(); if (fail) return fail;
      await setPassword(next);
      await endOtherSessions();
      await auditHere('password');
      return NextResponse.json({ ok: true });
    }
    case 'session-end': {
      await endSession(String(b.id ?? ''));
      await auditHere('session-end', 'um aparelho');
      return NextResponse.json({ ok: true });
    }
    case 'sessions-end': {
      const n = await endOtherSessions();
      await auditHere('session-end', `${n} ${n === 1 ? 'aparelho' : 'aparelhos'}`);
      return NextResponse.json({ ok: true, ended: n });
    }
  }
  return bad('Ação desconhecida.');
}
