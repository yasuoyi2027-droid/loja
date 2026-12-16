'use client';
import { useEffect, useState } from 'react';
import { useCatalog } from './ShopContext';
import { CouponSheet, couponLabel } from './CouponSheet';
import { I } from './icons';

export function CouponRow() {
  const { coupons } = useCatalog();
  const [open, setOpen] = useState(false);
  if (!coupons.length) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className="w-full border-t border-line px-3 py-3.5 flex items-center gap-2.5 text-left text-[14px] text-ink">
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

const FAV = 'as-favorito';
/** Coração ao lado do preço: guarda o produto como favorito neste aparelho. */
export function Favorite() {
  const [on, setOn] = useState(false);
  useEffect(() => { try { setOn(localStorage.getItem(FAV) === '1'); } catch {} }, []);
  const toggle = () => { setOn(!on); try { if (on) localStorage.removeItem(FAV); else localStorage.setItem(FAV, '1'); } catch {} };
  return (
    <button type="button" aria-label="Favoritar" aria-pressed={on} onClick={toggle} className={`-m-2 p-2 ${on ? 'text-brand' : 'text-[#757575]'}`}>
      <I.Heart className="w-[22px] h-[22px]" fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}
