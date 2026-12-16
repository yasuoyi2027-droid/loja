'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { I } from './icons';

const DAY = 86_400_000, BRT = 3 * 3_600_000;
/** Próxima meia-noite de Brasília. */
const midnight = (now: number) => (Math.floor((now - BRT) / DAY) + 1) * DAY + BRT;

/**
 * Faixa da promoção, colada no preço. O cronômetro tem dois modos:
 * - com o último dia preenchido no painel, conta até o fim dele ("Termina em");
 * - sem data, conta até 23:59 e recomeça todo dia: é até quando o pedido chega em `arrives` (amanhã a entrega anda um dia).
 */
export function FlashStrip({ name, ends, arrives }: { name: string; ends?: string; arrives?: string }) {
  const r = useRouter();
  const [left, setLeft] = useState<number | null>(null);
  const timed = !!(ends || arrives);

  useEffect(() => {
    if (!timed) return;
    const last = ends ? Date.parse(`${ends}T23:59:59-03:00`) + 1000 : 0;
    let end = last || midnight(Date.now()), over = false;
    const tick = () => {
      if (Date.now() >= end && !over) {
        r.refresh(); // virou o dia: nova data de entrega, ou a faixa sai
        if (last) over = true;
        else end = midnight(Date.now());
      }
      setLeft(Math.max(0, end - Date.now()));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [ends, arrives, timed, r]);

  const words = name.trim().split(/\s+/), last = words.pop() ?? '';
  const s = Math.floor((left ?? 0) / 1000), d = Math.floor(s / 86400), p = (n: number) => String(n).padStart(2, '0');
  const boxes = [...(d > 0 ? [`${d}d`] : []), p(Math.floor(s / 3600) % 24), p(Math.floor(s / 60) % 60), p(s % 60)];

  return (
    <div className="flex items-center justify-between gap-2 px-3 min-h-[44px] py-1.5 text-white bg-[linear-gradient(90deg,#e0532f,#f07a48)]">
      <div className={`flex items-center flex-wrap uppercase leading-none tracking-[-.01em] ${name.length > 18 ? 'text-[13px]' : 'text-[16px] max-[359px]:text-[13px]'}`}>
        {words.length > 0 && <span>{words.join(' ')}</span>}
        <I.Bolt className="w-[17px] h-[17px] mx-0.5 shrink-0" />
        <span className="font-black italic">{last}</span>
      </div>
      {timed && (
        <div className={`flex items-center gap-1.5 shrink-0 ${left === null ? 'invisible' : ''}`}>
          <span className="text-[11px] leading-[13px] text-right uppercase">{ends ? 'Termina em' : <>Peça hoje,<br />receba até {arrives}</>}</span>
          <span role="timer" className="flex gap-[3px]">
            {boxes.map((b, i) => <span key={i} className="bg-black rounded-[3px] min-w-[23px] px-[3px] h-[21px] flex items-center justify-center text-[13px] font-bold tabular-nums">{b}</span>)}
          </span>
        </div>
      )}
    </div>
  );
}
