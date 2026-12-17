'use client';
import { pixCheaper, priceNote } from '@/data/products';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useShop } from './ShopContext';
import { useCart, useUi } from '@/lib/store';
import { Price } from './Price';
import { brl, MAX_QTY_PER_LINE } from '@/lib/pricing';
import { track } from '@/lib/pixel';
import { I } from './icons';

export function VariantSheet() {
  const { catalog: PRODUCT, freeShipping, cardOn } = useShop();
  const open = useUi((s) => s.variantSheetOpen);
  const close = useUi((s) => s.closeVariantSheet);
  const add = useCart((s) => s.addItem);
  const sku = useUi((s) => s.sku);
  const setSku = useUi((s) => s.setSku);
  const [qty, setQty] = useState(1);
  const r = useRouter();

  if (!open) return null;
  const variant = PRODUCT.variants.find((v) => v.sku === sku) ?? PRODUCT.variants[0];
  const price = PRODUCT.pricePix;
  const max = Math.min(MAX_QTY_PER_LINE, variant.stock); // no máximo 5 por item
  const soldOut = max <= 0;
  const amount = Math.max(1, Math.min(qty, max));

  async function addToCart() {
    if (soldOut) return;
    add({
      slug: PRODUCT.slug,
      title: PRODUCT.title,
      image: variant.image,
      variantSku: variant.sku,
      variantName: variant.name,
      pricePix: PRODUCT.pricePix,
      priceOthers: PRODUCT.priceOthers,
      priceFrom: PRODUCT.priceFrom,
      qty: amount,
    });
    await track('AddToCart', {
      value: Math.round(price * amount * 100) / 100,
      currency: 'BRL',
      content_ids: [variant.sku],
      content_type: 'product',
      num_items: amount,
      content_name: PRODUCT.title,
    });
    close();
    r.push('/carrinho'); // os dois botões levam ao carrinho
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={close} />
      <div className="absolute left-0 right-0 bottom-0 bg-white rounded-t-2xl max-h-[88vh] overflow-y-auto max-w-[480px] mx-auto no-scrollbar">
        {/* Header: image + price */}
        <div className="p-3 pt-4 flex items-start gap-3 border-b">
          <div className="relative w-28 h-28 rounded-lg overflow-hidden bg-[#f5f5f5] shrink-0">
            <img src={variant.image} alt={variant.name} className="w-full h-full object-cover" />
          </div>
          <div className="flex-1 min-w-0 pt-1">
            <Price value={PRODUCT.pricePix} size={PRODUCT.pricePix >= 1000 ? 20 : 24} note={priceNote(PRODUCT)} />
            {cardOn && pixCheaper(PRODUCT) && (
              <div className="text-[11px] text-ink-faint mt-1 leading-tight">ou {brl(PRODUCT.priceOthers)} em outros métodos de pagamento</div>
            )}
            <div className="text-[12px] text-ink mt-2">
              Selecionado: <span className="font-semibold">{variant.name}</span>
            </div>
            {soldOut ? <div className="text-[12px] font-semibold text-brand mt-1">Esgotado</div> : max <= 5 && <div className="text-[12px] text-brand mt-1">{max === 1 ? 'Última unidade' : `Últimas ${max} unidades`}</div>}
          </div>
          <button aria-label="Fechar" onClick={close} className="text-ink-soft shrink-0">
            <I.Close className="w-6 h-6" />
          </button>
        </div>

        {/* Variants */}
        {PRODUCT.variants.length > 1 && (
        <div className="px-3 pt-3 pb-3">
          <div className="text-[14px] text-ink mb-2.5">MODELO / COR</div>
          <div className="flex flex-wrap gap-2.5">
            {PRODUCT.variants.map((v) => {
              const active = sku === v.sku;
              return (
                <button
                  key={v.sku}
                  onClick={() => setSku(v.sku)}
                  className={`flex items-center gap-2 border rounded-[4px] p-1 pr-2.5 text-left text-[13px] ${active ? 'border-brand text-brand bg-white' : 'border-transparent bg-[#f5f5f5] text-ink'} ${v.stock <= 0 ? 'opacity-50' : ''}`}
                >
                  <div className="w-10 h-10 shrink-0 rounded-[3px] bg-[#f5f5f5] overflow-hidden">
                    <img src={v.image} alt="" className="w-full h-full object-cover" />
                  </div>
                  <span className="leading-tight">{v.name}{v.stock <= 0 && <span className="block text-[11px] font-normal">Esgotado</span>}</span>
                </button>
              );
            })}
          </div>
        </div>
        )}

        {/* Quantity */}
        <div className="px-3 py-3 border-t flex items-center justify-between">
          <span className="text-[14px] text-ink">Quantidade</span>
          <div className="flex items-center">
            <button className="w-8 h-8 border rounded-l text-lg text-ink-soft disabled:text-gray-300" disabled={amount <= 1} aria-label="Diminuir quantidade" onClick={() => setQty(Math.max(1, amount - 1))}>−</button>
            <span className="w-10 h-8 border-y flex items-center justify-center text-sm">{soldOut ? 0 : amount}</span>
            <button className="w-8 h-8 border rounded-r text-lg text-ink-soft disabled:text-gray-300" disabled={amount >= max} aria-label="Aumentar quantidade" onClick={() => setQty(Math.min(max, amount + 1))}>+</button>
          </div>
        </div>

        <div className="px-3 pb-24 pt-1 text-[12px] text-ink-faint leading-snug">
          Máximo de 10 unidades por modelo. Total no Pix: <span className="text-ink font-semibold">{brl(PRODUCT.pricePix * amount)}</span>{freeShipping ? ', com frete grátis.' : ' + frete.'}
        </div>

        {/* CTA */}
        <div className="fixed left-0 right-0 bottom-0 max-w-[480px] mx-auto bg-white p-2 border-t grid grid-cols-2 gap-2">
          <button onClick={addToCart} disabled={soldOut} className="disabled:opacity-40 border border-shop text-shop text-[14px] font-medium py-3 rounded-[3px]">Adicionar ao Carrinho</button>
          <button onClick={addToCart} disabled={soldOut} className="disabled:opacity-40 bg-[#d0202a] text-white text-[14px] font-medium py-3 rounded-[3px]">{soldOut ? 'Esgotado' : 'Compre agora'}</button>
        </div>
      </div>
    </div>
  );
}
