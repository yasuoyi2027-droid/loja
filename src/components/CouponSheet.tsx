'use client';
import type { Coupon } from '@/data/products';
import { useShop } from './ShopContext';
import { I } from './icons';

export const couponLabel = (c: Coupon) => `${c.type === 'frete' ? 'Frete ' : ''}R$${Number.isInteger(c.value) ? c.value : c.value.toFixed(2).replace('.', ',')} OFF`;

export function CouponSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { catalog, campaign } = useShop();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute left-0 right-0 bottom-0 bg-[#f5f5f5] rounded-t-2xl max-h-[80vh] overflow-y-auto max-w-[480px] mx-auto">
        <div className="sticky top-0 bg-white px-4 py-3 flex items-center justify-between border-b">
          <span className="font-bold">Cupons de Desconto</span>
          <button onClick={onClose} aria-label="Fechar" className="text-ink-soft"><I.Close className="w-6 h-6" /></button>
        </div>
        <div className="p-3 space-y-2">
          {catalog.coupons.map((c) => (
            <div key={c.code} className="bg-white rounded-lg flex overflow-hidden border border-gray-100">
              <div className={`w-24 shrink-0 flex flex-col items-center justify-center text-white p-2 ${c.type === 'frete' ? 'bg-emerald-500' : 'bg-brand'}`}>
                <div className="text-[13px] font-extrabold text-center leading-tight">{couponLabel(c)}</div>
              </div>
              <div className="flex-1 p-3">
                <div className="text-[13px] font-semibold text-ink">{c.desc}</div>
                <div className="text-[11px] text-ink-faint mt-0.5">Código: {c.code}</div>
              </div>
              <div className="flex items-center pr-3">
                <span className="text-[12px] font-bold text-emerald-600 flex items-center gap-1">
                  <span className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[10px]">✓</span>
                  Aplicado
                </span>
              </div>
            </div>
          ))}
          <p className="text-[12px] text-ink-faint text-center py-3">Os cupons{campaign ? ` da campanha ${campaign}` : ''} entram automaticamente. Os de desconto valem para pagamento no Pix; o de frete vale para qualquer método.</p>
        </div>
        <div className="sticky bottom-0 bg-white p-3 border-t">
          <button onClick={onClose} className="w-full bg-brand text-white font-bold py-3 rounded">OK, concluído</button>
        </div>
      </div>
    </div>
  );
}
