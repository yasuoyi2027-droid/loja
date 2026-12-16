import { ShopLink as Link } from '@/components/ShopLink';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { activeExtras, activeVariants, cardsOf, pixCheaper, priceNote, productView } from '@/data/products';
import { freightFor } from '@/lib/pricing';
import { ShopFooter } from '@/components/ShopFooter';
import { getConfig, getCatalog, getReviews } from '@/lib/page-data';
import { brl, fmtCount, fmtRating } from '@/lib/format';
import { TopBar } from '@/components/TopBar';
import { BottomBar } from '@/components/BottomBar';
import { VariantSheet } from '@/components/VariantSheet';
import { FlashStrip } from '@/components/FlashStrip';
import { campaign } from '@/lib/site';
import { activeOptions, deliveryText, untilOf } from '@/lib/delivery';
import { ProductScope } from '@/components/ShopContext';
import { Price } from '@/components/Price';
import { ProductCard } from '@/components/ProductCard';
import { ReviewItem } from '@/components/ReviewItem';
import { Gallery } from '@/components/Gallery';
import { CouponRow, Favorite } from '@/components/ProductActions';
import { I } from '@/components/icons';
import { Especificacao, Descricao } from '@/components/ProductDetails';
import { ViewContentTrack } from './ViewContentTrack';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string }> };

