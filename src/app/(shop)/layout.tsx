import type { Metadata } from 'next';
import { after } from 'next/server';
import { PromoBar } from '@/components/PromoBar';
import { PixelBoot } from '@/components/PixelBoot';
import { ShopProvider } from '@/components/ShopContext';
import { getConfig, getCatalog } from '@/lib/page-data';
import { campaign } from '@/lib/site';
import { carrierUrl } from '@/lib/carrier-url';
import { publicOrigin } from '@/lib/origin';
import { runJobsIfDue } from '@/lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { store } = await getConfig();
  const description = 'Espelho de corpo inteiro 170x70 com moldura de alumínio. Pague no Pix com cupom e acompanhe a entrega pelo código de rastreio.';
  return {
    metadataBase: new URL(await publicOrigin()),
    title: { default: `${store.name} | Espelho de corpo inteiro 170x70`, template: `%s | ${store.name}` },
    description,
    openGraph: { type: 'website', locale: 'pt_BR', siteName: store.name, title: store.name, description, images: [{ url: '/og.jpg', width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  after(runJobsIfDue);
  const cfg = await getConfig();
  const catalog = await getCatalog();
  const shown = { ...catalog, variants: catalog.variants.filter((v) => v.active).map((v) => ({ ...v, stock: Math.min(10, v.stock) })) };
  return (
    <ShopProvider value={{ catalog: shown, campaign: campaign(cfg), storeName: cfg.store.name, carrierName: cfg.carrier.name, maxDays: cfg.carrier.totalDays, carrierUrl: carrierUrl(cfg) }}>
      {cfg.store.promoText && <PromoBar text={cfg.store.promoText} />}
      <div className="mobile-shell">{children}</div>
      <PixelBoot />
    </ShopProvider>
  );
}
