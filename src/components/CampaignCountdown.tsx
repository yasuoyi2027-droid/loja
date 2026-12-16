'use client';
import { useEffect, useState } from 'react';

/** Tempo que falta até o fim do último dia da promoção (meia-noite de Brasília). */
export function CampaignCountdown({ ends }: { ends: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const end = new Date(`${ends}T23:59:59-03:00`).getTime();
    const tick = () => setLeft(Math.max(0, end - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [ends]);
  if (!left) return null;
  const s = Math.floor(left / 1000), d = Math.floor(s / 86400), p = (n: number) => String(n).padStart(2, '0');
  return <span className="text-[13px] font-bold tabular-nums whitespace-nowrap">{d > 0 && `${d}d `}{p(Math.floor(s / 3600) % 24)}:{p(Math.floor(s / 60) % 60)}:{p(s % 60)}</span>;
}
