import '@fontsource-variable/inter';
import type { Metadata, Viewport } from 'next';
import { getConfig } from '@/lib/page-data';
import { carrierMark } from '@/lib/carrier-mark';
import { CarrierFooter, CarrierHeader } from '@/components/carrier/chrome';
import { Sac } from '@/components/carrier/sac';
import { promiseDays } from '@/lib/delivery';
import { carrierFaq } from '@/lib/carrier-faq';

export const dynamic = 'force-dynamic';
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#071a35' };

export async function generateMetadata(): Promise<Metadata> {
  const { name } = (await getConfig()).carrier;
  const mark = carrierMark(name);
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1257e0"/><text x="33" y="42" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="${mark.length > 2 ? 22 : 28}" font-weight="900" font-style="italic" fill="#fff">${mark}</text></svg>`;
  return {
    title: { default: `${name} — Rastreamento de encomendas`, template: `%s — ${name}` },
    description: `Rastreie sua encomenda na ${name}: cada movimentação com data, hora e local.`,
    icons: mark === 'RN' ? { icon: '/images/marca/rn.svg', apple: '/images/marca/rn.png' } : { icon: `data:image/svg+xml,${encodeURIComponent(icon)}` },
  };
}

// Site da transportadora: cabeçalho, rodapé e identidade próprios, fora do layout da loja.
export default async function CarrierLayout({ children }: { children: React.ReactNode }) {
  const cfg = await getConfig();
  return (
    <div className="carrier-root">
      <CarrierHeader name={cfg.carrier.name} />
      <div className="flex-1">{children}</div>
      <CarrierFooter name={cfg.carrier.name} cnpj={cfg.carrier.cnpj} address={cfg.carrier.address} />
      <Sac name={cfg.carrier.name} faq={carrierFaq(promiseDays(cfg.delivery.options))} />
    </div>
  );
}
