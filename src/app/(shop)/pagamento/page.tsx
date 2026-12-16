'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ShopLink as Link } from '@/components/ShopLink';
import { OrderProblem, Waiting } from '@/components/OrderProblem';
import { I } from '@/components/icons';
import { brl } from '@/lib/pricing';
import { useOrder } from '@/lib/use-order';

export default function PagamentoPage() {
  return <Suspense fallback={<Waiting text="Abrindo seu Pix…" />}><Pagamento /></Suspense>;
}

const STEPS = [
  'Toque em "Copiar código Pix".',
  'Abra o app do seu banco e entre na área Pix.',
  'Escolha "Pix Copia e Cola" e cole o código.',
  'Confira o valor e confirme o pagamento.',
];

/** Só o Pix do pedido em aberto. Rastreio e próximos passos ficam na página de obrigado, que abre quando o pagamento entra. */
function Pagamento() {
  const orderId = useSearchParams().get('order') || '';
  const { order, state, load, retry } = useOrder(orderId);
  const r = useRouter();
  const [copied, setCopied] = useState(false);
  const [making, setMaking] = useState(false);
  const [error, setError] = useState('');

  const waiting = order?.status === 'pix_pending' && order.method === 'pix';
  useEffect(() => {
    if (order && !waiting) r.replace(`/obrigado?order=${encodeURIComponent(order.id)}`);
  }, [order, waiting, r]);

  async function makePix() {
    if (making) return;
    setMaking(true);
    setError('');
    try {
      const j = await (await fetch(`/api/pedido/${encodeURIComponent(orderId)}/pix`, { method: 'POST' })).json();
      if (!j.ok) setError(j.error || 'Não foi possível gerar o Pix agora.');
      await load();
    } catch {
      setError('Sem conexão. Verifique sua internet e tente de novo.');
    } finally {
      setMaking(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(order!.pixCode!);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  if (state === 'loading') return <Waiting text="Abrindo seu Pix…" />;
  if (state !== 'ok' || !order) return <OrderProblem state={state} retry={retry} />;
  if (!waiting) return <Waiting text="Abrindo seu pedido…" />;

  return (
    <main className="bg-white min-h-[100svh]">
      <section className="px-5 pt-8 pb-6 text-center">
        <h1 className="text-[17px] font-bold text-ink flex items-center justify-center gap-2"><I.Pix className="w-5 h-5" /> Pague com Pix</h1>
        <div className="text-brand font-extrabold text-[32px] leading-none mt-3">{brl(order.total)}</div>
        {order.pixCode ? (
          <>
            {order.pixQr && <img src={order.pixQr} alt="QR Code do Pix" width={230} height={230} className="mx-auto mt-5 w-[230px] h-[230px]" />}
            <div className="mt-5 text-[12px] text-ink-soft bg-gray-50 border rounded px-3 py-2.5 font-mono truncate">{order.pixCode}</div>
            <button onClick={copy} className="mt-3 w-full bg-brand text-white font-bold py-3.5 rounded">{copied ? 'Código copiado!' : 'Copiar código Pix'}</button>
            <div role="status" className="mt-4 flex items-center justify-center gap-2 text-[13px] text-ink"><span className="w-4 h-4 rounded-full border-2 border-gray-200 border-t-brand animate-spin" /> Aguardando pagamento</div>
            <div className="mt-6 pt-5 border-t text-left">
              <h2 className="font-bold text-[15px] text-ink">Como pagar</h2>
              <ol className="mt-3 space-y-3">
                {STEPS.map((step, i) => (
                  <li key={step} className="flex items-start gap-3 text-[14px] text-ink leading-snug">
                    <span className="shrink-0 w-6 h-6 rounded-full bg-brand text-white text-[12px] font-bold flex items-center justify-center">{i + 1}</span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
              <p className="text-[13px] text-ink-soft mt-4 leading-snug">Se estiver em outro aparelho, escaneie o QR Code com o app do banco. O código vale por 24 horas.</p>
            </div>
          </>
        ) : order.canMakePix ? (
          <>
            <p className="text-[13px] text-ink-soft mt-4 leading-snug">Toque no botão para gerar o código.</p>
            {error && <div role="alert" className="text-[12px] text-brand bg-brand/10 rounded px-2.5 py-1.5 mt-2">{error}</div>}
            <button onClick={makePix} disabled={making} className="mt-3 w-full bg-brand text-white font-bold py-3.5 rounded disabled:opacity-60">{making ? 'Gerando…' : 'Gerar código Pix'}</button>
          </>
        ) : (
          <>
            <p className="text-[13px] text-ink-soft mt-4 leading-snug">O código Pix não pôde ser gerado agora. Nenhum valor foi cobrado. Fale com o suporte e informe o número do pedido.</p>
            <Link href="/suporte" className="mt-3 block bg-brand text-white font-bold py-3.5 rounded">Falar com o suporte</Link>
          </>
        )}
        <p className="text-[11px] text-ink-faint mt-6">Pedido {order.id}</p>
      </section>
    </main>
  );
}
