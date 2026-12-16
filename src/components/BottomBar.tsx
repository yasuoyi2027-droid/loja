'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useUi } from '@/lib/store';
import { I } from './icons';

export function BottomBar() {
  const openSheet = useUi((s) => s.openVariantSheet);
  const [far, setFar] = useState(false);
  useEffect(() => {
    const on = () => setFar(window.scrollY > 900);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 max-w-[480px] mx-auto">
      {far && (
        <button type="button" aria-label="Voltar ao topo" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="absolute right-2.5 -top-[52px] w-9 h-9 rounded-full bg-white/95 border border-[#eee] shadow-sm text-brand flex items-center justify-center">
          <I.Top className="w-5 h-5" />
        </button>
      )}
      <div className="bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="flex h-[50px] text-white">
          <div className="w-1/2 bg-shop flex items-center">
            <Link href="/suporte" aria-label="Suporte" className="flex-1 h-full flex items-center justify-center"><I.Bubbles className="w-[26px] h-[26px]" /></Link>
            <span className="w-px h-7 bg-black/15" />
            <button type="button" onClick={openSheet} aria-label="Adicionar ao carrinho" className="flex-1 h-full flex items-center justify-center"><I.CartAdd className="w-[26px] h-[26px]" /></button>
          </div>
          <button type="button" onClick={openSheet} className="w-1/2 bg-[#d0202a] text-[15px]">Compre agora</button>
        </div>
      </div>
    </div>
  );
}
