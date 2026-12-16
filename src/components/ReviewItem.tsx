import { fmtDate } from '@/lib/format';
import type { Review } from '@/lib/db';
import { I } from './icons';
import { ReviewPhotos } from './ReviewPhotos';
import { ReviewText } from './ReviewText';

/** Uma avaliação na página do produto. */
export function ReviewItem({ r }: { r: Review }) {
  return (
    <div className="px-3 py-3.5">
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 rounded-full bg-brand-light text-brand text-[11px] font-medium flex items-center justify-center uppercase">{r.user.slice(0, 1)}</div>
        <span className="text-[13px] text-ink min-w-0 truncate">{r.user}</span>
        <span className="ml-auto text-[12px] text-ink-faint">{fmtDate(r.date)}</span>
      </div>
      <div className="flex gap-[3px] mt-2" role="img" aria-label={`Nota ${r.rating} de 5`}>
        {[1, 2, 3, 4, 5].map((n) => <I.Star key={n} className={`w-3 h-3 ${n <= r.rating ? 'text-star' : 'text-gray-300'}`} />)}
      </div>
      {r.variation && <div className="text-[13px] text-[#757575] mt-2">Variação: {r.variation}{r.source && ` · compra na ${r.source}`}</div>}
      <p className="text-[14px] text-ink mt-1.5 leading-5"><ReviewText text={r.text} /></p>
      {r.photos.length > 0 && <ReviewPhotos photos={r.photos} />}
    </div>
  );
}
