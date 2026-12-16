'use client';
import { useCallback, useEffect, useState } from 'react';
import { lastOrder, rememberOrder } from './last-order';
import type { OrderView } from './order-view';

/** Pedido da página de pagamento e da de obrigado. Enquanto não é pago, confere sozinho se o pagamento entrou. */
export function useOrder(id: string) {
  const [order, setOrder] = useState<OrderView | null>(() => lastOrder(id));
  const [state, setState] = useState<'loading' | 'ok' | 'notfound' | 'error'>(() => (lastOrder(id) ? 'ok' : 'loading'));

  const load = useCallback(async () => {
    if (!id) return setState('notfound');
    const failed = () => setState((s) => (s === 'ok' ? s : 'error')); // falha numa conferência não tira o pedido da tela
    try {
      const res = await fetch(`/api/pedido/${encodeURIComponent(id)}`, { cache: 'no-store' });
      if (res.status === 404) return setState('notfound');
      const j = await res.json();
      if (!j.ok) return failed();
      rememberOrder(j); // a página de obrigado abre com a situação nova, e não com a do checkout
      setOrder(j);
      setState('ok');
    } catch {
      failed();
    }
  }, [id]);

  useEffect(() => { if (!lastOrder(id)) load(); }, [id, load]);

  const pending = order?.status === 'pix_pending';
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => { if (!document.hidden) load(); }, 6000);
    const back = () => { if (!document.hidden) load(); }; // voltou do app do banco
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [pending, load]);

  return { order, state, load, retry: () => { setState('loading'); load(); } };
}
