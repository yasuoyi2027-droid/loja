import type { MetadataRoute } from 'next';
import { DB } from '@/lib/db';
import { publicOrigin } from '@/lib/origin';

export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await publicOrigin();
  const { slug } = DB.catalog.get();
  return ['', `/produto/${slug}`, '/loja', '/suporte', '/trocas', '/termos', '/privacidade', '/transportadora'].map((p) => ({ url: base + (p || '/'), priority: p === '' || p.startsWith('/produto') ? 1 : 0.5 }));
}
