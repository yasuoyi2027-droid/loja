'use client';
import { useRef, useState } from 'react';

/** Galeria do produto: arraste para o lado ou toque nas miniaturas. */
export function Gallery({ images, alt }: { images: string[]; alt: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);

  function onScroll() {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== idx) setIdx(Math.max(0, Math.min(images.length - 1, i)));
  }
  function go(i: number) {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
    setIdx(i);
  }

  return (
    <div>
      <div className="relative bg-[#f5f5f5]">
        <div ref={track} onScroll={onScroll} className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory">
          {images.map((src, i) => (
            <div key={src + i} className="w-full shrink-0 snap-center aspect-square">
              <img src={src} alt={i === 0 ? alt : ''} loading={i === 0 ? 'eager' : 'lazy'} className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
        <div className="absolute bottom-3 right-3 bg-black/55 text-white text-[11px] px-2 py-0.5 rounded-full">{idx + 1}/{images.length}</div>
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar px-3 py-2 bg-white">
        {images.map((src, i) => (
          <button key={src + i} onClick={() => go(i)} aria-label={`Foto ${i + 1}`} className={`shrink-0 w-14 h-14 rounded border-2 overflow-hidden ${i === idx ? 'border-brand' : 'border-transparent'}`}>
            <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}
