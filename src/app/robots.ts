import type { MetadataRoute } from 'next';
import { publicOrigin } from '@/lib/origin';

export const dynamic = 'force-dynamic';
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/carrinho', '/checkout', '/endereco', '/obrigado', '/transportadora/rastreio/'] },
    sitemap: `${await publicOrigin()}/sitemap.xml`,
  };
}
