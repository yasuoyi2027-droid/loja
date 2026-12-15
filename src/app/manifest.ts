import type { MetadataRoute } from 'next';
import { getConfig } from '@/lib/page-data';

export const dynamic = 'force-dynamic';
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { name } = (await getConfig()).store;
  return { name, short_name: name.slice(0, 12), lang: 'pt-BR', start_url: '/', display: 'browser', background_color: '#ffffff', theme_color: '#EE4D2D', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] };
}
