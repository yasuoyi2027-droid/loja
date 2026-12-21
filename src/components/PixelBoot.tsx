'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { keepAdClick, keepUtm, loadUtmify, track, type PixelLogEntry } from '@/lib/pixel';
import { countVisit } from '@/lib/visit-client';

/** Dispara PageView a cada página aberta e mostra o painel do modo de teste. */
export function PixelBoot() {
  const path = usePathname();
  const [debug, setDebug] = useState(false);

  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('pixel_debug');
      if (p === '1') sessionStorage.setItem('as-pixel-debug', '1');
      if (p === '0') sessionStorage.removeItem('as-pixel-debug');
      setDebug(sessionStorage.getItem('as-pixel-debug') === '1');
    } catch {}
  }, []);

  useEffect(() => {
    keepAdClick();
    keepUtm();
    loadUtmify();
    if (path !== '/obrigado') track('PageView'); // a página de obrigado não dispara nada no pixel
    countVisit('visit');
  }, [path]);

  return debug ? <PixelDebug onExit={() => { try { sessionStorage.removeItem('as-pixel-debug'); } catch {} setDebug(false); }} /> : null;
}

const STATE = {
  sent: { t: 'enviado', c: 'bg-emerald-500/20 text-emerald-300' },
  off: { t: 'desligado', c: 'bg-amber-500/20 text-amber-300' },
  none: { t: 'sem pixel', c: 'bg-white/10 text-white/50' },
} as const;

function PixelDebug({ onExit }: { onExit: () => void }) {
  const [log, setLog] = useState<PixelLogEntry[]>([]);
  // no celular começa recolhido para não cobrir a loja
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setLog([...(((window as any).__asPixelLog as PixelLogEntry[]) ?? [])]);
    setOpen(window.innerWidth >= 640);
    const h = (e: Event) => setLog((l) => [...l, (e as CustomEvent<PixelLogEntry>).detail].slice(-60));
    window.addEventListener('as-pixel', h);
    return () => window.removeEventListener('as-pixel', h);
  }, []);

  const time = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <div className="fixed z-[80] left-2 right-2 bottom-[76px] sm:left-auto sm:right-4 sm:bottom-4 sm:w-[340px] text-white text-[12px] font-sans">
      <div className="bg-[#0b1120] rounded-xl shadow-2xl border border-white/10 overflow-hidden">
        <div className="flex items-center gap-2 px-3 h-10">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <button onClick={() => setOpen((v) => !v)} className="flex-1 text-left font-semibold">
            Teste de pixel · {log.length} {log.length === 1 ? 'evento' : 'eventos'}
          </button>
          <button onClick={() => setOpen((v) => !v)} className="text-white/60 px-1">{open ? 'ocultar' : 'mostrar'}</button>
          <button onClick={onExit} className="text-white/60 px-1">sair</button>
        </div>
        {open && (
          <div className="max-h-[38vh] overflow-y-auto border-t border-white/10 divide-y divide-white/5">
            {log.length === 0 && <div className="px-3 py-4 text-white/50">Navegue pela loja: cada evento aparece aqui.</div>}
            {[...log].reverse().map((e) => (
              <div key={e.id} className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-[12.5px]">{e.event}</span>
                  {typeof e.data.value === 'number' && <span className="text-white/60">R$ {(e.data.value as number).toFixed(2).replace('.', ',')}</span>}
                  <span className="ml-auto text-white/40 tabular-nums">{time(e.at)}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className={`px-1.5 py-0.5 rounded ${STATE[e.meta].c}`}>Meta: {STATE[e.meta].t}</span>
                  <span className={`px-1.5 py-0.5 rounded ${STATE[e.tiktok].c}`}>TikTok: {STATE[e.tiktok].t}</span>
                </div>
                {e.note && <div className="text-amber-300/90 mt-1">{e.note}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
