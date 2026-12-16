'use client';
import { useEffect, useRef, useState } from 'react';
import { useUi } from '@/lib/store';
import { useCatalog } from './ShopContext';

/** Fotos do produto seguidas pela foto de cada modelo. `preset` é o modelo que veio no link (?v=SKU). */
export function Gallery({ images, alt, preset }: { images: string[]; alt: string; preset?: string }) {
  const { variants } = useCatalog();
  const setSku = useUi((s) => s.setSku);
  const sku = useUi((s) => s.sku);
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(!!preset);
  const all = [...new Set([...images, ...variants.map((v) => v.image)])];

  function go(i: number, smooth = true) {
    const el = track.current;
    if (el && i >= 0) el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  }
  function onScroll() {
    const el = track.current;
    if (el?.clientWidth) setIdx(Math.max(0, Math.min(all.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  }
  useEffect(() => {
    const v = variants.find((x) => x.sku === preset);
    if (!v) return;
    setSku(v.sku);
    setPicked(true);
    go(all.indexOf(v.image), false);
  }, [preset]); // eslint-disable-line

  return (
    <>
      <div className="relative bg-[#f5f5f5]">
        <div ref={track} onScroll={onScroll} className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory">
          {all.map((src, i) => (
            <div key={src} className="w-full shrink-0 snap-center aspect-square">
              <img src={src} alt={i === 0 ? alt : ''} loading={i === 0 ? 'eager' : 'lazy'} className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
        {all.length > 1 && <div className="absolute bottom-3 right-3 bg-black/40 text-white text-[12px] leading-none px-2.5 py-1.5 rounded-full">{idx + 1}/{all.length}</div>}
      </div>
      {variants.length > 1 && (
      <div className="px-3 pt-2.5">
        <div className="text-[12px] text-[#757575]">{variants.length} Variações Disponíveis</div>
        <div className="mt-2 -mx-3 px-3 flex gap-2 overflow-x-auto no-scrollbar">
          {variants.map((v) => {
            const on = picked && sku === v.sku;
            return (
              <button key={v.sku} type="button" aria-label={v.stock <= 0 ? `${v.name} (esgotado)` : v.name} aria-pressed={on}
                onClick={() => { setSku(v.sku); setPicked(true); go(all.indexOf(v.image)); }}
                className={`shrink-0 w-[52px] h-[52px] rounded-[3px] overflow-hidden border ${on ? 'border-brand' : 'border-[#d5d5d5]'} ${v.stock <= 0 ? 'opacity-40' : ''}`}>
                <img src={v.image} alt="" className="w-full h-full object-cover" />
              </button>
            );
          })}
        </div>
      </div>
      )}
    </>
  );
}
