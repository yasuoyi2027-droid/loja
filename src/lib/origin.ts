import { headers } from 'next/headers';
import { getConfig } from './page-data';
import { siteUrl } from './site';

/** Endereço público para SEO: o informado em Admin → Loja ou, na falta dele, o domínio acessado. */
export async function publicOrigin() {
  const saved = siteUrl(await getConfig());
  if (saved) return saved;
  const h = await headers();
  const host = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0].trim();
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return 'http://localhost:3000';
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(host);
  return `${local ? 'http' : 'https'}://${host}`;
}
