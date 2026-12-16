import { ShopLink as Link } from './ShopLink';
import { fmtRating } from '@/lib/format';
import type { ReviewData } from '@/lib/db';

/** Cartão da loja na página do produto: selo, nome e números. */
export function StoreCard({ name, products, reviews }: { name: string; products: number; reviews: ReviewData }) {
  const from = reviews.sourceName && ` na ${reviews.sourceName}`; // de onde vêm a nota e a taxa de resposta
  const stats = [
    reviews.total > 0 && { value: fmtRating(reviews.rating), label: `Avaliação${from}` },
    { value: String(products), label: products === 1 ? 'Produto' : 'Produtos' },
    reviews.response > 0 && { value: `${reviews.response}%`, label: `Resposta${from}` },
  ].filter((s) => !!s);
  return (
    <section className="px-3 pt-4 pb-4">
      <div className="flex items-center gap-3">
        <div className="relative shrink-0 w-[62px] pb-1.5">
          <div className="w-[60px] h-[60px] mx-auto rounded-full bg-[#1b322e] flex items-center justify-center text-[#d3a96a] text-[30px] leading-none pb-1.5 [font-family:Georgia,serif]" aria-hidden>{name.slice(0, 1).toUpperCase()}</div>
          <span className="absolute bottom-0 inset-x-0 bg-[#d0202a] text-white text-[10px] leading-none font-medium text-center py-[3.5px] rounded-[2px] whitespace-nowrap">Loja Oficial</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[16px] leading-5 font-semibold text-ink truncate">{/^loja\b/i.test(name) ? name : `Loja ${name}`}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-faint"><span className="w-[7px] h-[7px] rounded-full bg-[#4caf6e]" />Online</div>
        </div>
        <Link href="/loja" className="border border-[#c0282f] text-[#c0282f] text-[14px] px-3.5 py-1.5 rounded-[4px] shrink-0">Ver loja</Link>
      </div>
      <div className="mt-4 flex divide-x divide-line text-center">
        {stats.map((s) => (
          <div key={s.label} className="flex-1 min-w-0 px-1">
            <div className="text-[15px] leading-5 font-medium text-ink">{s.value}</div>
            <div className="text-[12px] leading-4 text-ink-faint mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
