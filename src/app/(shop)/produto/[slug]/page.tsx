import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { activeVariants, modelsOf } from '@/data/products';
import { freightFor } from '@/lib/pricing';
import { publicOrigin } from '@/lib/origin';
import { ShopFooter } from '@/components/ShopFooter';
import { DB } from '@/lib/db';
import { brl, fmtCount, fmtRating, fmtDate } from '@/lib/format';
import { TopBar } from '@/components/TopBar';
import { BottomBar } from '@/components/BottomBar';
import { VariantSheet } from '@/components/VariantSheet';
import { Gallery } from '@/components/Gallery';
import { CouponRow, ModelRow, SkuPreset } from '@/components/ProductActions';
import { I } from '@/components/icons';
import { Especificacao, Descricao } from '@/components/ProductDetails';
import { ViewContentTrack } from './ViewContentTrack';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = DB.catalog.get();
  if ((await params).slug !== p.slug) return {};
  const title = p.title.length > 70 ? p.title.slice(0, 67).trimEnd() + '…' : p.title;
  const description = `${brl(p.pricePix)} no Pix com cupom ou ${brl(p.priceOthers)} no cartão. Entrega em todo o Brasil com rastreio.`;
  return {
    title, description,
    alternates: { canonical: `/produto/${p.slug}` },
    openGraph: { type: 'website', locale: 'pt_BR', title, description, url: `/produto/${p.slug}`, images: [{ url: '/og.jpg', width: 1200, height: 630 }] },
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const p = DB.catalog.get();
  if ((await params).slug !== p.slug) notFound();
  const { v: wanted } = await searchParams;
  const variants = activeVariants(p);
  const MODELS = modelsOf(p);
  const f = freightFor(p, 1);
  // o frete muda por estado ou quantidade? então o valor exibido é o menor
  const varies = p.freight.extraPerUnit > 0 || Object.values(p.freight.regions).some((x) => x > 0);
  const minExtra = Math.min(...Object.values(p.freight.regions));
  const fFull = f.full + minExtra;
  const fFinal = Math.max(0, fFull - Math.min(fFull, f.coupon || 0));
  const inStock = variants.some((v) => v.stock > 0);
  const base = await publicOrigin();
  const cfg = DB.config.get();
  const reviews = DB.reviews.get();
  const chosen = variants.find((v) => v.sku === wanted);
  const images = chosen ? [chosen.image, ...p.images] : p.images;
  const off = Math.round((1 - p.pricePix / p.priceFrom) * 100);
  const reviewsHref = `/produto/${p.slug}/avaliacoes`;
  const showRating = reviews.total > 0;
  const first = reviews.items[0];
  const cardOn = cfg.gateway.cardEnabled;

  return (
    <>
      <TopBar />
      <main className="safe-bottom bg-white">
        <ViewContentTrack />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org', '@type': 'Product', name: p.title, description: p.description.slice(0, 500), sku: p.slug,
              image: p.images.map((i) => (i.startsWith('http') ? i : base + i)), brand: { '@type': 'Brand', name: cfg.store.name },
              offers: { '@type': 'Offer', url: `${base}/produto/${p.slug}`, priceCurrency: 'BRL', price: cardOn ? p.priceOthers : p.pricePix, availability: `https://schema.org/${inStock ? 'InStock' : 'OutOfStock'}` },
            }).replace(/</g, '\\u003c'),
          }}
        />
        <SkuPreset sku={chosen?.sku} />

        <Gallery images={images} alt={p.title} />

        {/* Preço */}
        <section className="px-3 pt-3">
          <div className="flex items-end gap-2">
            <span className="text-brand font-extrabold text-[28px] leading-none">{brl(p.pricePix)}</span>
            <span className="text-[13px] text-ink-faint line-through pb-0.5">{brl(p.priceFrom)}</span>
            <span className="bg-[#FFE97A] text-brand text-[11px] font-bold px-1.5 py-0.5 rounded mb-0.5">-{off}%</span>
          </div>
          <div className="text-[12px] text-ink-soft mt-1">
            no Pix com cupons{cardOn && <> · ou <b className="text-ink">{brl(p.priceOthers)}</b> no cartão</>}
          </div>
        </section>

        {/* Título */}
        <div className="px-3 pt-3 pb-1 flex gap-2">
          <span className="bg-brand text-white text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 self-start mt-0.5">Oficial</span>
          <h1 className="text-[15px] text-ink leading-snug">{p.title}</h1>
        </div>
        {(showRating || reviews.sold) && (
          <Link href={reviewsHref} className="px-3 pb-3 flex items-center gap-1.5 text-[12px] text-ink-soft">
            {showRating && (
              <>
                <I.Star className="w-3.5 h-3.5 text-[#f5c518]" />
                <b className="text-ink">{fmtRating(reviews.rating)}</b>
                <span>({fmtCount(reviews.total)} avaliações)</span>
              </>
            )}
            {showRating && reviews.sold && <span className="text-gray-300">|</span>}
            {reviews.sold && <span>{reviews.sold} vendidos</span>}
          </Link>
        )}

        <CouponRow />

        {/* Frete e prazo */}
        <Link href="/transportadora" className="border-t px-3 py-3.5 flex items-center gap-2.5 text-[14px] text-ink">
          <I.Truck className="w-5 h-5 text-brand shrink-0" />
          <span className="flex-1">
            Frete {varies && 'a partir de '}{f.coupon > 0 && <><s className="text-ink-faint">{brl(fFull)}</s>{' '}</>}<b>{fFinal > 0 ? brl(fFinal) : 'grátis'}{f.coupon > 0 && ' com cupom'}</b>
            <span className="block text-[12px] text-ink-soft mt-0.5">Entrega pela {cfg.carrier.name} em até {cfg.carrier.totalDays} dias · todo o Brasil</span>
          </span>
          <I.Chevron className="w-3.5 h-3.5 text-ink-faint shrink-0" />
        </Link>

        <ModelRow />

        {/* Garantias */}
        <Link href="/trocas" className="border-t px-3 py-3.5 flex items-center gap-2.5 text-[14px] text-ink">
          <I.Shield className="w-5 h-5 text-brand shrink-0" />
          <span className="flex-1">7 dias para devolução · garantia de 90 dias</span>
          <I.Chevron className="w-3.5 h-3.5 text-ink-faint shrink-0" />
        </Link>

        {/* Avaliações */}
        {first && (
          <section className="px-3 pt-4 pb-4 border-t-8 border-[#f5f5f5]">
            <Link href={reviewsHref} className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[14px]">
                {showRating && (
                  <>
                    <span className="text-[20px] font-bold text-ink">{fmtRating(reviews.rating)}</span>
                    <I.Star className="w-4 h-4 text-[#f5c518]" />
                  </>
                )}
                <span className="text-ink">Avaliações do produto{showRating ? ` (${fmtCount(reviews.total)})` : ''}</span>
              </div>
              <I.Chevron className="w-3.5 h-3.5 text-ink-faint" />
            </Link>

            <div className="mt-3 flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-brand-light text-brand text-[12px] font-bold flex items-center justify-center uppercase">{first.user.slice(0, 1)}</div>
              <span className="text-[13px] text-ink">{first.user}</span>
              <span className="ml-auto text-[11px] text-ink-faint">{fmtDate(first.date)}</span>
            </div>
            <div className="text-[#f5c518] text-[14px] mt-1 tracking-tighter">{'★'.repeat(first.rating)}<span className="text-gray-300">{'★'.repeat(5 - first.rating)}</span></div>
            {first.variation && <div className="text-[11px] text-ink-faint">Modelo: {first.variation}</div>}
            <p className="text-[14px] text-ink mt-2 leading-snug">{first.text}</p>
            {first.photos.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {first.photos.slice(0, 3).map((src, j) => (
                  <div key={j} className="aspect-[3/4] bg-[#e9e9ec] rounded-lg overflow-hidden relative">
                    <img src={src} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                    {j === 2 && first.photos.length > 3 && (
                      <span className="absolute right-1.5 bottom-1.5 bg-black/55 text-white text-[10px] px-1.5 py-0.5 rounded">+{first.photos.length - 3}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
            <Link href={reviewsHref} className="text-center text-[13px] text-ink mt-3 flex items-center justify-center gap-1">
              Ver todas as avaliações <I.Chevron className="w-3 h-3" />
            </Link>
          </section>
        )}

        {/* Loja */}
        <section className="px-3 py-4 border-t-8 border-[#f5f5f5] flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-brand text-white flex items-center justify-center text-[20px] font-extrabold shrink-0">{cfg.store.name.slice(0, 1)}</div>
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold text-ink truncate">{cfg.store.name}</div>
            <div className="text-[12px] text-ink-soft">Loja oficial · {variants.length} modelos</div>
          </div>
          <Link href="/loja" className="border border-brand text-brand text-[13px] px-4 py-1 rounded shrink-0">Ver loja</Link>
        </section>

        {/* Todos os modelos */}
        <section className="py-4 border-t">
          <div className="px-3 text-[15px] font-bold text-ink mb-3">Todos os modelos</div>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar px-3">
            {MODELS.map((m) => (
              <Link href={m.href} key={m.sku} scroll className="shrink-0 w-[132px] border rounded-lg overflow-hidden bg-white">
                <div className="aspect-[4/5] bg-[#f5f5f5] overflow-hidden">
                  <img src={m.image} alt={m.name} loading="lazy" className="w-full h-full object-cover" />
                </div>
                <div className="p-2">
                  <div className="text-[12px] font-semibold text-ink leading-tight">{m.name}</div>
                  <div className="text-brand font-bold text-[14px] mt-1">{m.soldOut ? 'Esgotado' : brl(m.price)}</div>
                  {!m.soldOut && <div className="text-[10px] text-ink-faint">no Pix com cupons</div>}
                </div>
              </Link>
            ))}
          </div>
        </section>

        <Especificacao />
        <Descricao />

        <div className="border-t"><ShopFooter /></div>
      </main>
      <BottomBar pricePix={p.pricePix} />
      <VariantSheet />
    </>
  );
}
