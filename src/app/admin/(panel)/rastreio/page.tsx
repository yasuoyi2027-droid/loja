'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ExternalLink, History, PackageCheck, PackageSearch, Plus, RefreshCw, Route, Search, Truck } from 'lucide-react';
import { api, Avatar, Badge, Btn, Card, EmptyState, Label, Loading, Notice, PageHeader, cx, inputCls, useToast } from '@/components/admin/ui';
import { AutoShip, type AutoShipCfg } from '@/components/admin/AutoShip';
import { STATUS_LABEL, STATUS_TONE, TRACKING_STAGES, deliveryTerm, fmtDateTime } from '@/lib/tracking';
import type { Order } from '@/lib/db';

// valor para <input type="datetime-local"> no fuso do navegador
const localNow = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export default function RastreioAdminPage() {
  return (
    <Suspense fallback={<Loading />}>
      <RastreioAdmin />
    </Suspense>
  );
}

function RastreioAdmin() {
  const sp = useSearchParams();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [maxDays, setMaxDays] = useState(45);
  const [ship, setShip] = useState<AutoShipCfg>({ autoShip: false, autoShipHour: 18 });
  const [error, setError] = useState('');
  const [selId, setSelId] = useState<string | null>(sp.get('id'));
  const [q, setQ] = useState('');
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function load() {
    setError('');
    const j = await api('/api/admin/orders');
    if (!j.ok) return setError(j.error || 'Não foi possível carregar os pedidos.');
    setOrders(j.orders);
    if (j.maxDays) setMaxDays(j.maxDays);
    if (j.autoShip) setShip(j.autoShip);
  }
  useEffect(() => { load(); }, []);

  // pedidos que podem ser enviados: pagos ou já em transporte
  const shippable = useMemo(() => (orders ?? []).filter((o) => ['paid', 'shipped', 'delivered'].includes(o.status)), [orders]);
  const pending = shippable.filter((o) => !o.trackingCode && o.status !== 'delivered');
  const list = useMemo(() => {
    const norm = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const t = norm(q.trim());
    return (orders ?? []).filter((o) => o.status !== 'canceled' && (!t || [o.id, o.customer.name, o.trackingCode].some((v) => norm(v || '').includes(t))));
  }, [orders, q]);
  const sel = orders?.find((o) => o.id === selId) ?? null;

  async function saveBulk() {
    const rows = Object.entries(codes).filter(([, c]) => c.trim()).map(([id, trackingCode]) => ({ id, trackingCode }));
    if (!rows.length) return toast.show('Digite pelo menos um código.', 'error');
    setBusy(true);
    const j = await api('/api/admin/orders', { bulkTracking: rows });
    setBusy(false);
    if (!j.ok) return toast.show(j.error || 'Não foi possível salvar.', 'error');
    setOrders(j.orders);
    setCodes({});
    toast.show(j.saved === rows.length ? `${j.saved} código(s) salvo(s).` : `${j.saved} de ${rows.length} salvos — os demais já estavam em uso em outro pedido.`, j.saved === rows.length ? 'ok' : 'error');
  }

  async function act(body: Record<string, unknown>, okMsg: string) {
    if (!sel) return false;
    setBusy(true);
    const j = await api('/api/admin/orders', { id: sel.id, ...body });
    setBusy(false);
    if (!j.ok) { toast.show(j.error || 'Não foi possível salvar.', 'error'); return false; }
    setOrders((os) => (os ?? []).map((o) => (o.id === sel.id ? j.order : o)));
    const mailFail = j.email === 'not-configured' || j.email === 'failed';
    toast.show(mailFail ? `${okMsg} Atenção: o e-mail ao cliente não foi enviado (veja E-mails).` : j.email === 'sent' ? `${okMsg} Cliente avisado por e-mail.` : okMsg, mailFail ? 'error' : 'ok');
    return true;
  }

  if (!orders) return <Loading error={error} retry={load} />;

  return (
    <div>
      <PageHeader
        icon={Route}
        title="Rastreio"
        desc="O código de rastreio é gerado junto com o pedido. Lance aqui as movimentações: o cliente vê no site da transportadora exatamente o que estiver registrado."
      >
        <Btn variant="outline" icon={RefreshCw} onClick={load}>Atualizar</Btn>
      </PageHeader>

      <Card title={`Pedidos pagos sem código (${pending.length})`} desc="Cole os códigos e salve todos de uma vez." icon={PackageSearch}>
        {pending.length === 0 ? (
          <div className="text-[13.5px] text-slate-500 flex items-center gap-2"><PackageCheck className="w-4 h-4 text-emerald-500" /> Nenhum pedido pago aguardando código.</div>
        ) : (
          <>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {pending.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <Avatar name={o.customer.name} />
                  <div className="flex-1 min-w-[180px]">
                    <div className="text-[14px] font-medium text-slate-900">{o.customer.name}</div>
                    <div className="text-[12px] text-slate-500">{o.id} · {o.address.city}/{o.address.state} · {o.items.map((i) => `${i.qty}× ${i.variant}`).join(', ')}</div>
                  </div>
                  <input
                    value={codes[o.id] ?? ''}
                    onChange={(e) => setCodes((c) => ({ ...c, [o.id]: e.target.value.toUpperCase() }))}
                    placeholder="Código de rastreio"
                    aria-label={`Código de rastreio do pedido ${o.id}`}
                    className={cx(inputCls, 'w-full sm:w-56 font-mono text-[13px]')}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <Btn onClick={saveBulk} busy={busy}>Salvar códigos</Btn>
              <span className="text-[12.5px] text-slate-500">Salvar o código não avisa o cliente. O e-mail sai quando o pedido é marcado como enviado.</span>
            </div>
          </>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)] gap-4 mt-4 items-start">
        <Card title="Pedidos" icon={Truck}>
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Nome, pedido ou código" aria-label="Buscar pedido" className={cx(inputCls, 'pl-9')} />
          </label>
          <ul className="mt-2 max-h-[460px] overflow-y-auto -mx-2">
            {list.length === 0 && <li className="py-6 text-center text-[13.5px] text-slate-500">Nenhum pedido encontrado.</li>}
            {list.map((o) => (
              <li key={o.id}>
                <button onClick={() => setSelId(o.id)} aria-current={selId === o.id} className={cx('w-full text-left px-2 py-2.5 rounded-xl flex items-center gap-3', selId === o.id ? 'bg-orange-50' : 'hover:bg-slate-50')}>
                  <Avatar name={o.customer.name} size={34} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-medium text-slate-900 truncate">{o.customer.name}</span>
                    <span className="block text-[12px] text-slate-500 truncate">{o.trackingCode ? <span className="font-mono">{o.trackingCode}</span> : 'sem código'}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5"><Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge><Term o={o} maxDays={maxDays} /></span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        {!sel ? (
          <Card><EmptyState icon={Route} title="Selecione um pedido" desc="Escolha um pedido na lista para informar o código e lançar as movimentações." /></Card>
        ) : (
          <OrderTracking key={sel.id} o={sel} maxDays={maxDays} ship={ship} busy={busy} act={act} />
        )}
      </div>
      {toast.node}
    </div>
  );
}

/** Dia do prazo das encomendas a caminho. Fica vermelho quando passa. */
function Term({ o, maxDays }: { o: Order; maxDays: number }) {
  const t = o.status === 'shipped' ? deliveryTerm(o.events, maxDays, o.delivery?.until) : null;
  if (!t) return null;
  const near = !t.late && t.total - t.day < Math.min(5, Math.ceil(t.total / 3));
  return <span className={cx('text-[12px] font-medium', t.late ? 'text-rose-700' : near ? 'text-amber-700' : 'text-slate-500')}>{t.late ? 'prazo vencido' : `dia ${t.day} de ${t.total}`}</span>;
}

function OrderTracking({ o, maxDays, ship, busy, act }: { o: Order; maxDays: number; ship: AutoShipCfg; busy: boolean; act: (body: Record<string, unknown>, okMsg: string) => Promise<boolean> }) {
  const [code, setCode] = useState(o.trackingCode || '');
  const [stage, setStage] = useState<string>('');
  const [custom, setCustom] = useState('');
  const [location, setLocation] = useState('');
  const [when, setWhen] = useState(localNow());
  const [notify, setNotify] = useState(true);

  const events = [{ id: 'created', date: o.createdAt, status: 'Pedido recebido', source: 'system' as const, location: undefined as string | undefined }, ...(o.events ?? [])]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const done = new Set(events.map((e) => e.status));
  const canPay = o.status === 'pix_pending';
  const canNotify = o.status === 'paid' || o.status === 'shipped';

  async function add() {
    const status = stage === '__custom' ? custom.trim() : stage;
    // se a data ficou no minuto atual, grava o instante exato (mantém a ordem com eventos automáticos)
    const date = when === localNow() ? new Date() : new Date(when);
    const ok = await act({ addEvent: { status, location, date: date.toISOString() }, notify: notify && canNotify }, 'Movimentação registrada.');
    if (ok) { setStage(''); setCustom(''); setLocation(''); setWhen(localNow()); }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <Avatar name={o.customer.name} size={44} />
        <div className="flex-1 min-w-[200px]">
          <div className="text-[15px] font-semibold text-slate-900">{o.customer.name}</div>
          <div className="text-[12px] text-slate-500"><span className="font-mono">{o.id}</span> · {o.address.city}/{o.address.state}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2"><Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge><Term o={o} maxDays={maxDays} /></div>
        </div>
        <Btn small variant="outline" icon={ExternalLink} href={`/transportadora/rastreio/${encodeURIComponent(o.trackingCode || o.id)}`} target="_blank">Ver como o cliente vê</Btn>
      </div>

      {canPay && <div className="mt-4"><Notice tone="warn">Este pedido ainda não foi pago. Confirme o pagamento em Pedidos antes de enviar.</Notice></div>}

      <div className="mt-4 flex flex-wrap gap-2 items-end">
        <label className="block flex-1 min-w-[200px]">
          <Label>Código de rastreio</Label>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Ex.: RN123456789BR" className={cx(inputCls, 'font-mono text-[13px]')} />
        </label>
        <Btn variant="outline" busy={busy} disabled={code.trim() === (o.trackingCode || '')} onClick={() => act({ trackingCode: code.trim() }, 'Código salvo.')}>Salvar código</Btn>
        {o.status === 'paid' && <Btn icon={Truck} busy={busy} onClick={() => act({ status: 'shipped' }, 'Pedido marcado como enviado.')}>Marcar como enviado</Btn>}
        {o.status === 'shipped' && <Btn icon={PackageCheck} busy={busy} onClick={() => { if (window.confirm('Confirmar que o pedido foi ENTREGUE ao cliente?')) act({ status: 'delivered' }, 'Pedido marcado como entregue.'); }}>Marcar como entregue</Btn>}
      </div>

      <div className="mt-3 empty:hidden"><AutoShip o={o} cfg={ship} busy={busy} onHold={(hold) => act({ holdShip: hold }, hold ? 'Envio automático pausado neste pedido.' : 'Envio automático ligado de novo.')} /></div>

      <div className="mt-6 pt-5 border-t border-slate-100">
        <h3 className="text-[14px] font-semibold text-slate-900 flex items-center gap-2"><Plus className="w-4 h-4 text-slate-400" /> Nova movimentação</h3>
        <div className="mt-3 grid sm:grid-cols-2 gap-3">
          <label className="block sm:col-span-2">
            <Label>Etapa</Label>
            <select value={stage} onChange={(e) => setStage(e.target.value)} className={cx(inputCls, 'cursor-pointer')}>
              <option value="">Escolha a etapa…</option>
              {TRACKING_STAGES.filter((s) => s !== 'Pedido recebido').map((s) => (
                <option key={s} value={s}>{s}{done.has(s) ? ' (já registrada)' : ''}</option>
              ))}
              <option value="__custom">Outra (escrever)</option>
            </select>
          </label>
          {stage === '__custom' && (
            <label className="block sm:col-span-2">
              <Label>Descrição</Label>
              <input value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={120} placeholder="Ex.: Tentativa de entrega — destinatário ausente" className={inputCls} />
            </label>
          )}
          <label className="block">
            <Label hint="opcional">Local</Label>
            <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} placeholder="Ex.: Belo Horizonte/MG" className={inputCls} />
          </label>
          <label className="block">
            <Label>Data e hora</Label>
            <input type="datetime-local" value={when} max={localNow()} onChange={(e) => setWhen(e.target.value)} className={inputCls} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Btn icon={Plus} busy={busy} disabled={!stage || (stage === '__custom' && !custom.trim()) || !when} onClick={add}>Registrar movimentação</Btn>
          {canNotify && (
            <label className="flex items-center gap-2 text-[13.5px] text-slate-700 cursor-pointer">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="w-4 h-4 accent-brand" /> Avisar o cliente por e-mail
            </label>
          )}
        </div>
      </div>

      <div className="mt-6 pt-5 border-t border-slate-100">
        <h3 className="text-[14px] font-semibold text-slate-900 flex items-center gap-2"><History className="w-4 h-4 text-slate-400" /> Histórico ({events.length})</h3>
        <ol className="mt-4 border-l-2 border-slate-200 ml-1.5 pl-5 space-y-4">
          {events.map((e, i) => (
            <li key={e.id} className="relative">
              <span className={`absolute -left-[27px] top-1 w-3 h-3 rounded-full ${i === 0 ? 'bg-brand ring-4 ring-brand/15' : 'bg-slate-300'}`} />
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] font-medium text-slate-900">{e.status}</div>
                  <div className="text-[12px] text-slate-500">
                    {fmtDateTime(e.date)}{e.location ? ` · ${e.location}` : ''} · {e.source === 'manual' ? 'lançado no admin' : 'automático'}
                  </div>
                </div>
                {e.source === 'manual' && (
                  <button disabled={busy} onClick={() => { if (window.confirm(`Remover a movimentação “${e.status}”?`)) act({ removeEvent: e.id }, 'Movimentação removida.'); }} className="text-[12px] text-rose-700 font-semibold">
                    Remover
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}
