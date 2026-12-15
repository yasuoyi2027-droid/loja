// Domínio próprio da transportadora: nele só existe o site dela, na raiz. O painel e a loja não abrem por esse endereço.
import { NextResponse, type NextRequest } from 'next/server';
import { requestHost } from './lib/carrier-host';
import { carrierHref, carrierUrl } from './lib/carrier-url';
import { DB } from './lib/db';

type Seen = { at: number; domain: string; url: string };
const g = globalThis as unknown as { __carrierDomain?: Seen };

async function carrier(): Promise<Seen> {
  const c = g.__carrierDomain;
  if (c && Date.now() - c.at < 20_000) return c;
  try {
    const cfg = await DB.config.get();
    return (g.__carrierDomain = { at: Date.now(), domain: cfg.carrier.domain || '', url: carrierUrl(cfg) });
  } catch { return c ?? { at: 0, domain: '', url: '' }; }
}

export async function proxy(req: NextRequest) {
  const { domain, url } = await carrier();
  if (!domain) return NextResponse.next();
  const { pathname, search } = req.nextUrl;

  if (requestHost(req.headers) !== domain) {
    // links antigos para /transportadora na loja passam para o domínio próprio
    if (url && /^\/transportadora(\/|$)/.test(pathname) && req.method === 'GET' && !req.headers.has('rsc')) return NextResponse.redirect(carrierHref(url, pathname) + search, 307);
    return NextResponse.next();
  }
  if (/^\/(transportadora|api\/rastreio|api\/sac)(\/|$)/.test(pathname) || pathname === '/api/dominio') return NextResponse.next();
  if (pathname === '/' || pathname === '/privacidade' || /^\/rastreio(\/|$)/.test(pathname)) return NextResponse.rewrite(new URL(`/transportadora${pathname === '/' ? '' : pathname}${search}`, req.url));
  return new NextResponse('Página não encontrada', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

export const config = { matcher: ['/((?!_next/|images/|midia/|.*\\.[a-z0-9]+$).*)'] };
