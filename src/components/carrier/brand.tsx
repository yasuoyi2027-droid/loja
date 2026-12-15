import { carrierMark } from '@/lib/carrier-mark';
import { CarrierLink as Link } from './link';

export function CarrierLogo({ name, light = false, compact = false, href = '/transportadora' }: { name: string; light?: boolean; compact?: boolean; href?: string }) {
  const mark = carrierMark(name);
  return (
    <Link href={href} className="flex items-center gap-2.5 min-w-0" aria-label={`${name} — início`}>
      {mark === 'RN'
        ? <img src="/images/marca/rn.svg" alt="" width={40} height={40} className="shrink-0 w-10 h-10 rounded-[10px]" />
        : <span className="shrink-0 w-10 h-10 rounded-[10px] bg-gradient-to-br from-rn to-rn-dark flex items-center justify-center text-white font-black italic text-[15px]">{mark}</span>}
      <span className="leading-tight min-w-0">
        <span className={`block truncate text-[15px] font-extrabold tracking-tight ${light ? 'text-white' : 'text-rn-navy'}`}>{name}</span>
        <span className={`${compact ? 'hidden sm:block' : 'block'} text-[10.5px] font-semibold uppercase tracking-[0.12em] ${light ? 'text-white/60' : 'text-slate-500'}`}>Rastreamento de encomendas</span>
      </span>
    </Link>
  );
}
