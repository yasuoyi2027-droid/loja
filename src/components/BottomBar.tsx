'use client';
import Link from 'next/link';
import { useUi } from '@/lib/store';
import { useCatalog } from './ShopContext';
import { I } from './icons';

export function BottomBar({ pricePix }: { pricePix: number }) {
  const cupom = useCatalog().coupons.length > 0;
  const openSheet = useUi((s) => s.openVariantSheet);
  const priceStr = 'R$' + pricePix.toFixed(2).replace('.', ',');
  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-gray-200">
      <div className="max-w-[480px] mx-auto flex items-stretch h-[54px]">
        <Link href="/suporte" className="flex items-center justify-center w-[64px] text-brand">
          <I.Chat className="w-6 h-6" />
        </Link>
        <div className="w-px bg-gray-200 my-2" />
        <button onClick={openSheet} aria-label="Adicionar ao carrinho" className="flex items-center justify-center w-[64px] text-brand">
          <I.Cart className="w-6 h-6" />
        </button>
        <button onClick={openSheet} className="flex-1 bg-brand text-white font-bold text-[13px] leading-tight flex flex-col items-center justify-center">
          <div>{cupom ? 'Compre com cupom' : 'Comprar agora'}</div>
          <div className="text-[15px]">{priceStr}</div>
        </button>
      </div>
    </div>
  );
}
