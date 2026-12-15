import { CarrierLink as Link } from './link';

/** "Transportadora RN" → sigla "RN". Serve para qualquer nome salvo no admin. */
export function carrierMark(name: string) {
  const short = name.replace(/transportadora|transportes|log[ií]stica|express/gi, '').trim() || name.trim();
  const words = short.split(/\s+/).filter(Boolean);
  const mark = words.length >= 2 ? words.map((w) => w[0]).join('') : short;
  return mark.replace(/[^A-Za-zÀ-ú0-9]/g, '').slice(0, 3).toUpperCase() || 'TR';
}

export function CarrierLogo({ name, light = false, compact = false, href = '/transportadora' }: { name: string; light?: boolean; compact?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 min-w-0" aria-label={`${name} — início`}>
      <span className="relative shrink-0 w-10 h-10 rounded-[10px] bg-gradient-to-br from-rn to-rn-dark flex items-center justify-center shadow-sm overflow-hidden">
        <span className="absolute -left-2 top-[13px] w-5 h-[2px] bg-white/35 rounded-full" />
        <span className="absolute -left-2 top-[19px] w-7 h-[2px] bg-white/25 rounded-full" />
        <span className="absolute -left-2 top-[25px] w-4 h-[2px] bg-white/35 rounded-full" />
        <span className="relative text-white font-black italic text-[15px] tracking-tight pl-1">{carrierMark(name)}</span>
      </span>
      <span className="leading-tight min-w-0">
        <span className={`block truncate text-[15px] font-extrabold tracking-tight ${light ? 'text-white' : 'text-rn-navy'}`}>{name}</span>
        <span className={`${compact ? 'hidden sm:block' : 'block'} text-[10.5px] font-semibold uppercase tracking-[0.12em] ${light ? 'text-white/60' : 'text-slate-500'}`}>Rastreamento de encomendas</span>
      </span>
    </Link>
  );
}
