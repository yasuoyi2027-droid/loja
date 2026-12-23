'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  BadgeCheck, Ban, Copy, CreditCard, Download, History, Mail, MapPin, MessageCircle, Package, PackageCheck, QrCode, RefreshCw, Route, Search,
  SearchX, ShoppingBag, StickyNote, Truck, Undo2, User, X, type LucideIcon,
} from 'lucide-react';
import { api, Avatar, Badge, Btn, EmptyState, Loading, PageHeader, Segmented, Select, cardBase, cx, inputCls, money, useToast } from '@/components/admin/ui';
import { AutoShip, type AutoShipCfg } from '@/components/admin/AutoShip';
import { ORDER_STATUSES, STATUS_LABEL, STATUS_TONE, fmtDateTime, type OrderStatus } from '@/lib/tracking';
import { KIND_LABEL, RETURN_LABEL } from '@/lib/returns';
import type { Order } from '@/lib/db';

const EMAIL_MSG: Record<string, string> = {
  sent: 'E-mail enviado ao cliente.',
  'not-configured': 'E-mail NÃO enviado: configure o Resend em E-mails.',
  failed: 'E-mail NÃO enviado: o Resend recusou. Veja a tela E-mails.',
  disabled: 'E-mail desativado para este status.',
  'no-recipient': 'Pedido sem e-mail do cliente.',
};

