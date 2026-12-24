import type { Metadata } from 'next';
import { after } from 'next/server';
import { PixelBoot } from '@/components/PixelBoot';
import { LivePing } from '@/components/LivePing';
import { ShopProvider } from '@/components/ShopContext';
import { getConfig, getCatalog } from '@/lib/page-data';
import { campaign, campaignCoupon } from '@/lib/site';
import { activeOptions, promiseDays } from '@/lib/delivery';
import { carrierUrl } from '@/lib/carrier-url';
import { publicOrigin } from '@/lib/origin';
import { runJobsIfDue } from '@/lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { store, gateway } = await getConfig();
  const description = `Espelho de corpo inteiro 170x70 com moldura de alumínio. Pague no Pix${gateway.cardOn ? ' ou no cartão' : ''} e acompanhe a entrega pelo código de rastreio.`;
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
  const delivery = activeOptions(cfg.delivery.options);
  const shown = { ...catalog, extras: catalog.extras.filter((p) => p.active).map((p) => ({ ...p, stock: Math.min(10, p.stock) })), variants: catalog.variants.filter((v) => v.active).map((v) => ({ ...v, stock: Math.min(10, v.stock) })) };
  return (
    <ShopProvider value={{ catalog: shown, campaign: campaign(cfg), coupon: campaignCoupon(cfg), storeName: cfg.store.name, carrierName: cfg.carrier.name, maxDays: promiseDays(cfg.delivery.options), delivery, freeShipping: catalog.freight.free && delivery[0].price === 0, cardOn: cfg.gateway.cardOn, carrierUrl: carrierUrl(cfg) }}>
      <div className="mobile-shell">{children}</div>
      <PixelBoot />
      <LivePing />
    </ShopProvider>
  );
}
