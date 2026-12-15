import type { MetadataRoute } from 'next';
import { DB } from '@/lib/db';

export const dynamic = 'force-dynamic';
export default function manifest(): MetadataRoute.Manifest {
  const { name } = DB.config.get().store;
  return { name, short_name: name.slice(0, 12), lang: 'pt-BR', start_url: '/', display: 'browser', background_color: '#ffffff', theme_color: '#EE4D2D', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] };
}
