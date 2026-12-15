import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getConfig } from '@/lib/page-data';
import { requestHost } from '@/lib/carrier-host';

export const dynamic = 'force-dynamic';
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { store: { name }, carrier } = await getConfig();
  if (carrier.domain && requestHost(await headers()) === carrier.domain) {
    return { name: carrier.name, short_name: carrier.name.slice(0, 12), lang: 'pt-BR', start_url: '/', display: 'browser', background_color: '#ffffff', theme_color: '#071a35', icons: [{ src: '/images/marca/rn.svg', sizes: 'any', type: 'image/svg+xml' }] };
  }
  return { name, short_name: name.slice(0, 12), lang: 'pt-BR', start_url: '/', display: 'browser', background_color: '#ffffff', theme_color: '#EE4D2D', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] };
}
