'use client';
import { useEffect, useState } from 'react';
import { useCatalog } from './ShopContext';
import { useUi } from '@/lib/store';
import { CouponSheet, couponLabel } from './CouponSheet';
import { I } from './icons';

/** Aplica o modelo vindo do link (?v=SKU) na seleção. */
export function SkuPreset({ sku }: { sku?: string }) {
  const setSku = useUi((s) => s.setSku);
  useEffect(() => { if (sku) setSku(sku); }, [sku, setSku]);
  return null;
}

export function CouponRow() {
  const { coupons } = useCatalog();
  const [open, setOpen] = useState(false);
  if (!coupons.length) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className="w-full border-t px-3 py-3.5 flex items-center gap-2.5 text-left text-[14px] text-ink">
        <I.Ticket className="w-5 h-5 text-brand shrink-0" />
        <span className="flex-1 flex flex-wrap gap-1.5">
          {coupons.map((c) => (
            <span key={c.code} className="border border-brand/50 text-brand text-[11px] font-semibold px-1.5 py-0.5 rounded bg-brand-light">{couponLabel(c)}</span>
          ))}
        </span>
        <span className="text-[12px] text-ink-soft shrink-0">Cupons</span>
        <I.Chevron className="w-3.5 h-3.5 text-ink-faint shrink-0" />
      </button>
      <CouponSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function ModelRow() {
  const PRODUCT = useCatalog();
  const open = useUi((s) => s.openVariantSheet);
  const sku = useUi((s) => s.sku);
  const current = PRODUCT.variants.find((v) => v.sku === sku) ?? PRODUCT.variants[0];
  return (
    <div className="border-t px-3 py-3">
      <button onClick={() => open()} className="w-full flex items-center gap-2.5 text-left text-[14px] text-ink">
        <I.Box className="w-5 h-5 text-brand shrink-0" />
        <span className="flex-1">Modelo: <b>{current.name}</b></span>
        <span className="text-[12px] text-ink-soft shrink-0">{PRODUCT.variants.length} opções</span>
        <I.Chevron className="w-3.5 h-3.5 text-ink-faint shrink-0" />
      </button>
      <div className="mt-2.5 flex gap-2 overflow-x-auto no-scrollbar">
        {PRODUCT.variants.map((v) => (
          <button key={v.sku} onClick={() => open(v.sku)} aria-label={v.stock <= 0 ? `${v.name} (esgotado)` : v.name} className={`${v.stock <= 0 ? 'opacity-40' : ''} shrink-0 w-[62px] rounded-md overflow-hidden border-2 ${v.sku === current.sku ? 'border-brand' : 'border-transparent'}`}>
            <img src={v.image} alt="" loading="lazy" className="w-full h-[72px] object-cover bg-[#f5f5f5]" />
          </button>
        ))}
      </div>
    </div>
  );
}
