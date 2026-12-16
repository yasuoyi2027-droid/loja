'use client';
import { useState } from 'react';

/** Fotos da avaliação na página do produto. Tocar na foto abre ela inteira. */
export function ReviewPhotos({ photos }: { photos: string[] }) {
  const [zoom, setZoom] = useState<string | null>(null);
  return (
    <>
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {photos.slice(0, 3).map((src, j) => (
          <button key={j} onClick={() => setZoom(src)} aria-label="Ampliar foto" className="aspect-square bg-[#f5f5f5] rounded-[4px] overflow-hidden relative">
            <img src={src} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
            {j === 2 && photos.length > 3 && <span className="absolute right-1.5 bottom-1.5 bg-black/55 text-white text-[11px] px-1.5 py-0.5 rounded-[2px]">+{photos.length - 3}</span>}
          </button>
        ))}
      </div>
      {zoom && <PhotoZoom src={zoom} close={() => setZoom(null)} />}
    </>
  );
}

export function PhotoZoom({ src, close }: { src: string; close: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-3" onClick={close} role="dialog" aria-label="Foto da avaliação">
      <img src={src} alt="" className="max-w-full max-h-full rounded-lg" />
      <button aria-label="Fechar" className="absolute top-4 right-4 text-white text-3xl leading-none">×</button>
    </div>
  );
}
