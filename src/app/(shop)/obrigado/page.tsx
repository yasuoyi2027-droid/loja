'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, Suspense } from 'react';
import { ShopLink as Link } from '@/components/ShopLink';
import { TopBar } from '@/components/TopBar';
import { brl } from '@/lib/pricing';
import { trackPurchase } from '@/lib/pixel';
import { I } from '@/components/icons';
import { useShop } from '@/components/ShopContext';
import { OrderProblem, Waiting } from '@/components/OrderProblem';
import { useOrder } from '@/lib/use-order';

export default function ObrigadoPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-ink-soft">Carregando…</div>}>
      <ObrigadoInner />
    </Suspense>
  );
}

function ObrigadoInner() {
  const { carrierName } = useShop();
  const orderId = useSearchParams().get('order') || '';
  const { order, state, retry } = useOrder(orderId);
  const r = useRouter();
  const [copied, setCopied] = useState('');

  // Pix em aberto é na tela de pagamento; aqui só entra pedido pago, cancelado ou em análise
  const toPay = order?.status === 'pix_pending' && order.method === 'pix';
  useEffect(() => {
    if (toPay) r.replace(`/pagamento?order=${encodeURIComponent(orderId)}`);
  }, [toPay, orderId, r]);

  // Purchase aqui só no cartão (pagamento aprovado). No Pix a compra já contou quando o código foi gerado.
  useEffect(() => {
    if (!order || order.method === 'pix' || !['paid', 'shipped', 'delivered'].includes(order.status)) return;
    trackPurchase({ id: order.id, total: order.total, units: order.units });
  }, [order?.status]); // eslint-disable-line

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(''), 2000);
    } catch {}
  }

  if (state === 'loading') {
    return (<><TopBar /><main className="p-10 text-center text-ink-faint text-sm">Carregando seu pedido…</main></>);
  }

  if (state !== 'ok' || !order) return <><TopBar /><OrderProblem state={state} retry={retry} /></>;
  if (toPay) return <Waiting text="Abrindo seu Pix…" />;

  const paid = order.status !== 'pix_pending' && order.status !== 'canceled';

  return (
    <>
      <TopBar />
      <main className="bg-[#f5f5f5] min-h-[100svh] pb-10">
        <section className={`${paid ? 'bg-emerald-600' : 'bg-brand'} text-white px-5 py-6 text-center`}>
          <div className="mx-auto w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
            {paid ? <I.Shield className="w-7 h-7" /> : <I.Box className="w-7 h-7" />}
          </div>
          <h1 className="text-[19px] font-extrabold mt-2">{paid ? 'Pagamento confirmado!' : order.status === 'canceled' ? 'Pedido cancelado' : 'Pedido recebido!'}</h1>
          <p className="text-[13px] text-white/85 mt-0.5">
            {paid ? 'Já estamos preparando o envio.' : order.status === 'canceled' ? 'Se precisar de ajuda, fale com o suporte.' : order.review ? 'O pagamento está em análise.' : 'Falta só o pagamento para liberarmos o envio.'}
          </p>
        </section>

        <section className="bg-white mx-3 -mt-3 rounded-xl p-4 shadow-sm relative">
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-soft">Número do pedido</span>
            <button onClick={() => copy(order.id, 'id')} className="font-bold text-ink flex items-center gap-1.5">
              {order.id} <span className="text-[11px] font-normal text-brand">{copied === 'id' ? 'copiado' : 'copiar'}</span>
            </button>
          </div>
          <div className="flex items-center justify-between text-sm mt-2">
            <span className="text-ink-soft">{order.units} {order.units === 1 ? 'item' : 'itens'} · {order.method === 'pix' ? 'Pix' : 'Cartão de crédito'}</span>
            <span className="font-extrabold text-brand text-[17px]">{brl(order.total)}</span>
          </div>
          {order.trackingCode && paid && (
            <div className="mt-3 pt-3 border-t flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[12px] text-ink-soft">Código de rastreio · {carrierName}</div>
                <button onClick={() => copy(order.trackingCode!, 'track')} className="font-mono font-bold text-[16px] text-ink flex items-center gap-1.5">
                  {order.trackingCode} <span className="font-sans text-[11px] font-normal text-brand">{copied === 'track' ? 'copiado' : 'copiar'}</span>
                </button>
              </div>
              <Link href={`/transportadora/rastreio/${encodeURIComponent(order.trackingCode)}`} className="shrink-0 bg-[#071a35] text-white text-[13px] font-bold px-3.5 py-2 rounded-lg">Acompanhar</Link>
            </div>
          )}
        </section>

        {!paid && order.status !== 'canceled' && (
          <section className="bg-white mx-3 mt-2.5 rounded-xl p-4">
            {order.review ? (
              <>
                <div className="font-bold text-sm">Pagamento em análise</div>
                <p className="text-[13px] text-ink-soft mt-1 leading-snug">Enviamos o pagamento ao banco e estamos esperando a resposta. Não faça outro pedido: esta página atualiza sozinha quando houver confirmação.</p>
              </>
            ) : (
              <>
                <div className="font-bold text-sm">Pagamento pendente</div>
                <p className="text-[13px] text-ink-soft mt-1 leading-snug">
                  Seu pedido foi registrado, mas a cobrança {order.method === 'pix' ? 'Pix' : 'no cartão'} ainda não pôde ser gerada.
                  Nenhum valor foi cobrado. Fale com o suporte informando o número do pedido para receber as instruções de pagamento.
                </p>
                <Link href="/suporte" className="mt-3 block text-center bg-brand text-white font-bold py-2.5 rounded">Falar com o suporte</Link>
              </>
            )}
          </section>
        )}

        {paid && (
        <section className="bg-white mx-3 mt-2.5 rounded-xl p-4 text-[13px] text-ink-soft leading-snug">
          <div className="font-bold text-sm text-ink mb-1">Próximos passos</div>
          <ol className="list-decimal pl-4 space-y-1">
            <li>Envio da encomenda{order.delivery ? ` (${order.delivery.name})` : ''}. Seu código de rastreio já está ativo e também vai por e-mail.</li>
            <li>{order.delivery ? `${order.delivery.text}.` : 'Entrega no seu endereço.'} Acompanhe pelo código de rastreio.</li>
          </ol>
        </section>
        )}

        {paid && (
        <div className="mx-3 mt-4 grid grid-cols-2 gap-2 text-sm">
          <Link href={`/transportadora/rastreio/${encodeURIComponent(order.trackingCode || order.id)}`} className="border border-brand text-brand font-bold py-2.5 rounded text-center bg-white">Rastrear pedido</Link>
          <Link href="/" className="bg-brand text-white font-bold py-2.5 rounded text-center">Voltar à loja</Link>
        </div>
        )}
      </main>
    </>
  );
}
