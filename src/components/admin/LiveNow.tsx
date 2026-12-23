'use client';
import { useEffect, useState } from 'react';
import { QrCode, ShoppingBag, ShoppingCart, Store, type LucideIcon } from 'lucide-react';
import { cardBase, cx } from './ui';
import type { LiveData, Place } from '@/lib/live';

const PARTS: { key: Place; label: string; Icon: LucideIcon }[] = [
  { key: 'loja', label: 'Vendo a loja', Icon: Store },
  { key: 'carrinho', label: 'No carrinho', Icon: ShoppingBag },
  { key: 'checkout', label: 'No checkout', Icon: ShoppingCart },
  { key: 'pix', label: 'Na tela do Pix', Icon: QrCode },
];

/** Pessoas com a loja aberta neste momento. Atualiza sozinho enquanto o painel está na tela. */
export function LiveNow() {
  const [d, setD] = useState<LiveData | null>(null);
  const [down, setDown] = useState(false);

  useEffect(() => {
    let on = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        const j = await (await fetch('/api/admin/live', { cache: 'no-store' })).json();
        if (on) { setDown(!j.ok); if (j.ok) setD(j); }
      } catch { if (on) setDown(true); }
    };
    load();
    const t = setInterval(load, 10_000);
    document.addEventListener('visibilitychange', load);
    return () => { on = false; clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, []);

  return (
    <section aria-label="Pessoas na loja agora" className={cx(cardBase, 'p-4 sm:p-5 mb-3 sm:mb-4 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8')}>
      <div className="flex items-center gap-3 shrink-0">
        <span className={cx('w-2.5 h-2.5 rounded-full shrink-0', down ? 'bg-slate-300' : 'bg-emerald-500 animate-pulse')} />
        <span className="text-[30px] font-semibold text-slate-900 tabular-nums leading-none">{d ? d.total.toLocaleString('pt-BR') : '–'}</span>
        <span className="text-[13.5px] text-slate-600 leading-snug">{d?.total === 1 ? 'pessoa' : 'pessoas'} na loja agora<span className="block text-[12px] text-slate-500">{down ? 'Sem conexão, tentando de novo' : 'Atualiza a cada 10 segundos'}</span></span>
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 flex-1 min-w-0">
        {PARTS.map((p) => (
          <li key={p.key} className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0"><p.Icon className="w-[18px] h-[18px]" /></span>
            <span className="min-w-0"><span className="block text-[17px] font-semibold text-slate-900 tabular-nums leading-tight">{d ? d[p.key].toLocaleString('pt-BR') : '–'}</span><span className="block text-[12px] text-slate-500 truncate">{p.label}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
