import { I } from './icons';

/** Faixa da promoção em andamento, acima do preço e do título. A última palavra do nome ganha destaque. */
export function CampaignStrip({ name, off, ends }: { name: string; off: number; ends?: string }) {
  if (!name) return null;
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : '';
  return (
    <div className="mx-3 mt-1 rounded-xl overflow-hidden flex items-stretch text-white bg-gradient-to-r from-[#2a1510] via-[#8f2c18] to-brand">
      <div className="flex-1 min-w-0 flex items-center gap-2.5 pl-3 py-2.5">
        <span className="w-8 h-8 rounded-full bg-[#FFE97A] text-brand flex items-center justify-center shrink-0"><I.Bolt className="w-[18px] h-[18px]" /></span>
        <span className="min-w-0 uppercase leading-none">
          <span className="block text-[15px] font-extrabold tracking-tight truncate">{words.join(' ')}</span>
          {last && <span className="block text-[11px] font-bold tracking-[0.16em] text-[#FFE97A] mt-1 truncate">{last}</span>}
        </span>
      </div>
      <div className="shrink-0 px-3.5 flex flex-col items-center justify-center text-center leading-none">
        {off > 0 && <span className="text-[18px] font-extrabold">{off}% OFF</span>}
        {ends && <span className="text-[11px] text-white/90 mt-1">até {ends.slice(8, 10)}/{ends.slice(5, 7)}</span>}
      </div>
    </div>
  );
}
