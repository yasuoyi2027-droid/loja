import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';

// Testa a API da transportadora salva em /admin/transportadora consultando um código.
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const { code } = await req.json().catch(() => ({}));
  const cfg = (await DB.config.get()).carrier;
  if (!cfg.baseUrl) return NextResponse.json({ ok: false, error: 'Salve a URL base da API antes de testar.' });
  let url: URL;
  try {
    url = new URL(`${cfg.baseUrl.replace(/\/$/, '')}/track/${encodeURIComponent(String(code || 'TESTE'))}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error();
  } catch {
    return NextResponse.json({ ok: false, error: 'A URL base não é válida (use https://...).' });
  }
  const started = Date.now();
  try {
    const r = await fetch(url, { headers: cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const ms = Date.now() - started;
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    const formatOk = !!json && Array.isArray(json.events);
    return NextResponse.json({
      ok: r.ok && formatOk,
      http: r.status,
      ms,
      events: formatOk ? json.events.length : null,
      error: !r.ok ? `A API respondeu HTTP ${r.status}.` : !formatOk ? 'A API respondeu, mas não no formato esperado ({ status, events: [...] }).' : undefined,
    });
  } catch (e: any) {
    const timeout = e?.name === 'TimeoutError';
    return NextResponse.json({ ok: false, error: timeout ? 'A API não respondeu em 8 segundos.' : 'Não foi possível conectar na URL informada.' });
  }
}
