'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, Suspense } from 'react';
import { ShopLink as Link } from '@/components/ShopLink';
import { TopBar } from '@/components/TopBar';
import { brl } from '@/lib/pricing';
import { trackPurchase } from '@/lib/pixel';
import { I } from '@/components/icons';
import { useShop } from '@/components/ShopContext';

type OrderInfo = { id: string; status: string; method: 'pix' | 'card'; total: number; units: number; pixCode: string | null; pixQr: string | null; canMakePix: boolean; review: boolean; trackingCode: string | null; delivery: { name: string; text: string } | null };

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
  const [order, setOrder] = useState<OrderInfo | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'notfound' | 'error'>('loading');
  const [copied, setCopied] = useState('');
  const [making, setMaking] = useState(false);
  const [pixError, setPixError] = useState('');

  async function makePix() {
    if (making) return;
    setMaking(true);
    setPixError('');
    try {
      const j = await (await fetch(`/api/pedido/${encodeURIComponent(orderId)}/pix`, { method: 'POST' })).json();
      if (!j.ok) setPixError(j.error || 'Não foi possível gerar o Pix agora.');
      await load();
    } catch {
      setPixError('Sem conexão. Verifique sua internet e tente de novo.');
    } finally {
      setMaking(false);
    }
  }

  async function load() {
    if (!orderId) return setState('notfound');
    try {
      const res = await fetch(`/api/pedido/${encodeURIComponent(orderId)}`, { cache: 'no-store' });
      if (res.status === 404) return setState('notfound');
      const j = await res.json();
      if (!j.ok) return setState('error');
      setOrder(j);
      setState('ok');
    } catch {
      setState('error');
    }
  }

  useEffect(() => {
    load();
  }, [orderId]); // eslint-disable-line

  // enquanto o pagamento estiver pendente, confere de tempos em tempos se o gateway confirmou
  useEffect(() => {
    if (order?.status !== 'pix_pending') return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [order?.status]); // eslint-disable-line

  // Purchase: só com o pagamento confirmado, com o valor real, uma única vez por pedido
  useEffect(() => {
    if (!order || !['paid', 'shipped', 'delivered'].includes(order.status)) return;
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

  if (state !== 'ok' || !order) {
    return (
      <>
        <TopBar />
        <main className="p-6 text-center min-h-[70vh] flex flex-col items-center justify-center">
          <div className="font-bold text-ink">{state === 'notfound' ? 'Pedido não encontrado' : 'Não foi possível carregar o pedido'}</div>
          <p className="text-sm text-ink-soft mt-1">
            {state === 'notfound' ? 'Confira o link ou fale com o suporte.' : 'Verifique sua conexão e tente de novo.'}
          </p>
          <div className="mt-5 flex gap-2">
            {state === 'error' && <button onClick={() => { setState('loading'); load(); }} className="bg-brand text-white font-bold px-5 py-2.5 rounded">Tentar novamente</button>}
            <Link href="/suporte" className="border border-brand text-brand font-bold px-5 py-2.5 rounded">Suporte</Link>
          </div>
        </main>
      </>
    );
  }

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
          {order.trackingCode && order.status !== 'canceled' && (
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
            {order.method === 'pix' && order.pixCode ? (
              <>
                <div className="font-bold text-sm flex items-center gap-1.5"><I.Pix className="w-4 h-4" /> Pague com Pix</div>
                <p className="text-xs text-ink-soft mt-1">No app do seu banco, escolha Pix → Copia e Cola e cole o código. Em outro aparelho, aponte a câmera para o QR Code.</p>
                {order.pixQr && <img src={order.pixQr} alt="QR Code do Pix" width={200} height={200} className="mx-auto mt-3 w-[200px] h-[200px]" />}
                <div className="mt-3 text-[11px] break-all bg-gray-50 border rounded p-2 font-mono max-h-24 overflow-y-auto">{order.pixCode}</div>
                <button onClick={() => copy(order.pixCode!, 'pix')} className="mt-3 w-full bg-brand text-white font-bold py-2.5 rounded">
                  {copied === 'pix' ? 'Código copiado!' : 'Copiar código Pix'}
                </button>
                <p className="text-[11px] text-ink-faint mt-2 text-center">O código vale por 24 horas. Esta página atualiza sozinha quando o pagamento for confirmado.</p>
              </>
            ) : order.canMakePix ? (
              <>
                <div className="font-bold text-sm flex items-center gap-1.5"><I.Pix className="w-4 h-4" /> Pague com Pix</div>
                <p className="text-[13px] text-ink-soft mt-1 leading-snug">Este pedido está sem um código Pix válido. Toque no botão para gerar.</p>
                {pixError && <div role="alert" className="text-[12px] text-brand bg-brand/10 rounded px-2.5 py-1.5 mt-2">{pixError}</div>}
                <button onClick={makePix} disabled={making} className="mt-3 w-full bg-brand text-white font-bold py-2.5 rounded disabled:opacity-60">{making ? 'Gerando…' : 'Gerar código Pix'}</button>
              </>
            ) : order.review ? (
              <>
                <div className="font-bold text-sm">Pagamento em análise</div>
                <p className="text-[13px] text-ink-soft mt-1 leading-snug">Enviamos o pagamento ao banco e estamos esperando a resposta. Não faça outro pedido: esta página atualiza sozinha quando houver confirmação.</p>
              </>
            ) : (
              <>
                <div className="font-bold text-sm">Pagamento pendente</div>
                <p className="text-[13px] text-ink-soft mt-1 leading-snug">
                  Seu pedido foi registrado, mas a cobrança {order.method === 'pix' ? 'Pix' : 'no cartão'} ainda não pôde ser gerada automaticamente.
                  Nenhum valor foi cobrado. Fale com o suporte informando o número do pedido para receber as instruções de pagamento.
                </p>
                <Link href="/suporte" className="mt-3 block text-center bg-brand text-white font-bold py-2.5 rounded">Falar com o suporte</Link>
              </>
            )}
          </section>
        )}

        <section className="bg-white mx-3 mt-2.5 rounded-xl p-4 text-[13px] text-ink-soft leading-snug">
          <div className="font-bold text-sm text-ink mb-1">Próximos passos</div>
          <ol className="list-decimal pl-4 space-y-1">
            <li>Confirmação do pagamento.</li>
            <li>Envio da encomenda{order.delivery ? ` (${order.delivery.name})` : ''}. Seu código de rastreio já está ativo e também vai por e-mail.</li>
            <li>{order.delivery ? `${order.delivery.text}.` : 'Entrega no seu endereço.'} Acompanhe pelo código de rastreio.</li>
          </ol>
        </section>

        <div className="mx-3 mt-4 grid grid-cols-2 gap-2 text-sm">
          <Link href={`/transportadora/rastreio/${encodeURIComponent(order.trackingCode || order.id)}`} className="border border-brand text-brand font-bold py-2.5 rounded text-center bg-white">Rastrear pedido</Link>
          <Link href="/" className="bg-brand text-white font-bold py-2.5 rounded text-center">Voltar à loja</Link>
        </div>
      </main>
    </>
  );
}
