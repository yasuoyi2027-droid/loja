import { fmtDate } from '@/lib/format';
import type { Review } from '@/lib/db';
import { I } from './icons';

/** Uma avaliação na página do produto. */
export function ReviewItem({ r }: { r: Review }) {
  return (
    <div className="px-3 py-3.5">
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 rounded-full bg-brand-light text-brand text-[11px] font-medium flex items-center justify-center uppercase">{r.user.slice(0, 1)}</div>
        <span className="text-[13px] text-ink">{r.user}</span>
        <span className="ml-auto text-[12px] text-ink-faint">{fmtDate(r.date)}</span>
      </div>
      <div className="flex gap-[3px] mt-2" role="img" aria-label={`Nota ${r.rating} de 5`}>
        {[1, 2, 3, 4, 5].map((n) => <I.Star key={n} className={`w-3 h-3 ${n <= r.rating ? 'text-star' : 'text-gray-300'}`} />)}
      </div>
      {r.source && <div className="text-[12px] text-[#757575] mt-2">Avaliação feita no anúncio {r.source}</div>}
      {r.variation && <div className="text-[13px] text-[#757575] mt-2">Variação: {r.variation}</div>}
      <p className="text-[14px] text-ink mt-1.5 leading-5">{r.text}</p>
      {r.photos.length > 0 && (
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {r.photos.slice(0, 3).map((src, j) => (
            <div key={j} className="aspect-square bg-[#f5f5f5] rounded-[4px] overflow-hidden relative">
              <img src={src} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
              {j === 2 && r.photos.length > 3 && <span className="absolute right-1.5 bottom-1.5 bg-black/55 text-white text-[11px] px-1.5 py-0.5 rounded-[2px]">+{r.photos.length - 3}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