type Tab = OrderStatus | 'all';
const digits = (s: string) => (s || '').replace(/\D/g, '');
// busca sem diferenciar maiúsculas nem acentos ("joao" encontra "João")
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fmtPhone = (p: string) => { const d = digits(p); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : p; };
const units = (o: Order) => o.items.reduce((n, i) => n + i.qty, 0);
const shortDate = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function exportCsv(list: Order[]) {
  // células que começam com = + - @ viram texto, para o Excel não executar como fórmula
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const head = ['Pedido', 'Data', 'Status', 'Cliente', 'E-mail', 'Telefone', 'CPF', 'Cidade', 'UF', 'CEP', 'Itens', 'Pagamento', 'Frete', 'Entrega', 'Entregar até', 'Total', 'Rastreio'];
  const rows = list.map((o) => [
    o.id, fmtDateTime(o.createdAt), STATUS_LABEL[o.status], o.customer.name, o.customer.email, fmtPhone(o.customer.phone), o.customer.cpf ?? '',
    o.address.city, o.address.state, o.address.cep, o.items.map((i) => `${i.qty}x ${i.variant}`).join(' | '),
    o.payment.method === 'pix' ? 'Pix' : 'Cartão', o.freight.toFixed(2).replace('.', ','), o.delivery?.name ?? '', o.delivery?.until.split('-').reverse().join('/') ?? '', o.total.toFixed(2).replace('.', ','), o.trackingCode ?? '',
  ]);
  const csv = '﻿' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `pedidos-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function PedidosPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Pedidos />
    </Suspense>
  );
}

function Pedidos() {
  const sp = useSearchParams();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [ship, setShip] = useState<AutoShipCfg>({ autoShip: false, autoShipHour: 18 });
  const [error, setError] = useState('');
  const [q, setQ] = useState(sp.get('q') || '');
  const [tab, setTab] = useState<Tab>((sp.get('status') as OrderStatus) || 'all');
  const [openId, setOpenId] = useState<string | null>(sp.get('q'));
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();

  async function load() {
    setError('');
    setRefreshing(true);
    const j = await api('/api/admin/orders');
    setRefreshing(false);
    if (!j.ok) return setError(j.error || 'Não foi possível carregar os pedidos.');
    setOrders(j.orders);
    if (j.autoShip) setShip(j.autoShip);
  }
  useEffect(() => { load(); }, []);

  // links vindos do painel ou da busca rápida (?q= / ?status=)
  const spQ = sp.get('q');
  const spStatus = sp.get('status');
  useEffect(() => {
    if (spQ !== null) { setQ(spQ); setTab('all'); setOpenId(spQ); }
    if (spStatus && (ORDER_STATUSES as string[]).includes(spStatus)) { setTab(spStatus as OrderStatus); if (spQ === null) setQ(''); }
  }, [spQ, spStatus]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: orders?.length ?? 0 };
    ORDER_STATUSES.forEach((s) => (c[s] = orders?.filter((o) => o.status === s).length ?? 0));
    return c;
  }, [orders]);

  const list = useMemo(() => {
    const term = norm(q.trim());
    const termDigits = digits(term);
    return (orders ?? []).filter((o) => {
      if (tab !== 'all' && o.status !== tab) return false;
      if (!term) return true;
      return [o.id, o.customer.name, o.customer.email, o.customer.phone, o.customer.cpf, o.trackingCode, o.address.city]
        .some((v) => norm(v || '').includes(term)) || (termDigits.length >= 4 && termDigits.length === term.replace(/[\s()+-]/g, '').length && digits(o.customer.phone).includes(termDigits));
    });
  }, [orders, q, tab]);

  const open = orders?.find((o) => o.id === openId) ?? null;

  async function update(id: string, body: Record<string, unknown>, okMsg: string) {
    setBusy(true);
    const j = await api('/api/admin/orders', { id, ...body });
    setBusy(false);
    if (!j.ok) return toast.show(j.error || 'Não foi possível salvar.', 'error');
    setOrders((os) => (os ?? []).map((o) => (o.id === id ? j.order : o)));
    const mail = EMAIL_MSG[j.email as string];
    toast.show(mail ? `${okMsg} ${mail}` : okMsg, mail && j.email !== 'sent' && j.email !== 'disabled' ? 'error' : 'ok');
  }

  function changeStatus(o: Order, status: OrderStatus) {
    if (status === o.status) return;
    const warn =
      status === 'canceled' ? `Cancelar o pedido ${o.id}?`
      : status === 'paid' && o.status === 'pix_pending' ? `Marcar ${o.id} como PAGO manualmente? Faça isso só se confirmou o recebimento de ${money(o.total)}. O cliente será avisado por e-mail.`
      : status === 'delivered' ? `Confirmar que o pedido ${o.id} foi ENTREGUE ao cliente?`
      : ['paid', 'shipped', 'delivered'].includes(o.status) && status === 'pix_pending' ? `Voltar ${o.id} para "aguardando pagamento"?`
      : o.status === 'shipped' && status === 'paid' ? `Voltar ${o.id} para "pago"? A postagem sai do rastreio e o envio automático fica pausado neste pedido.`
      : '';
    if (warn && !window.confirm(warn)) return;
    update(o.id, { status }, `Status: ${STATUS_LABEL[status]}.`);
  }

  if (!orders) return <Loading error={error} retry={load} />;

  return (
    <div>
      <PageHeader icon={ShoppingBag} title="Pedidos" desc="Clique em um pedido para ver cliente, endereço e itens, confirmar pagamento e informar o rastreio.">
        <Btn variant="outline" icon={Download} disabled={list.length === 0} onClick={() => exportCsv(list)}>Exportar CSV</Btn>
        <Btn variant="outline" icon={RefreshCw} busy={refreshing} onClick={load}>Atualizar</Btn>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={(['all', ...ORDER_STATUSES] as Tab[]).map((s) => ({ value: s, label: s === 'all' ? 'Todos' : STATUS_LABEL[s], count: counts[s] }))}
        />
        <label className="relative ml-auto w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Nome, pedido, e-mail, telefone, rastreio…" aria-label="Buscar pedidos" className={cx(inputCls, 'pl-9')} />
        </label>
      </div>

      {/* a lista ocupa a largura toda até abrir um pedido; as colunas dependem do espaço da lista, não da tela */}
      <div className={cx('grid grid-cols-1 gap-4 items-start', open && 'lg:grid-cols-[minmax(0,1fr)_400px]')}>
        <div className={cx(cardBase, 'overflow-hidden [container-type:inline-size]')}>
          {list.length === 0 ? (
            orders.length === 0 ? (
              <EmptyState icon={ShoppingBag} title="Nenhum pedido ainda" desc="Os pedidos aparecem aqui assim que um cliente finalizar a compra na loja." />
            ) : (
              <EmptyState icon={SearchX} title="Nenhum pedido com esse filtro" desc="Tente outro termo ou limpe os filtros.">
                <Btn small variant="outline" onClick={() => { setQ(''); setTab('all'); }}>Limpar filtros</Btn>
              </EmptyState>
            )
          ) : (
            <>
              <div className="hidden roomy:grid grid-cols-[minmax(0,1fr)_104px_84px_184px_104px] gap-3 px-5 h-10 items-center bg-slate-50 border-b border-slate-200/80 text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">
                <span>Cliente</span><span>Data</span><span>Pagamento</span><span>Status</span><span className="text-right">Total</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {list.map((o) => {
                  const active = openId === o.id;
                  return (
                    <li key={o.id}>
                      <button
                        onClick={() => setOpenId(o.id)}
                        aria-current={active}
                        className={cx('relative w-full text-left px-4 roomy:px-5 py-3 roomy:grid roomy:grid-cols-[minmax(0,1fr)_104px_84px_184px_104px] roomy:gap-3 roomy:items-center flex items-center gap-3 transition',
                          active ? 'bg-orange-50/70' : 'hover:bg-slate-50')}
                      >
                        {active && <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-brand" />}
                        <span className="flex items-center gap-3 min-w-0 flex-1">
                          <Avatar name={o.customer.name} />
                          <span className="min-w-0">
                            <span className="block text-[14px] font-medium text-slate-900 truncate">{o.customer.name || 'Cliente'}</span>
                            <span className="block text-[12px] text-slate-500 truncate">
                              <span className="font-mono">{o.id}</span>
                              <span className="roomy:hidden"> · {shortDate(o.createdAt)}</span>
                            </span>
                            <span className="roomy:hidden mt-1 inline-block"><Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge></span>
                          </span>
                        </span>
                        <span className="hidden roomy:block text-[13px] text-slate-600 tabular-nums">{shortDate(o.createdAt)}</span>
                        <span className="hidden roomy:flex items-center gap-1.5 text-[13px] text-slate-600">
                          {o.payment.method === 'pix' ? <QrCode className="w-4 h-4 text-slate-400" /> : <CreditCard className="w-4 h-4 text-slate-400" />}
                          {o.payment.method === 'pix' ? 'Pix' : 'Cartão'}
                        </span>
                        <span className="hidden roomy:block"><Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge></span>
                        <span className="text-[14px] font-semibold text-slate-900 text-right tabular-nums shrink-0">{money(o.total)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="px-5 h-10 flex items-center border-t border-slate-100 text-[12.5px] text-slate-500">
                {list.length} {list.length === 1 ? 'pedido' : 'pedidos'} · {money(list.reduce((s, o) => s + o.total, 0))}
              </div>
            </>
          )}
        </div>

        {/* detalhe: painel lateral no desktop, tela cheia no celular */}
        <aside className={cx(open ? 'fixed inset-0 z-40 bg-white overflow-y-auto lg:static lg:z-auto lg:overflow-visible lg:bg-transparent' : 'hidden', 'lg:sticky lg:top-24')}>
          <div className={cx('lg:bg-white lg:border lg:border-slate-200/80 lg:rounded-2xl lg:shadow-[0_1px_2px_rgba(15,23,42,0.04)]')}>
            {open && (
              <Detail
                key={open.id + open.status + (open.trackingCode || '')}
                o={open} ship={ship} busy={busy} onStatus={changeStatus} onClose={() => setOpenId(null)}
                onHold={(hold) => update(open.id, { holdShip: hold }, hold ? 'Envio automático pausado neste pedido.' : 'Envio automático ligado de novo.')}
                onTracking={(code) => update(open.id, { trackingCode: code }, code ? 'Código de rastreio salvo.' : 'Código removido.')}
                onCopy={(t) => { navigator.clipboard.writeText(t).then(() => toast.show('Copiado.'), () => toast.show('Não foi possível copiar.', 'error')); }}
              />
            )}
          </div>
        </aside>
      </div>
      {toast.node}
    </div>
  );
}

function Detail({ o, ship, busy, onStatus, onHold, onTracking, onCopy, onClose }: {
  o: Order; ship: AutoShipCfg; busy: boolean; onStatus: (o: Order, s: OrderStatus) => void; onHold: (hold: boolean) => void; onTracking: (code: string) => void; onCopy: (t: string) => void; onClose: () => void;
}) {
  const [code, setCode] = useState(o.trackingCode || '');
  const a = o.address;
  const addressText = `${o.customer.name}\n${a.street}, ${a.number}${a.complement ? ' - ' + a.complement : ''}\n${a.neighborhood ? a.neighborhood + ' - ' : ''}${a.city}/${a.state}\nCEP ${a.cep}${a.extra ? '\nRef.: ' + a.extra : ''}\nTel.: ${fmtPhone(o.customer.phone)}`;
  const wa = digits(o.customer.phone);
  const events = [{ id: 'created', date: o.createdAt, status: 'Pedido recebido' }, ...(o.events ?? [])].sort((x, y) => new Date(y.date).getTime() - new Date(x.date).getTime());

  return (
    <div className="text-[13.5px]">
      <div className="flex items-start gap-3 p-5 border-b border-slate-100">
        <Avatar name={o.customer.name} size={44} />
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-semibold text-slate-900 truncate">{o.customer.name}</div>
          <button onClick={() => onCopy(o.id)} title="Copiar número do pedido" className="group flex items-center gap-1.5 text-[12px] font-mono text-slate-500 hover:text-slate-900">
            {o.id} <Copy className="w-3 h-3 opacity-60 group-hover:opacity-100" />
          </button>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge>
            <span className="text-[12px] text-slate-500">{fmtDateTime(o.createdAt)}</span>
          </div>
        </div>
        <button onClick={onClose} aria-label="Fechar detalhes" className="w-9 h-9 -mr-2 -mt-1 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center shrink-0">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* próxima ação do pedido */}
      <div className="p-5 border-b border-slate-100 space-y-3">
        {o.status === 'pix_pending' && (
          <div className="flex flex-wrap gap-2">
            <Btn icon={BadgeCheck} busy={busy} onClick={() => onStatus(o, 'paid')}>Confirmar pagamento</Btn>
            <Btn variant="danger" icon={Ban} disabled={busy} onClick={() => onStatus(o, 'canceled')}>Cancelar</Btn>
          </div>
        )}
        {o.status === 'paid' && (
          <div className="space-y-2.5">
            <Btn icon={Truck} busy={busy} onClick={() => onStatus(o, 'shipped')}>Marcar como enviado</Btn>
            <AutoShip o={o} cfg={ship} busy={busy} onHold={onHold} />
          </div>
        )}
        {o.status === 'shipped' && <Btn icon={PackageCheck} busy={busy} onClick={() => onStatus(o, 'delivered')}>Marcar como entregue</Btn>}

        <div>
          <span className="block text-[13px] font-medium text-slate-700 mb-1.5">Código de rastreio</span>
          <div className="flex gap-2">
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Ex.: RN0000000000" aria-label="Código de rastreio" className={cx(inputCls, 'flex-1 min-w-0 font-mono text-[13px]')} />
            <Btn variant="outline" busy={busy} disabled={code.trim() === (o.trackingCode || '')} onClick={() => onTracking(code.trim())}>Salvar</Btn>
          </div>
          <p className="text-[12px] text-slate-500 mt-1.5">Gerado automaticamente quando o cliente faz o pedido.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
            <Link href={`/admin/rastreio?id=${o.id}`} className="inline-flex items-center gap-1.5 text-[13px] text-brand font-semibold hover:underline">
              <Route className="w-3.5 h-3.5" /> Lançar movimentações
            </Link>
            <a href={`/transportadora/rastreio/${encodeURIComponent(o.trackingCode || o.id)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-brand font-semibold hover:underline">
              <Truck className="w-3.5 h-3.5" /> Ver no site da transportadora
            </a>
          </div>
        </div>

        <Select label="Alterar status manualmente" value={o.status} disabled={busy} onChange={(v) => onStatus(o, v as OrderStatus)}>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </Select>
      </div>

      <Block icon={User} title="Cliente">
        <div className="text-slate-700 break-all">{o.customer.email || <span className="text-rose-600">sem e-mail</span>}</div>
        <div className="text-slate-700">{fmtPhone(o.customer.phone)}{o.customer.cpf ? ` · CPF ${o.customer.cpf}` : ''}</div>
        <div className="flex flex-wrap gap-2 mt-2.5">
          {wa.length >= 10 && <Btn small variant="outline" icon={MessageCircle} href={`https://wa.me/55${wa}`} target="_blank">WhatsApp</Btn>}
          {o.customer.email && <Btn small variant="outline" icon={Mail} href={`mailto:${o.customer.email}`}>E-mail</Btn>}
        </div>
      </Block>

      <Block icon={MapPin} title="Entrega" action={<button onClick={() => onCopy(addressText)} className="inline-flex items-center gap-1 text-[12.5px] text-brand font-semibold hover:underline"><Copy className="w-3 h-3" /> Copiar</button>}>
        <div className="text-slate-700 leading-relaxed">
          {a.street}, {a.number}{a.complement ? ` · ${a.complement}` : ''}<br />
          {a.neighborhood ? `${a.neighborhood} — ` : ''}{a.city}/{a.state}<br />
          CEP {a.cep}{a.extra ? <><br />Ref.: {a.extra}</> : null}
        </div>
        {o.delivery && <div className="mt-2 text-slate-900 font-medium">{o.delivery.name} <span className="font-normal text-slate-500">· entregar até {o.delivery.until.split('-').reverse().join('/')}</span></div>}
      </Block>

      <Block icon={Package} title="Itens">
        <div className="space-y-1.5">
          {o.items.map((i) => (
            <div key={i.sku} className="flex justify-between gap-2">
              <span className="text-slate-700">{i.qty}× {i.variant}</span>
              <span className="text-slate-900 tabular-nums">{money(i.price * i.qty)}</span>
            </div>
          ))}
          <div className="flex justify-between gap-2"><span className="text-slate-500">Frete</span><span className="text-slate-900 tabular-nums">{money(o.freight)}</span></div>
          <div className="flex justify-between gap-2 pt-2 mt-1 border-t border-slate-100 font-semibold text-slate-900">
            <span>Total · {o.payment.method === 'pix' ? 'Pix' : 'Cartão'} · {units(o)} un.</span><span className="tabular-nums">{money(o.total)}</span>
          </div>
        </div>
        {o.payment.txHash && (
          <div className="text-[12.5px] text-slate-500 mt-2 break-all">{({ paradise: 'Paradise', fruitfy: 'Fruitfy', atomicfy: 'AtomicfyPag', ironpay: 'IronPay' } as const)[o.payment.gateway ?? 'ironpay']}: <span className="font-mono">{o.payment.txHash}</span> · {{ paid: 'pago', pending: 'aguardando', failed: 'recusado ou vencido', refunded: 'devolvido' }[o.payment.txStatus ?? 'pending']}</div>
        )}
        {o.payment.txError && <div className="text-[12.5px] text-rose-700 mt-2">{o.payment.txError}</div>}
        {o.payment.paidAt && <div className="text-[12.5px] text-emerald-700 mt-2 flex items-center gap-1.5"><BadgeCheck className="w-3.5 h-3.5" /> Pago em {fmtDateTime(o.payment.paidAt)}</div>}
      </Block>

      <Block icon={Undo2} title="Trocas e devoluções" action={<Link href={`/admin/trocas?novo=${o.id}`} className="text-[12.5px] text-brand font-semibold hover:underline">Abrir solicitação</Link>}>
        {(o.returns ?? []).length === 0 ? <div className="text-slate-500">Nenhuma.</div> : (
          <div className="space-y-1.5">
            {o.returns!.map((r) => (
              <Link key={r.id} href={`/admin/trocas?id=${r.id}`} className="flex justify-between gap-2 hover:underline">
                <span className="text-slate-700">{KIND_LABEL[r.kind]}{r.refund ? ` · ${money(r.refund)} devolvidos` : ''}</span>
                <span className="text-slate-500">{RETURN_LABEL[r.status]}</span>
              </Link>
            ))}
          </div>
        )}
      </Block>

      {o.note && <Block icon={StickyNote} title="Mensagem do cliente"><div className="text-slate-700 whitespace-pre-wrap break-words">{o.note}</div></Block>}

      <Block icon={History} title="Histórico" last>
        <ol className="space-y-3">
          {events.map((e, i) => (
            <li key={e.id} className="flex gap-2.5">
              <span className={cx('mt-1.5 w-2 h-2 rounded-full shrink-0', i === 0 ? 'bg-brand ring-4 ring-brand/15' : 'bg-slate-300')} />
              <span className="min-w-0">
                <span className="block text-slate-900">{e.status}</span>
                <span className="block text-[12px] text-slate-500">{fmtDateTime(e.date)}{'location' in e && e.location ? ` · ${e.location}` : ''}</span>
              </span>
            </li>
          ))}
        </ol>
      </Block>
    </div>
  );
}

function Block({ icon: Ico, title, action, children, last }: { icon: LucideIcon; title: string; action?: React.ReactNode; children: React.ReactNode; last?: boolean }) {
  return (
    <div className={cx('p-5', !last && 'border-b border-slate-100')}>
      <div className="flex items-center gap-2 mb-2.5">
        <Ico className="w-4 h-4 text-slate-400" />
        <div className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">{title}</div>
        <div className="ml-auto">{action}</div>
      </div>
      {children}
    </div>
  );
}
