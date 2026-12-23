'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ShopLink as Link } from '@/components/ShopLink';
import { OrderProblem, Waiting } from '@/components/OrderProblem';
import { I } from '@/components/icons';
import { brl } from '@/lib/pricing';
import { useOrder } from '@/lib/use-order';
import { onPixGenerated } from '@/lib/pixel';

export default function PagamentoPage() {
  return <Suspense fallback={<Waiting text="Abrindo seu Pix…" />}><Pagamento /></Suspense>;
}

const STEPS = [
  'Toque em "Copiar código Pix".',
  'Abra o app do seu banco e entre na área Pix.',
  'Escolha "Pix Copia e Cola" e cole o código.',
  'Confira o valor e confirme o pagamento.',
  'Em outro aparelho, aponte a câmera do app do banco para o QR Code.',
];

const untilText = (iso: string) => {
  const part = (o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...o });
  return `${part({ hour: '2-digit', minute: '2-digit' })} de ${part({ day: '2-digit', month: '2-digit' })}`;
};

/** Só o Pix do pedido em aberto. Rastreio e próximos passos ficam na página de obrigado, que abre quando o pagamento entra. */
function Pagamento() {
  const orderId = useSearchParams().get('order') || '';
  const { order, state, load, retry } = useOrder(orderId);
  const r = useRouter();
  const [copied, setCopied] = useState('');
  const [making, setMaking] = useState(false);
  const [error, setError] = useState('');

  const waiting = order?.status === 'pix_pending' && order.method === 'pix';
  useEffect(() => {
    if (order && !waiting) r.replace(`/obrigado?order=${encodeURIComponent(order.id)}`);
  }, [order, waiting, r]);

  // 1 Pix gerado = 1 compra: o Purchase sai aqui, na página do Pix, quando o código aparece. Uma vez por pedido.
  const hasPix = waiting && !!order?.pixCode;
  useEffect(() => {
    if (hasPix && order) void onPixGenerated({ id: order.id, total: order.total, units: order.units });
  }, [hasPix]); // eslint-disable-line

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

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(''), 2000);
    } catch {}
  }

  if (state === 'loading') return <Waiting text="Abrindo seu Pix…" />;
  if (state !== 'ok' || !order) return <OrderProblem state={state} retry={retry} />;
  if (!waiting) return <Waiting text="Abrindo seu pedido…" />;

  return (
    <main className="bg-[#f5f5f5] min-h-[100svh] pb-10">
      <section className="bg-brand text-white px-5 py-6 text-center">
        <div className="mx-auto w-12 h-12 rounded-full bg-white/20 flex items-center justify-center"><I.Box className="w-7 h-7" /></div>
        <h1 className="text-[19px] font-extrabold mt-2">Falta só o pagamento!</h1>
        <p className="text-[13px] text-white/85 mt-0.5">Pague o Pix para liberarmos o envio.</p>
      </section>

      <section className="bg-white mx-3 -mt-3 rounded-xl p-4 shadow-sm relative">
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
          <span className="text-ink-soft">Pedido</span>
          <button onClick={() => copy(order.id, 'id')} className="font-bold text-ink flex items-center gap-1.5">
            {order.id} <span className="text-[11px] font-normal text-brand">{copied === 'id' ? 'copiado' : 'copiar'}</span>
          </button>
        </div>
        <div className="flex items-center justify-between text-sm mt-2">
          <span className="text-ink-soft">{order.units} {order.units === 1 ? 'item' : 'itens'} · Pix</span>
          <span className="font-extrabold text-brand text-[17px]">{brl(order.total)}</span>
        </div>
      </section>

      <section className="bg-white mx-3 mt-2.5 rounded-xl p-4">
        {order.pixCode ? (
          <>
            <div className="font-bold text-sm flex items-center gap-1.5"><I.Pix className="w-4 h-4" /> Pague com Pix</div>
            {order.pixQr && <img src={order.pixQr} alt="QR Code do Pix" width={200} height={200} className="mx-auto mt-3 w-[200px] h-[200px]" />}
            <div className="mt-3 text-[11px] break-all bg-gray-50 border rounded p-2 font-mono max-h-24 overflow-y-auto">{order.pixCode}</div>
            {order.payee && (
              <div className="mt-3 rounded bg-gray-50 border px-3 py-2.5 text-[12px] text-ink-soft leading-snug">
                Recebedor: <strong className="text-ink break-words">{order.payee}</strong>
                <span className="block mt-0.5">Este é o nome que aparece no app do seu banco ao confirmar o Pix.</span>
              </div>
            )}
            <button onClick={() => copy(order.pixCode!, 'pix')} className="mt-3 w-full bg-brand text-white font-bold py-2.5 rounded">{copied === 'pix' ? 'Código copiado!' : 'Copiar código Pix'}</button>
            <p className="text-[11px] text-ink-faint mt-2 text-center">O código vale {order.pixUntil ? `até ${untilText(order.pixUntil)}` : 'por 24 horas'}. Esta página atualiza sozinha quando o pagamento for confirmado.</p>
          </>
        ) : order.canMakePix ? (
          <>
            <div className="font-bold text-sm flex items-center gap-1.5"><I.Pix className="w-4 h-4" /> Pague com Pix</div>
            <p className="text-[13px] text-ink-soft mt-1 leading-snug">Toque no botão para gerar o código.</p>
            {error && <div role="alert" className="text-[12px] text-brand bg-brand/10 rounded px-2.5 py-1.5 mt-2">{error}</div>}
            <button onClick={makePix} disabled={making} className="mt-3 w-full bg-brand text-white font-bold py-2.5 rounded disabled:opacity-60">{making ? 'Gerando…' : 'Gerar código Pix'}</button>
          </>
        ) : (
          <>
            <div className="font-bold text-sm">Pagamento pendente</div>
            <p className="text-[13px] text-ink-soft mt-1 leading-snug">O código Pix não pôde ser gerado agora. Nenhum valor foi cobrado. Fale com o suporte e informe o número do pedido.</p>
            <Link href="/suporte" className="mt-3 block text-center bg-brand text-white font-bold py-2.5 rounded">Falar com o suporte</Link>
          </>
        )}
      </section>

      {order.pixCode && (
        <section className="bg-white mx-3 mt-2.5 rounded-xl p-4 text-[13px] text-ink-soft leading-snug">
          <div className="font-bold text-sm text-ink mb-1">Como pagar</div>
          <ol className="list-decimal pl-4 space-y-1">{STEPS.map((step) => <li key={step}>{step}</li>)}</ol>
        </section>
      )}
    </main>
  );
}
