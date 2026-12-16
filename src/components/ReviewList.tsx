'use client';
import { useState } from 'react';
import { fmtDate } from '@/lib/format';

type Review = { id: string; user: string; rating: number; variation?: string; date: string; text: string; photos: string[]; source?: string };
type Filter = 'all' | 'photo' | 1 | 2 | 3 | 4 | 5;

function Stars({ n }: { n: number }) {
  return (
    <span className="text-[#f5c518] tracking-tighter text-[13px]">
      {'★'.repeat(n)}<span className="text-gray-300">{'★'.repeat(5 - n)}</span>
    </span>
  );
}

export function ReviewList({ items }: { items: Review[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [zoom, setZoom] = useState<string | null>(null);

  const count = (f: Filter) =>
    f === 'all' ? items.length : f === 'photo' ? items.filter((r) => r.photos.length > 0).length : items.filter((r) => r.rating === f).length;
  const filters: { k: Filter; label: string }[] = [
    { k: 'all', label: 'Todas' },
    { k: 'photo', label: 'Com foto' },
    ...([5, 4, 3, 2, 1] as const).map((n) => ({ k: n as Filter, label: `${n} ★` })),
  ];
  const shown = items.filter((r) => (filter === 'all' ? true : filter === 'photo' ? r.photos.length > 0 : r.rating === filter));

  return (
    <>
      <section className="bg-white mt-2 p-3">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {filters.map((f) => (
            <button
              key={String(f.k)}
              onClick={() => setFilter(f.k)}
              aria-pressed={filter === f.k}
              className={`shrink-0 px-3 py-1.5 rounded text-[12px] border ${filter === f.k ? 'border-brand text-brand bg-brand-light' : 'border-gray-200 text-ink-soft bg-white'}`}
            >
              {f.label} ({count(f.k)})
            </button>
          ))}
        </div>
      </section>

      <section className="bg-white mt-2">
        {shown.length === 0 && <div className="p-6 text-center text-ink-faint text-sm">Nenhuma avaliação com esse filtro.</div>}
        {shown.map((r) => (
          <div key={r.id} className="px-3 py-4 border-b">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-brand-light text-brand text-[13px] font-bold flex items-center justify-center uppercase">{r.user.slice(0, 1)}</div>
              <span className="text-[13px] text-ink">{r.user}</span>
              <span className="ml-auto text-[11px] text-ink-faint">{fmtDate(r.date)}</span>
            </div>
            <div className="mt-1"><Stars n={r.rating} /></div>
            {r.source && <div className="text-[11px] text-ink-faint">Avaliação feita no anúncio {r.source}</div>}
            {r.variation && <div className="text-[11px] text-ink-faint">Modelo: {r.variation}</div>}
            <p className="text-[14px] text-ink mt-2 leading-snug">{r.text}</p>
            {r.photos.length > 0 && (
              <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar">
                {r.photos.map((src, j) => (
                  <button key={j} onClick={() => setZoom(src)} aria-label="Ampliar foto" className="w-20 h-24 shrink-0 rounded-lg overflow-hidden bg-gray-100">
                    <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>

      {zoom && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-3" onClick={() => setZoom(null)} role="dialog" aria-label="Foto da avaliação">
          <img src={zoom} alt="" className="max-w-full max-h-full rounded-lg" />
          <button aria-label="Fechar" className="absolute top-4 right-4 text-white text-3xl leading-none">×</button>
        </div>
      )}
    </>
  );
}
