import { TopBar } from '@/components/TopBar';
import { modelsOf, pixCheaper, priceNote } from '@/data/products';
import { ShopFooter } from '@/components/ShopFooter';
import { campaign } from '@/lib/site';
import { getConfig, getCatalog, getReviews } from '@/lib/page-data';
import { brl, fmtCount, fmtRating } from '@/lib/format';
import Link from 'next/link';
import { BottomNav } from '@/components/BottomNav';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Loja' };

export default async function LojaPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const PRODUCT = await getCatalog();
  const MODELS = modelsOf(PRODUCT);
  const camp = campaign(await getConfig());
  const q = String((await searchParams).q ?? '').trim().slice(0, 80);
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const reviews = await getReviews();
  const store = (await getConfig()).store;
  const showRating = reviews.total > 0;
  const all = q ? MODELS.filter((m) => norm(m.title).includes(norm(q))) : MODELS;
  return (
    <>
      <TopBar />
      <main className="bg-[#f5f5f5] min-h-screen pb-24">
        {/* Cabeçalho da loja */}
        <section className="bg-gradient-to-br from-brand to-[#d73f1f] text-white p-4">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-white text-brand flex items-center justify-center text-[24px] font-extrabold shrink-0">{store.name.slice(0, 1)}</div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-[16px] flex items-center gap-1.5 truncate">{store.name} <span className="bg-white text-brand text-[9px] font-bold px-1 py-0.5 rounded">Oficial</span></div>
              <div className="text-[12px] text-white/80">{camp ? `${camp} · ` : ''}entrega em todo o Brasil</div>
            </div>
          </div>
          <div className="grid grid-cols-3 text-center mt-4 text-[13px]">
            <div><div className="font-bold">{showRating ? fmtRating(reviews.rating) : '—'}</div><div className="text-[11px] text-white/70">{showRating ? `${fmtCount(reviews.total)} avaliações` : 'Avaliações'}</div></div>
            <div className="border-x border-white/20"><div className="font-bold">{MODELS.length}</div><div className="text-[11px] text-white/70">Modelos</div></div>
            <div><div className="font-bold">{brl(PRODUCT.pricePix)}</div><div className="text-[11px] text-white/70">{pixCheaper(PRODUCT) ? 'no Pix' : 'à vista'}</div></div>
          </div>
        </section>

        <div className="px-3 py-3 text-[14px] font-bold text-ink flex items-center">
          {q ? <>Resultados para “{q}” <span className="font-normal text-ink-faint ml-1">({all.length})</span></> : 'Todos os modelos'}
          {q && <Link href="/loja" className="ml-auto text-[12px] font-normal text-brand">Limpar busca</Link>}
        </div>
        {q && all.length === 0 && (
          <div className="mx-3 bg-white rounded-lg p-6 text-center text-[13px] text-ink-soft">
            Nenhum produto encontrado.
            <Link href="/loja" className="block mt-3 text-brand font-bold">Ver todos os produtos</Link>
          </div>
        )}
        <section className="px-3 grid grid-cols-2 gap-2">
          {all.map((m) => (
            <Link href={m.href} key={m.sku} className="bg-white rounded-lg overflow-hidden">
              <div className="aspect-[4/5] bg-[#f5f5f5] overflow-hidden"><img src={m.image} alt={m.name} loading="lazy" className="w-full h-full object-cover" /></div>
              <div className="p-2">
                <div className="text-[12px] text-ink leading-tight line-clamp-2 min-h-[30px]">{m.title}</div>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-brand font-extrabold text-[15px]">{m.soldOut ? 'Esgotado' : brl(m.price)}</span>
                  <span className="text-[10px] text-ink-faint line-through">{brl(m.priceFrom)}</span>
                </div>
                {!m.soldOut && <div className="text-[10px] text-ink-faint mt-0.5">{priceNote(PRODUCT)}</div>}
              </div>
            </Link>
          ))}
        </section>
        <ShopFooter />
      </main>
      <BottomNav />
    </>
  );
}
