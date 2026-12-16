import Link from 'next/link';
import { fmtRating } from '@/lib/format';
import { I } from './icons';
import { Price } from './Price';

export type CardModel = { sku: string; name: string; title: string; image: string; price: number; priceFrom: number; soldOut: boolean; href: string };

/** Cartão de produto usado em "Você também pode gostar" e na página da loja. */
export function ProductCard({ m, note, rating, source }: { m: CardModel; note: string; rating?: number; source?: string }) {
  const off = Math.round((1 - m.price / m.priceFrom) * 100);
  return (
    <Link href={m.href} scroll className="bg-white rounded-[4px] overflow-hidden flex flex-col">
      <div className="relative aspect-square bg-[#f5f5f5]">
        <img src={m.image} alt={m.name} loading="lazy" className="w-full h-full object-cover" />
        {off > 0 && <span className="absolute top-0 right-0 bg-[#feeeea] text-brand text-[12px] leading-none px-1.5 py-1">-{off}%</span>}
      </div>
      <div className="px-2 pt-2 pb-2.5 flex-1 flex flex-col">
        <div className="text-[13px] text-ink leading-[17px] line-clamp-2">
          <span className="bg-brand text-white text-[10px] leading-none font-medium px-1 py-[2px] rounded-[2px] mr-1 align-[1px]">Oficial</span>{m.title}
        </div>
        {!!rating && (
          <span className="self-start mt-1.5 inline-flex items-center gap-1 border border-star bg-[#fffaeb] text-ink text-[11px] leading-none rounded-[2px] px-1 py-[3px]">
            <I.Star className="w-2.5 h-2.5 text-star" />{fmtRating(rating)}{source && <span className="text-[#757575]">na {source}</span>}
          </span>
        )}
        <div className="mt-2">{m.soldOut ? <span className="text-[13px] text-ink-faint">Esgotado</span> : <Price value={m.price} size={17} note={note} />}</div>
      </div>
    </Link>
  );
}
