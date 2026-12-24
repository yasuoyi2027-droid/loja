'use client';
import { ShopLink as Link } from '@/components/ShopLink';
import { useState } from 'react';
import { extraCards, modelsOf, pixCheaper, priceNote, sumCoupons } from '@/data/products';
import { brl } from '@/lib/pricing';
import { Price } from './Price';
import { useShop } from '@/components/ShopContext';
import { fmtCount, fmtRating } from '@/lib/format';
import { TopBar } from '@/components/TopBar';
import { BottomNav } from '@/components/BottomNav';
import { PromoBanner } from '@/components/Promo';
import { CouponSheet } from '@/components/CouponSheet';
import { I } from '@/components/icons';
import { ProductCard } from '@/components/ProductCard';

type HomeReview = { user: string; text: string; variation?: string };

export function HomeClient({ rating, total, sold, source, review, footer }: { rating: number; total: number; sold: string; source: string; review: HomeReview | null; footer: React.ReactNode }) {
  const { catalog: PRODUCT, campaign, coupon, maxDays, freeShipping, cardOn } = useShop();
  const MODELS = modelsOf(PRODUCT);
  const others = extraCards(PRODUCT);
  const cupom = PRODUCT.coupons.length > 0;
  const [couponOpen, setCouponOpen] = useState(false);
  const productHref = `/produto/${PRODUCT.slug}`;
  const off = Math.round((1 - PRODUCT.pricePix / PRODUCT.priceFrom) * 100);
  const showRating = total > 0;

  const shortcuts: { label: string; Icon: (p: any) => React.JSX.Element; tint: string; href?: string; onClick?: () => void }[] = [
    cupom
      ? { label: 'Cupons', Icon: I.Ticket, tint: 'bg-[#FFF1EC] text-brand', onClick: () => setCouponOpen(true) }
      : { label: 'Trocas', Icon: I.Shield, tint: 'bg-[#FFF1EC] text-brand', href: '/trocas' },
    { label: 'Frete', Icon: I.Truck, tint: 'bg-emerald-50 text-emerald-600', href: '/transportadora' },
    { label: 'Rastrear', Icon: I.Box, tint: 'bg-sky-50 text-sky-600', href: '/transportadora#rastrear' },
    { label: 'Suporte', Icon: I.Chat, tint: 'bg-violet-50 text-violet-600', href: '/suporte' },
    { label: 'Loja oficial', Icon: I.Store, tint: 'bg-amber-50 text-amber-600', href: '/loja' },
    { label: 'Avaliações', Icon: I.Star, tint: 'bg-yellow-50 text-yellow-500', href: `${productHref}/avaliacoes` },
    { label: 'Modelos', Icon: I.Box, tint: 'bg-rose-50 text-rose-500', href: productHref },
    { label: 'Pix', Icon: I.Pix, tint: 'bg-teal-50', href: productHref },
  ];

  return (
    <>
      <TopBar showBack={false} tone="brand" />
      <main className="bg-[#f5f5f5] pb-20">
        <PromoBanner href={productHref} off={off} />
        {/* Banner principal */}
        <div className="bg-gradient-to-b from-brand to-[#f5f5f5] px-3 pt-1 pb-3">
          <Link href={productHref} className="relative block h-[176px] rounded-xl overflow-hidden bg-[#111] shadow-sm">
            <img src={PRODUCT.images[0]} alt="" className="absolute inset-y-0 right-0 h-full w-[62%] object-cover" />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,#111_39%,rgba(17,17,17,.72)_55%,rgba(17,17,17,0)_85%)]" />
            <div className="relative h-full flex flex-col justify-center pl-4 pr-[42%] text-white">
              <div className="text-[12px] leading-none"><b className="uppercase font-extrabold">{coupon ? 'Oferta da loja' : campaign || 'Oferta da loja'}</b></div>
              <div className="font-extrabold text-[19px] leading-tight mt-2">Espelho de corpo inteiro 170x70</div>
              <div className="text-[12px] text-white/75 mt-1">moldura em alumínio · suporte de chão</div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-[20px] font-extrabold">{brl(PRODUCT.pricePix)}</span>
                <span className="text-[11px] text-white/60 line-through">{brl(PRODUCT.priceFrom)}</span>
              </div>
            </div>
          </Link>
        </div>

        {/* Benefícios */}
        <section className="mx-3 bg-white rounded-xl grid grid-cols-3 divide-x divide-gray-100 text-center py-2.5">
          {[
            { Icon: I.Truck, t: freeShipping ? 'Frete grátis' : sumCoupons(PRODUCT, 'frete') > 0 ? 'Frete com desconto' : 'Entrega em todo o Brasil', c: 'text-emerald-600' },
            cupom || coupon ? { Icon: I.Ticket, t: 'Cupom já aplicado', c: 'text-brand' } : { Icon: I.Pix, t: 'Pagamento no Pix', c: '' },
            { Icon: I.Shield, t: '7 dias para devolver', c: 'text-sky-600' },
          ].map(({ Icon, t, c }) => (
            <div key={t} className="flex flex-col items-center gap-1 px-1">
              <Icon className={`w-5 h-5 ${c}`} />
              <span className="text-[11px] text-ink leading-tight">{t}</span>
            </div>
          ))}
        </section>

        {/* Atalhos */}
        <section className="mx-3 mt-2.5 bg-white rounded-xl grid grid-cols-4 gap-y-3 py-3.5">
          {shortcuts.map(({ label, Icon, tint, href, onClick }) => {
            const inner = (
              <>
                <span className={`w-11 h-11 rounded-2xl flex items-center justify-center ${tint}`}>
                  <Icon className="w-[22px] h-[22px]" />
                </span>
                <span className="text-[11px] text-ink leading-tight">{label}</span>
              </>
            );
            const cls = 'flex flex-col items-center gap-1.5 active:opacity-60';
            return href ? (
              <Link key={label} href={href} className={cls}>{inner}</Link>
            ) : (
              <button key={label} onClick={onClick} className={cls}>{inner}</button>
            );
          })}
        </section>

        {/* Oferta */}
        <section className="mx-3 mt-2.5 bg-white rounded-xl overflow-hidden">
          <div className="flex items-center gap-1.5 px-3 pt-3">
            <h2 className="font-bold text-[15px] text-ink">{campaign || 'Oferta em destaque'}</h2>
            <Link href={productHref} className="ml-auto text-[12px] text-ink-soft flex items-center gap-0.5">Ver detalhes <I.Chevron className="w-3 h-3" /></Link>
          </div>
          <Link href={productHref} className="flex gap-3 p-3">
            <div className="relative w-[132px] h-[132px] rounded-lg overflow-hidden bg-[#f5f5f5] shrink-0">
              <img src={PRODUCT.images[1] ?? PRODUCT.images[0]} alt={PRODUCT.title} className="w-full h-full object-cover" />
              <span className="absolute top-0 right-0 bg-brand text-white text-[11px] font-bold px-1.5 py-0.5 rounded-bl-lg">-{off}%</span>
            </div>
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="text-[13px] text-ink leading-snug line-clamp-2">
                <span className="bg-brand text-white text-[9px] font-bold px-1 py-0.5 rounded mr-1 align-middle">Oficial</span>
                {PRODUCT.title}
              </div>
              {(showRating || sold) && (
                <div className="flex items-center gap-1 mt-1.5 text-[11px] text-ink-soft">
                  {showRating && <><I.Star className="w-3 h-3 text-yellow-400" /> {fmtRating(rating)} ({fmtCount(total)})</>}
                  {showRating && sold && <span>·</span>}
                  {sold && <span>{sold} vendidos</span>}
                  {source && <span>na {source}</span>}
                </div>
              )}
              <div className="mt-auto">
                <div className="flex items-baseline gap-1.5">
                  <Price value={PRODUCT.pricePix} size={21} />
                  <span className="text-[11px] text-ink-faint line-through">{brl(PRODUCT.priceFrom)}</span>
                </div>
                <div className="text-[11px] text-ink-soft mt-0.5">{priceNote(PRODUCT)}{cardOn && pixCheaper(PRODUCT) && <> · ou {brl(PRODUCT.priceOthers)} no cartão</>}</div>
              </div>
            </div>
          </Link>
          <div className="px-3 pb-3">
            <Link href={productHref} className="block text-center bg-brand text-white font-bold text-[14px] py-2.5 rounded-lg">Comprar agora</Link>
          </div>
        </section>

        {/* Modelos */}
        <section className="mt-2.5 bg-white py-3">
          <div className="flex items-center px-3">
            <h2 className="font-bold text-[15px] text-ink">Escolha seu modelo</h2>
            <span className="ml-auto text-[12px] text-ink-faint">{PRODUCT.variants.length} opções</span>
          </div>
          <div className="mt-2.5 flex gap-2.5 overflow-x-auto no-scrollbar px-3">
            {PRODUCT.variants.map((v) => (
              <Link key={v.sku} href={`${productHref}?v=${v.sku}`} className="w-[104px] shrink-0">
                <div className="w-[104px] h-[104px] rounded-lg overflow-hidden bg-[#f5f5f5]">
                  <img src={v.image} alt={v.name} loading="lazy" className="w-full h-full object-cover" />
                </div>
                <div className="text-[11px] font-semibold text-ink mt-1.5 leading-tight">{v.name}</div>
                <div className="text-[12px] font-bold text-brand">{v.stock <= 0 ? 'Esgotado' : brl(PRODUCT.pricePix)}</div>
              </Link>
            ))}
          </div>
        </section>

        {/* Outros produtos */}
        {others.length > 0 && (
          <section className="mt-2.5">
            <div className="flex items-center px-3 pb-2">
              <h2 className="font-bold text-[15px] text-ink">Mais produtos</h2>
              <Link href="/loja" className="ml-auto text-[12px] text-ink-soft flex items-center gap-0.5">Ver todos <I.Chevron className="w-3 h-3" /></Link>
            </div>
            <div className="px-1.5 grid grid-cols-2 gap-1.5">{others.map((m) => <ProductCard key={m.sku} m={m} note={m.note} />)}</div>
          </section>
        )}

        {/* Avaliações */}
        {review && (
          <Link href={`${productHref}/avaliacoes`} className="block mx-3 mt-2.5 bg-white rounded-xl p-3">
            <div className="flex items-center">
              <h2 className="font-bold text-[15px] text-ink">Avaliações do produto</h2>
              <span className="ml-auto text-[12px] text-ink-soft flex items-center gap-0.5">Ver todas <I.Chevron className="w-3 h-3" /></span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              {showRating && (
                <div className="text-center shrink-0 pr-3 border-r">
                  <div className="text-brand font-extrabold text-[28px] leading-none">{fmtRating(rating)}</div>
                  <div className="flex text-yellow-400 mt-1">
                    {[0, 1, 2, 3, 4].map((i) => <I.Star key={i} className="w-3 h-3" />)}
                  </div>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] text-ink leading-snug line-clamp-3">“{review.text}”</p>
                <div className="text-[11px] text-ink-faint mt-1">{review.user}{review.variation ? ` · ${review.variation}` : ''}{source && ` · na ${source}`}</div>
              </div>
            </div>
          </Link>
        )}

        {/* Como funciona */}
        <section className="mx-3 mt-2.5 bg-white rounded-xl p-3">
          <h2 className="font-bold text-[15px] text-ink">Como funciona</h2>
          <ol className="mt-2.5 space-y-3">
            {[
              { t: 'Escolha o modelo', d: `${MODELS.length} acabamentos, todos 170x70 cm com suporte de chão.`, href: productHref },
              cupom
                ? { t: 'Pague com os cupons', d: `${brl(PRODUCT.pricePix)} no Pix. Os cupons já entram sozinhos no pedido.`, href: productHref }
                : { t: 'Faça o pedido', d: `${brl(PRODUCT.pricePix)} ${priceNote(PRODUCT)}. O código de rastreio sai na hora.`, href: productHref },
              { t: 'Acompanhe a entrega', d: `Para todo o Brasil, em até ${maxDays} ${maxDays === 1 ? 'dia' : 'dias'}, com código de rastreio.`, href: '/transportadora' },
            ].map((s, i) => (
              <li key={s.t}>
                <Link href={s.href} className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand text-white text-[12px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-semibold text-ink">{s.t}</span>
                    <span className="block text-[12px] text-ink-soft leading-snug">{s.d}</span>
                  </span>
                  <I.Chevron className="w-3 h-3 text-ink-faint mt-1.5 shrink-0" />
                </Link>
              </li>
            ))}
          </ol>
        </section>

        {footer}
      </main>
      <BottomNav />
      <CouponSheet open={couponOpen} onClose={() => setCouponOpen(false)} />
    </>
  );
}
