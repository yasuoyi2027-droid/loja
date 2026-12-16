'use client';
import { CreditCard, Filter, QrCode, ShoppingCart, TrendingDown, Users, type LucideIcon } from 'lucide-react';
import { Card } from './ui';
import type { FunnelData, FunnelStep } from '@/lib/visits';

// um tom só, do claro ao escuro: a cor acompanha a ordem das etapas
const STEPS: { key: FunnelStep; label: string; Icon: LucideIcon; color: string }[] = [
  { key: 'visit', label: 'Visitaram a loja', Icon: Users, color: '#84b9f3' },
  { key: 'checkout', label: 'Abriram o checkout', Icon: ShoppingCart, color: '#519ced' },
  { key: 'order', label: 'Geraram o pagamento', Icon: QrCode, color: '#2370cd' },
  { key: 'paid', label: 'Pagaram', Icon: CreditCard, color: '#0f4a96' },
];
const BETWEEN = ['da visita para o checkout', 'do checkout para o pagamento', 'de gerar o pagamento até pagar'];
const num = (n: number) => n.toLocaleString('pt-BR');
const rate = (a: number, b: number) => {
  if (!b) return '0%';
  const p = (a / b) * 100;
  return `${p.toLocaleString('pt-BR', { maximumFractionDigits: p > 0 && p < 10 ? 1 : 0 })}%`;
};

export function Funnel({ data, when, since }: { data: FunnelData; when: string; since: string | null }) {
  const values = STEPS.map((s) => data[s.key]);
  const total = values[0];
  const lost = values.slice(1).map((v, i) => ({ i, share: values[i] ? 1 - v / values[i] : 0, n: values[i] - v }));
  const worst = [...lost].filter((l) => l.n > 0 && values[l.i] >= 10).sort((a, b) => b.share - a.share)[0];
  const partial = since && since > data.from ? since.split('-').reverse().slice(0, 2).join('/') : '';

  return (
    <Card title="Funil de vendas" desc={`Pessoas em cada etapa ${when}${partial ? `, contando desde ${partial}` : ''}.`} icon={Filter}
      action={total > 0 ? <div className="text-right"><div className="text-[20px] font-semibold text-slate-900 tabular-nums leading-none">{rate(data.paid, total)}</div><div className="text-[12px] text-slate-500 mt-1">das visitas pagaram</div></div> : undefined}>
      {total === 0 ? (
        <p className="text-[13.5px] text-slate-600">{when === 'ontem' ? 'Nenhuma visita contada ontem.' : `Nenhuma visita contada ${when === 'hoje' ? 'hoje ainda' : 'ainda'}. Os números aparecem assim que alguém abrir a loja.`}</p>
      ) : (
        <>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s.key}>
                {i > 0 && (
                  <div className="pl-[52px] py-1.5 text-[12.5px] text-slate-500 tabular-nums">
                    {values[i - 1] > 0 ? <><b className="font-semibold text-slate-700">{rate(values[i], values[i - 1])}</b> seguiram{values[i - 1] > values[i] ? `, ${num(values[i - 1] - values[i])} ${values[i - 1] - values[i] === 1 ? 'parou' : 'pararam'} aqui` : ''}</> : 'ninguém chegou até aqui'}
                  </div>
                )}
                <div className="flex items-center gap-3" title={`${s.label}: ${num(values[i])} (${rate(values[i], total)} das visitas)`}>
                  <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0"><s.Icon className="w-5 h-5" /></span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[14px] font-medium text-slate-900">{s.label}</span>
                      <span className="ml-auto text-[16px] font-semibold text-slate-900 tabular-nums">{num(values[i])}</span>
                      <span className="w-12 text-right text-[12.5px] text-slate-500 tabular-nums">{rate(values[i], total)}</span>
                    </div>
                    <div className="mt-1.5 h-3 rounded-[4px] bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-r-[4px]" style={{ width: `${(values[i] / total) * 100}%`, minWidth: values[i] ? 4 : 0, background: s.color }} />
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-5 pt-4 border-t border-slate-100 text-[12.5px] text-slate-500 leading-relaxed flex gap-2">
            {worst && <TrendingDown className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />}
            <span>{worst && <><b className="font-semibold text-slate-700">Maior perda: {BETWEEN[worst.i]}.</b> </>}Cada aparelho conta uma vez no período. Suas visitas com o painel aberto não entram.</span>
          </p>
        </>
      )}
    </Card>
  );
}
