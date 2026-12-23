'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { visitorId } from '@/lib/visit-client';

const EVERY = 60_000;
const IDLE = 10 * 60_000; // tela esquecida aberta para de contar
const placeOf = (p: string) => (/^\/(checkout|endereco)/.test(p) ? 'checkout' : /^\/carrinho/.test(p) ? 'carrinho' : /^\/pagamento/.test(p) ? 'pix' : 'loja');

/** Avisa que há alguém com a loja aberta, e em que tela. Só com a tela visível. */
export function LivePing() {
  const path = usePathname();
  useEffect(() => {
    let last = 0, touched = Date.now();
    const send = () => {
      try {
        const id = document.hidden || Date.now() - touched > IDLE ? '' : visitorId();
        if (!id) return;
        last = Date.now();
        fetch('/api/agora', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, place: placeOf(path) }) }).then((r) => r.text()).catch(() => {});
      } catch { /* contar nunca atrapalha a compra */ }
    };
    const wake = () => { touched = Date.now(); if (!document.hidden && last && Date.now() - last > EVERY) send(); };
    const first = setTimeout(send, 2000); // a tela abre primeiro
    const beat = setInterval(send, EVERY);
    const events = ['pointerdown', 'scroll', 'keydown', 'visibilitychange'] as const;
    events.forEach((e) => document.addEventListener(e, wake, { passive: true }));
    return () => { clearTimeout(first); clearInterval(beat); events.forEach((e) => document.removeEventListener(e, wake)); };
  }, [path]);
  return null;
}
