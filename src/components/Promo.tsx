'use client';
import { ShopLink as Link } from '@/components/ShopLink';
import { brl } from '@/lib/pricing';
import { useShop } from './ShopContext';
import { I } from './icons';

const Applied = () => (
  <span className="shrink-0 flex items-center gap-1 text-[12px] font-bold text-emerald-700">
    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">✓</span>Aplicado
  </span>
);

/** Destaque da campanha no alto da página inicial, com o cupom que já vale para todo mundo. */
export function PromoBanner({ href, off }: { href: string; off: number }) {
  const { campaign, coupon } = useShop();
  if (!campaign || !coupon) return null;
  const words = campaign.trim().split(/\s+/), last = words.length > 1 ? words.pop()! : '';
  return (
    <Link href={href} className="relative block bg-brand px-3 pt-2 pb-3 text-white overflow-hidden">
      <span aria-hidden className="absolute inset-0 bg-[linear-gradient(115deg,transparent_54%,rgba(215,50,17,.55)_54%,rgba(215,50,17,.55)_76%,transparent_76%)]" />
      <span className="relative flex items-center justify-between gap-3 px-1">
        <span className="min-w-0 uppercase italic font-black">
          <span className="block text-[31px] max-[359px]:text-[25px] leading-[.95] tracking-[-.03em]">{words.join(' ')}</span>
          {last && <span className="inline-block mt-2 bg-[#111] rounded-[3px] px-2 py-[5px] text-[15px] leading-none tracking-[.1em]">{last}</span>}
        </span>
        {off > 0 && (
          <span className="shrink-0 text-right font-black leading-none">
            <span className="block text-[38px] max-[359px]:text-[31px] tracking-[-.04em]">{off}%</span>
            <span className="block text-[13px] max-[359px]:text-[11px] tracking-[.03em] mt-1">OFF NO ESPELHO</span>
          </span>
        )}
      </span>
      <span className="relative mt-3 flex items-center gap-2.5 bg-white text-ink rounded-lg px-4 py-2.5">
        <span aria-hidden className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-brand" />
        <span aria-hidden className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-brand" />
        <I.Ticket className="w-6 h-6 text-brand shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] font-extrabold tracking-[.02em] truncate">{coupon}</span>
          <span className="block text-[12px] text-ink-soft leading-tight">Seu cupom já está nos preços</span>
        </span>
        <Applied />
      </span>
    </Link>
  );
}

/** Linha do cupom da campanha no produto e no carrinho, com quanto ele tirou do preço cheio. */
export function CouponApplied({ amount, className = '' }: { amount: number; className?: string }) {
  const { coupon } = useShop();
  if (!coupon || amount <= 0) return null;
  return (
    <div className={`flex items-center gap-2.5 bg-white ${className}`}>
      <I.Ticket className="w-5 h-5 text-brand shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block text-[13px] font-bold text-ink truncate">Cupom {coupon}</span>
        <span className="block text-[12px] text-ink-soft">{brl(amount)} de desconto</span>
      </span>
      <Applied />
    </div>
  );
}
