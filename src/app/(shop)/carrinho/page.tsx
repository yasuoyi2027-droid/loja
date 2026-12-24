'use client';
import { TopBar } from '@/components/TopBar';
import { useCart, FALLBACK_IMG, type CartItem } from '@/lib/store';
import { I } from '@/components/icons';
import { CouponSheet } from '@/components/CouponSheet';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { priceOrder, brl, MAX_QTY_PER_LINE } from '@/lib/pricing';
import { useShop } from '@/components/ShopContext';
import { CouponApplied } from '@/components/Promo';
import { findItem, pixCheaper, sumCoupons } from '@/data/products';

export default function CarrinhoPage() {
  const { catalog: PRODUCT, storeName, freeShipping } = useShop();
  const items = useCart((s) => s.items);
  const setQty = useCart((s) => s.setQty);
  const removeItem = useCart((s) => s.removeItem);
  const addItem = useCart((s) => s.addItem);
  const r = useRouter();

  const setSelected = useCart((s) => s.setSelected);
  const [couponOpen, setCouponOpen] = useState(false);
  const [removed, setRemoved] = useState<CartItem | null>(null);

  // tirar do carrinho (também ao diminuir de 1 para 0), com alguns segundos para desfazer
  const remove = (i: CartItem) => { removeItem(i.variantSku); setRemoved(i); };
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 6000);
    return () => clearTimeout(t);
  }, [removed]);
  const undo = removed && (
    <div role="status" className="fixed bottom-24 left-0 right-0 z-30 px-3">
      <div className="max-w-[456px] mx-auto bg-[#222] text-white rounded-lg pl-4 pr-1 flex items-center justify-between text-[13px] shadow-lg">
        <span className="truncate">{removed.variantName} removido</span>
        <button onClick={() => { addItem(removed); setRemoved(null); }} className="font-bold px-3 py-3 shrink-0">Desfazer</button>
      </div>
    </div>
  );

  const isSel = (sku: string) => items.find((i) => i.variantSku === sku)?.selected !== false;
  const toggle = (sku: string) => setSelected([sku], !isSel(sku));
  const allSel = items.every((i) => i.selected !== false);
  const toggleAll = () => setSelected(items.map((i) => i.variantSku), !allSel);

  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  // estoque de cada modelo (0 = esgotado ou fora de venda)
  const stockOf = (sku: string) => findItem(PRODUCT, sku)?.stock ?? 0;
  const selItems = items.filter((i) => isSel(i.variantSku));
  const problem = selItems.find((i) => i.qty > stockOf(i.variantSku));
  const frete = sumCoupons(PRODUCT, 'frete');
  const selUnits = selItems.reduce((n, i) => n + i.qty, 0);
  const pix = priceOrder(PRODUCT, selItems.map((i) => ({ sku: i.variantSku, qty: i.qty })), 'pix');

  // só os itens marcados seguem para o checkout (os desmarcados continuam no carrinho)
  const continuar = () => r.push('/checkout');

  if (!hydrated) {
    return (
      <>
        <TopBar />
        <main className="p-10 text-center text-ink-faint text-sm">Carregando…</main>
      </>
    );
  }

  if (!items.length) {
    return (
      <>
        <TopBar />
        <main className="p-6 text-center bg-[#f5f5f5] min-h-[80vh] flex flex-col items-center justify-center">
          <I.Cart className="w-16 h-16 text-gray-300" />
          <div className="mt-3 text-ink-soft">Seu carrinho está vazio</div>
          <Link href="/" className="inline-block mt-4 bg-brand text-white px-5 py-2.5 rounded font-bold">Continuar comprando</Link>
        </main>
        {undo}
      </>
    );
  }

  return (
    <>
      <TopBar />
      <main className="pb-24 bg-[#f5f5f5] min-h-screen">
        <div className="sticky top-[49px] z-20 bg-white hairline py-3 px-3 flex items-center justify-between">
          <div className="font-bold text-[16px]">Carrinho ({items.length})</div>
        </div>

        <div className="p-2.5 space-y-2.5">
          <div className="border border-gray-100 rounded-lg p-3 bg-white">
            <div className="flex items-center gap-2 pb-2">
              <input type="checkbox" checked={allSel} onChange={toggleAll} className="w-5 h-5 accent-brand" />
              <span className="bg-brand text-white text-[10px] font-bold px-1.5 py-0.5 rounded">Oficial</span>
              <Link href="/loja" className="font-semibold text-[14px] flex items-center gap-0.5">{storeName} <I.Chevron className="w-3 h-3" /></Link>
            </div>

            {items.map((i) => {
              const it = findItem(PRODUCT, i.variantSku);
              return (
              <div key={i.variantSku} className="flex gap-3 border-t pt-3">
                <input type="checkbox" checked={isSel(i.variantSku)} onChange={() => toggle(i.variantSku)} className="w-5 h-5 accent-brand self-center" />
                <div className="w-24 h-24 rounded-lg bg-[#f5f5f5] overflow-hidden shrink-0">
                  <img src={i.image} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(FALLBACK_IMG)) e.currentTarget.src = FALLBACK_IMG; }} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[13px] text-ink leading-tight line-clamp-2">{i.title}</div>
                    <button onClick={() => remove(i)} aria-label={`Remover ${i.variantName}`} className="text-[12px] text-brand shrink-0 -mt-2 -mr-2 p-2">Remover</button>
                  </div>
                  <div className="mt-1.5 text-[12px] bg-[#f5f5f5] inline-flex items-center gap-1 px-2 py-0.5 rounded text-ink-soft">{i.variantName}</div>
                  {i.qty > stockOf(i.variantSku) && <div className="mt-1 text-[12px] font-semibold text-brand">{stockOf(i.variantSku) > 0 ? `Só restam ${stockOf(i.variantSku)} unidades` : 'Modelo esgotado. Remova para continuar.'}</div>}
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-y-1.5">
                    <div>
                      <span className="text-brand font-bold text-[15px]">{brl(it?.pricePix ?? i.pricePix)}</span>{' '}
                      {it && it.priceFrom > it.pricePix && <span className="line-through text-[11px] text-ink-faint">{brl(it.priceFrom)}</span>}
                      <div className="text-[10px] text-ink-faint">{it?.note}</div>
                    </div>
                    {stockOf(i.variantSku) > 0 && (
                      <div className="flex items-center shrink-0 ml-auto">
                        <button onClick={() => (i.qty <= 1 ? remove(i) : setQty(i.variantSku, i.qty - 1))} aria-label={i.qty <= 1 ? 'Remover do carrinho' : 'Diminuir quantidade'} className="w-8 h-8 border rounded-l text-ink-soft">−</button>
                        <span className="w-9 h-8 border-y flex items-center justify-center text-[13px]">{i.qty}</span>
                        <button onClick={() => setQty(i.variantSku, Math.min(MAX_QTY_PER_LINE, i.qty + 1))} disabled={i.qty >= Math.min(MAX_QTY_PER_LINE, stockOf(i.variantSku))} aria-label="Aumentar quantidade" className="w-8 h-8 border rounded-r text-ink-soft disabled:text-gray-300">+</button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>

          <CouponApplied amount={pix?.productDiscount ?? 0} className="rounded-lg border border-gray-100 p-3" />

          {PRODUCT.coupons.length > 0 && (
          <button onClick={() => setCouponOpen(true)} className="w-full border border-gray-100 rounded-lg bg-white text-left">
            <div className="p-3 flex items-center gap-2 text-brand text-[13px]">
              <I.Ticket className="w-5 h-5" /> Cupons aplicados · ver cupons <I.Chevron className="w-3 h-3 ml-auto" />
            </div>
            {(frete > 0 || freeShipping) && (
              <div className="p-3 border-t flex items-center gap-2 text-[13px] text-ink">
                <I.Truck className="w-4 h-4 text-emerald-600" /> {freeShipping ? 'Frete grátis com cupom' : `Cupom de frete: ${brl(frete)} de desconto na entrega`} <I.Chevron className="w-3 h-3 ml-auto text-ink-faint" />
              </div>
            )}
          </button>
          )}
        </div>

        <div className="fixed bottom-0 left-0 right-0 bg-white border-t z-20">
          <div className="max-w-[480px] mx-auto px-3 py-2.5 flex items-center">
            <label className="flex items-center gap-1.5 text-[14px]">
              <input type="checkbox" checked={allSel} onChange={toggleAll} className="w-5 h-5 accent-brand" /> Tudo
            </label>
            <div className="ml-auto text-right mr-3">
              <div className="text-brand font-extrabold text-[18px] leading-tight">{brl(pix?.itemsTotal ?? 0)}</div>
              <div className="text-[10px] text-ink-faint">{pix ? `${pixCheaper(PRODUCT) ? 'no Pix · ' : ''}${freeShipping ? 'frete grátis' : 'frete no checkout'}` : 'Selecione um item'}</div>
            </div>
            <button
              disabled={selItems.length === 0 || !!problem}
              onClick={continuar}
              className={`font-bold px-6 py-3 rounded text-white ${selItems.length && !problem ? 'bg-brand' : 'bg-gray-300'}`}
            >
              Continuar ({selUnits})
            </button>
          </div>
        </div>
      </main>
      {undo}
      <CouponSheet open={couponOpen} onClose={() => setCouponOpen(false)} />
    </>
  );
}