/** O espelho ou um dos outros produtos, pelo endereço da página. */
async function findPage(slug: string) {
  const c = await getCatalog();
  if (slug === c.slug) return { c, p: c, mirror: true };
  const extra = activeExtras(c).find((x) => x.slug === slug);
  return extra ? { c, p: productView(c, extra), mirror: false } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await findPage((await params).slug);
  if (!found) return {};
  const { p, mirror } = found;
  const title = p.title.length > 70 ? p.title.slice(0, 67).trimEnd() + '…' : p.title;
  const description = `${brl(p.pricePix)} ${pixCheaper(p) ? `${priceNote(p)}${(await getConfig()).gateway.cardOn ? ` ou ${brl(p.priceOthers)} no cartão` : ''}` : 'à vista'}. Entrega em todo o Brasil com rastreio.`;
  return {
    title, description,
    openGraph: { type: 'website', locale: 'pt_BR', title, description, url: `/produto/${p.slug}`, images: mirror ? [{ url: '/og.jpg', width: 1200, height: 630 }] : [{ url: p.images[0] }] },
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const found = await findPage((await params).slug);
  if (!found) notFound();
  const { c, p, mirror } = found;
  const { v: wanted } = await searchParams;
  const variants = activeVariants(p);
  const f = freightFor(p, 1);
  // o frete muda por estado ou quantidade? então o valor exibido é o menor
  const varies = p.freight.extraPerUnit > 0 || Object.values(p.freight.regions).some((x) => x > 0);
  const minExtra = Math.min(...Object.values(p.freight.regions));
  const cfg = await getConfig();
  const ship = activeOptions(cfg.delivery.options)[0];
  const fFull = f.full + minExtra + ship.price;
  const fFinal = Math.max(0, fFull - Math.min(fFull, p.freight.free ? f.full + minExtra : f.coupon));
  const all = await getReviews();
  const reviews = mirror ? all : { ...all, total: 0, sold: '', items: [] }; // nota, vendidos e avaliações são do espelho
  // os outros produtos primeiro, depois os modelos do espelho
  const more = cardsOf(c).filter((m) => m.sku !== (variants.find((v) => v.sku === wanted) ?? variants[0])?.sku).sort((a, b) => Number(a.mirror) - Number(b.mirror));
  const chosen = variants.find((v) => v.sku === wanted);
  const off = Math.round((1 - p.pricePix / p.priceFrom) * 100);
  const reviewsHref = `/produto/${p.slug}/avaliacoes`;
  const topReviews = [...reviews.items].sort((a, b) => Number(b.photos.length > 0) - Number(a.photos.length > 0)).slice(0, 5); // com foto primeiro
  const showRating = reviews.total > 0;
  const from = reviews.sourceName && ` na ${reviews.sourceName}`; // de onde vêm os números
  const cardOn = cfg.gateway.cardOn;
  const camp = off > 0 ? campaign(cfg) : ''; // sem desconto não há oferta para anunciar
  // quem pede hoje recebe um dia antes de quem pede amanhã; com data fixa no painel isso não vale e a faixa fica sem cronômetro
  const now = new Date().getTime(), until = untilOf(ship, now);
  const arrives = until !== untilOf(ship, now + 86_400_000) ? `${until.slice(8, 10)}/${until.slice(5, 7)}` : undefined;

  const chevron = <I.Chevron className="w-3.5 h-3.5 text-[#bdbdbd] shrink-0" />;
  const gap = <div className="h-3 bg-[#f5f5f5]" />;

  return (
    <ProductScope catalog={mirror ? null : { slug: p.slug, title: p.title, description: p.description, specs: p.specs, images: p.images, priceFrom: p.priceFrom, pricePix: p.pricePix, priceOthers: p.priceOthers, coupons: p.coupons, variants: variants.map((v) => ({ ...v, stock: Math.min(10, v.stock) })) }}>
      <TopBar overlay />
      <main className="safe-bottom bg-white">
        <ViewContentTrack />

        <Gallery key={chosen?.sku ?? ''} images={p.images} alt={p.title} preset={chosen?.sku} />

        {/* Promoção e preço */}
        <div className="pt-3">
          {camp && <FlashStrip name={camp} ends={cfg.store.campaignEnds} arrives={arrives} />}
          <div className={`px-3 py-3 ${camp ? 'bg-[linear-gradient(90deg,#fafafa,#f9e9e5)]' : ''}`}>
            <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1.5">
              <Price value={p.pricePix} size={30} note={cardOn ? priceNote(p) : 'no Pix'} className="text-[#d0202a]" />
              <div className="flex items-center gap-2 text-[13px] text-ink whitespace-nowrap">
                {reviews.sold && <span>{reviews.sold} vendidos{from}</span>}
                <Favorite />
              </div>
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[13px] text-ink-soft flex-wrap">
              {off > 0 && <><s className="text-ink-faint">{brl(p.priceFrom)}</s><span className="bg-[#feeeea] text-[#d0202a] text-[12px] leading-none px-1 py-[3px] rounded-[2px]">-{off}%</span></>}
              {cardOn && <span>{pixCheaper(p) ? `Ou ${brl(p.priceOthers)} com outros métodos de pagamento` : 'no Pix ou no cartão'}</span>}
            </div>
          </div>
        </div>
        <section className="px-3 pb-5">
          <h1 className="mt-3.5 text-[15px] leading-[20px] text-ink"><span className="inline-block bg-[#d0202a] text-white text-[11px] leading-none font-medium px-1.5 py-[4px] rounded-[3px] mr-1.5 align-[1px]">Oficial</span>{p.title}</h1>
        </section>

        {/* Frete e prazo */}
        <div className="border-t border-line px-3 py-3.5 flex items-center gap-2.5 text-[15px] text-ink">
          <I.Truck className="w-[19px] h-[19px] text-shop shrink-0" />
          <span className="flex-1 min-w-0 leading-5">
            {fFinal > 0
              ? <>Frete {varies && 'a partir de '}{f.coupon > 0 && <s className="text-[#bdbdbd]">{brl(fFull)}</s>} {brl(fFinal)}{f.coupon > 0 && ' com cupom'}</>
              : <><span className="text-shop font-medium">Frete grátis</span>{fFull > 0 && <> <s className="text-[#bdbdbd]">{brl(fFull)}</s> R$0,00 com cupom</>}</>}
            <span className="block text-[12px] leading-4 text-[#757575] mt-0.5">{deliveryText(ship)}</span>
          </span>
        </div>

        <CouponRow />

        <Link href="/trocas" className="border-t border-line px-3 h-12 flex items-center gap-2.5 text-[14px] text-ink">
          <I.Shield className="w-[19px] h-[19px] text-shop shrink-0" />
          <span className="flex-1">7 dias para devolução · garantia de 90 dias</span>
          {chevron}
        </Link>

        {/* Avaliações */}
        {reviews.items.length > 0 && (
          <>
            {gap}
            <section>
              <Link href={reviewsHref} className="px-3 h-[46px] flex items-center text-ink">
                {showRating && <><span className="text-[19px] font-medium">{fmtRating(reviews.rating)}</span><I.Star className="w-4 h-4 text-star ml-1 mr-1.5" /></>}
                <span className="text-[14px] font-medium">Avaliações {from || 'do produto'}</span>
                {showRating && <span className="text-[14px] ml-1.5">({fmtCount(reviews.total)})</span>}
                <span className="ml-auto mr-1 text-[13px] text-[#757575]">Ver mais</span>
                {chevron}
              </Link>
              <div className="border-t border-line divide-y divide-line">
                {topReviews.map((r) => <ReviewItem key={r.id} r={r} />)}
              </div>
            </section>
          </>
        )}

        {/* Loja */}
        {gap}
        <section className="px-3 py-3.5 flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-brand text-white flex items-center justify-center text-[20px] font-bold shrink-0">{cfg.store.name.slice(0, 1)}</div>
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-medium text-ink truncate">{cfg.store.name}</div>
            <div className="text-[12px] text-[#757575] mt-0.5">Loja oficial · {cardsOf(c).length} produtos</div>
          </div>
          <Link href="/loja" className="border border-brand text-brand text-[13px] px-4 py-1.5 rounded-[2px] shrink-0">Ver loja</Link>
        </section>

        {gap}
        <Especificacao />
        <Descricao />

        {/* Outros modelos */}
        <section className="bg-[#f5f5f5] pb-2">
          <h2 className="h-12 flex items-center justify-center gap-3 text-[14px] font-medium text-ink"><span className="w-12 h-px bg-[#9e9e9e]" />Você Também Pode Gostar<span className="w-12 h-px bg-[#9e9e9e]" /></h2>
          <div className="px-1.5 grid grid-cols-2 gap-1.5">
            {more.map((m) => <ProductCard key={m.sku} m={m} note={m.note} rating={m.mirror && all.total > 0 ? all.rating : undefined} source={all.sourceName} />)}
          </div>
          <ShopFooter />
        </section>
      </main>
      <BottomBar />
      <VariantSheet />
    </ProductScope>
  );
}
