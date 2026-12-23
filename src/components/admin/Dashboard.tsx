'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Banknote, ChartNoAxesColumn, Check, CircleCheck, Clock, CreditCard, ListChecks, Package, PackageSearch, Percent, QrCode,
  Receipt, ShoppingBag, Table2, type LucideIcon,
} from 'lucide-react';
import { Avatar, Badge, Card, EmptyState, PageHeader, Segmented, Stat, cardBase, cx, money } from './ui';
import { Funnel } from './Funnel';
import { LiveNow } from './LiveNow';
import type { FunnelData } from '@/lib/visits';
import { ORDER_STATUSES, STATUS_LABEL, STATUS_TONE, type OrderStatus } from '@/lib/tracking';

export type DashOrder = {
  id: string; name: string; createdAt: string; paidAt?: string; status: OrderStatus; total: number; method: 'pix' | 'card'; hasCode: boolean; units: number;
};
export type CheckItem = { ok: boolean; label: string; todo: string; href: string };

type Period = 'today' | 'yesterday' | '7' | '30' | '90';
const HOUR = 3_600_000, DAY = 24 * HOUR;
const TZ = 'America/Sao_Paulo'; // o servidor roda em outro fuso: sem isto o "hoje" dele viraria às 21h
const PAID: OrderStatus[] = ['paid', 'shipped', 'delivered'];
const BAR = '#257de0';

const startOfDay = (d: Date) => Date.parse(`${d.toLocaleDateString('sv-SE', { timeZone: TZ })}T00:00:00-03:00`);
const dayLabel = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: TZ });
const dayLong = (t: number) => {
  const d = new Date(t).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', timeZone: TZ });
  return d.charAt(0).toUpperCase() + d.slice(1);
};
const hourOf = (t: number) => Number(new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', hourCycle: 'h23', timeZone: TZ }).slice(0, 2));
const pct = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : null);

export function Dashboard({ orders, checklist, funnels, since }: { orders: DashOrder[]; checklist: CheckItem[]; funnels: Record<Period, FunnelData>; since: string | null }) {
  const [period, setPeriod] = useState<Period>('today');
  const oneDay = period === 'today' || period === 'yesterday';
  const days = oneDay ? 1 : Number(period);
  const when = period === 'today' ? 'hoje' : period === 'yesterday' ? 'ontem' : `nos últimos ${days} dias`;

  const m = useMemo(() => {
    const now = new Date();
    const today = startOfDay(now);
    const end = period === 'yesterday' ? today : today + DAY;
    const from = end - days * DAY;
    const prevFrom = from - days * DAY;
    // hoje ainda não acabou: compara com ontem até esta mesma hora, e não com o dia inteiro
    const prevEnd = period === 'today' ? now.getTime() - DAY : from;
    const paidTime = (o: DashOrder) => new Date(o.paidAt || o.createdAt).getTime();
    const inRange = (t: number, a: number, b: number) => t >= a && t < b;

    const created = orders.filter((o) => inRange(new Date(o.createdAt).getTime(), from, end));
    const createdPrev = orders.filter((o) => inRange(new Date(o.createdAt).getTime(), prevFrom, prevEnd));
    const paid = orders.filter((o) => PAID.includes(o.status) && inRange(paidTime(o), from, end));
    const paidPrev = orders.filter((o) => PAID.includes(o.status) && inRange(paidTime(o), prevFrom, prevEnd));
    const sum = (l: DashOrder[]) => l.reduce((s, o) => s + o.total, 0);

    const revenue = sum(paid);
    const revenuePrev = sum(paidPrev);
    const createdPaid = created.filter((o) => PAID.includes(o.status)).length;

    const step = oneDay ? HOUR : DAY;
    const series = Array.from({ length: oneDay ? 24 : days }, (_, i) => {
      const t = from + i * step;
      const list = paid.filter((o) => inRange(paidTime(o), t, t + step));
      return { t, value: sum(list), count: list.length };
    });

    return {
      revenue, revenueDelta: pct(revenue, revenuePrev),
      orders: created.length, ordersDelta: pct(created.length, createdPrev.length),
      ticket: paid.length ? revenue / paid.length : 0,
      paidCount: paid.length,
      payRate: created.length ? (createdPaid / created.length) * 100 : null,
      series,
    };
  }, [orders, period, days, oneDay]);

  const byStatus = ORDER_STATUSES.map((s) => {
    const list = orders.filter((o) => o.status === s);
    return { s, count: list.length, value: list.reduce((n, o) => n + o.total, 0) };
  });
  const maxStatus = Math.max(1, orders.length);

  const toShip = orders.filter((o) => o.status === 'paid').length;
  const noCode = orders.filter((o) => (o.status === 'paid' || o.status === 'shipped') && !o.hasCode).length;
  const pending = orders.filter((o) => o.status === 'pix_pending');
  const actions = [
    toShip > 0 && { href: '/admin/pedidos?status=paid', Icon: Package, tone: 'bg-emerald-50 text-emerald-600', title: `${toShip} ${toShip === 1 ? 'pedido pago' : 'pedidos pagos'} para enviar`, desc: 'Poste o produto e informe o código de rastreio.' },
    noCode > 0 && { href: '/admin/rastreio', Icon: PackageSearch, tone: 'bg-blue-50 text-blue-600', title: `${noCode} ${noCode === 1 ? 'pedido' : 'pedidos'} sem código de rastreio`, desc: 'Sem o código o cliente não consegue acompanhar a entrega.' },
    pending.length > 0 && { href: '/admin/pedidos?status=pix_pending', Icon: Clock, tone: 'bg-amber-50 text-amber-600', title: `${pending.length} aguardando pagamento`, desc: `${money(pending.reduce((s, o) => s + o.total, 0))} em aberto. Confirme quando o valor cair.` },
  ].filter(Boolean) as { href: string; Icon: LucideIcon; tone: string; title: string; desc: string }[];

  const done = checklist.filter((c) => c.ok).length;
  const recent = orders.slice(0, 6);
  const periodLabel = oneDay ? when : `últimos ${days} dias`;

  return (
    <div>
      <PageHeader title="Visão geral" desc={`${orders.length} ${orders.length === 1 ? 'pedido' : 'pedidos'} desde o início · ${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ })}`}>
        <Segmented value={period} onChange={setPeriod} options={[{ value: 'today', label: 'Hoje' }, { value: 'yesterday', label: 'Ontem' }, { value: '7', label: '7 dias' }, { value: '30', label: '30 dias' }, { value: '90', label: '90 dias' }]} />
      </PageHeader>

      <LiveNow />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <Stat icon={Banknote} tone="green" label="Receita confirmada" value={money(m.revenue)} delta={m.revenueDelta} sub={`${m.paidCount} ${m.paidCount === 1 ? 'pagamento' : 'pagamentos'} · ${periodLabel}`} />
        <Stat icon={ShoppingBag} tone="blue" label="Pedidos feitos" value={String(m.orders)} delta={m.ordersDelta} sub={periodLabel} />
        <Stat icon={Receipt} tone="violet" label="Ticket médio" value={money(m.ticket)} sub="por pedido pago" />
        <Stat icon={Percent} tone="amber" label="Taxa de pagamento" value={m.payRate === null ? '—' : `${m.payRate.toFixed(0)}%`} sub={m.payRate === null ? 'sem pedidos no período' : 'dos pedidos feitos foram pagos'} />
      </div>

      <div className="mt-4"><Funnel data={funnels[period]} when={when} since={since} /></div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-4 mt-4">
        <RevenueChart series={m.series} total={m.revenue} when={when} hourly={oneDay} />

        <Card title="Pedidos por status" desc="Todos os pedidos da loja." icon={ListChecks}>
          <div className="space-y-3.5">
            {byStatus.map((b) => (
              <Link key={b.s} href={`/admin/pedidos?status=${b.s}`} className="block group">
                <div className="flex items-center gap-2 text-[13px]">
                  <Badge tone={STATUS_TONE[b.s]}>{STATUS_LABEL[b.s]}</Badge>
                  <span className="ml-auto text-slate-500 tabular-nums">{money(b.value)}</span>
                  <span className="w-7 text-right font-semibold text-slate-900 tabular-nums">{b.count}</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full transition-all group-hover:opacity-80" style={{ width: `${(b.count / maxStatus) * 100}%`, background: BAR, minWidth: b.count ? 6 : 0 }} />
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-4 mt-4 items-start">
        <div className="space-y-4 min-w-0">
          <Card title="Precisa de ação" icon={Clock} flush>
            {actions.length === 0 ? (
              <div className="px-5 pb-5 flex items-center gap-3 text-[13.5px] text-slate-600">
                <CircleCheck className="w-5 h-5 text-emerald-500 shrink-0" /> Tudo em dia. Nenhum pedido esperando você.
              </div>
            ) : (
              <div className="border-t border-slate-100 divide-y divide-slate-100">
                {actions.map((a) => (
                  <Link key={a.href} href={a.href} className="flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50 group">
                    <span className={cx('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', a.tone)}><a.Icon className="w-5 h-5" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-medium text-slate-900">{a.title}</span>
                      <span className="block text-[12.5px] text-slate-500">{a.desc}</span>
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card title="Pedidos recentes" icon={ShoppingBag} flush action={<Link href="/admin/pedidos" className="text-[13px] font-semibold text-brand hover:underline">Ver todos</Link>}>
            {recent.length === 0 ? (
              <EmptyState icon={ShoppingBag} title="Nenhum pedido ainda" desc="Os pedidos aparecem aqui assim que um cliente finalizar a compra na loja." />
            ) : (
              <div className="border-t border-slate-100 divide-y divide-slate-100">
                {recent.map((o) => (
                  <Link key={o.id} href={`/admin/pedidos?q=${o.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                    <Avatar name={o.name} />
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-medium text-slate-900 truncate">{o.name}</div>
                      <div className="text-[12px] text-slate-500 truncate flex items-center gap-1.5">
                        {o.method === 'pix' ? <QrCode className="w-3.5 h-3.5 shrink-0" /> : <CreditCard className="w-3.5 h-3.5 shrink-0" />}
                        {o.method === 'pix' ? 'Pix' : 'Cartão'} · {new Date(o.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: TZ })}
                        <span className="hidden sm:inline font-mono text-slate-400">· {o.id}</span>
                      </div>
                    </div>
                    <span className="hidden sm:block"><Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge></span>
                    <div className="text-[14px] font-semibold text-slate-900 w-[92px] text-right tabular-nums shrink-0">{money(o.total)}</div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card title="Pronto para vender?" desc={done === checklist.length ? 'Tudo configurado.' : `${done} de ${checklist.length} itens configurados.`}
          action={<Ring value={done} total={checklist.length} />}>
          <ul className="space-y-3">
            {checklist.map((c) => (
              <li key={c.label} className="flex gap-3">
                <span className={cx('mt-0.5 w-5 h-5 rounded-full shrink-0 flex items-center justify-center', c.ok ? 'bg-emerald-500 text-white' : 'border-2 border-slate-300')}>
                  {c.ok && <Check className="w-3 h-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0 text-[13.5px]">
                  <span className={c.ok ? 'text-slate-500' : 'text-slate-900 font-medium'}>{c.label}</span>
                  {!c.ok && (
                    <span className="block text-[12.5px] text-slate-500 leading-snug mt-0.5">
                      {c.todo}{' '}
                      {c.href && <Link href={c.href} className="text-brand font-semibold whitespace-nowrap hover:underline">Configurar →</Link>}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Ring({ value, total }: { value: number; total: number }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  const p = total ? value / total : 0;
  return (
    <div className="relative w-11 h-11" role="img" aria-label={`${value} de ${total} concluídos`}>
      <svg viewBox="0 0 44 44" className="w-11 h-11 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="#e2e8f0" strokeWidth="5" />
        {p > 0 && <circle cx="22" cy="22" r={r} fill="none" stroke={p === 1 ? '#10b981' : '#EE4D2D'} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} />}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-slate-700 tabular-nums">{Math.round(p * 100)}%</span>
    </div>
  );
}

/** Colunas de receita confirmada por dia, ou por hora quando o período é um dia só, com leitura ao passar o mouse e visão em tabela. */
function RevenueChart({ series, total, when, hourly }: { series: { t: number; value: number; count: number }[]; total: number; when: string; hourly: boolean }) {
  const title = `Receita confirmada por ${hourly ? 'hora' : 'dia'}`;
  const axis = (t: number) => (hourly ? `${hourOf(t)}h` : dayLabel(t));
  const long = (t: number) => (hourly ? `Das ${hourOf(t)}h às ${hourOf(t) + 1}h` : dayLong(t));
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  // o gráfico é desenhado na largura real do cartão: o texto fica sempre em 11px, no celular e no desktop
  const box = useRef<HTMLElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setW(Math.max(260, Math.round(el.clientWidth) - 24));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 480 ? 200 : 240, L = 54, R = 8, T = 12, B = 26;
  const max = Math.max(...series.map((s) => s.value));
  // topo "redondo" do eixo
  const niceMax = (() => {
    if (max <= 0) return 1000;
    const pow = Math.pow(10, Math.floor(Math.log10(max)));
    const n = max / pow;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
  })();
  const ticks = [0, 0.5, 1].map((f) => f * niceMax);
  const band = (W - L - R) / series.length;
  const bw = Math.min(24, Math.max(3, band - 2));
  const y = (v: number) => T + (H - T - B) * (1 - v / niceMax);
  const every = Math.max(1, Math.ceil(44 / band));
  const short = (v: number) => (v >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${v.toFixed(0)}`);
  const h = hover !== null ? series[hover] : null;

  return (
    <section ref={box} className={cx(cardBase, 'min-w-0')}>
      <header className="flex items-start gap-3 px-5 pt-5">
        <span className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0"><ChartNoAxesColumn className="w-[18px] h-[18px]" /></span>
        <div className="flex-1 min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">{money(total)} {when} · só pedidos pagos</p>
        </div>
        <button onClick={() => setTable((v) => !v)} aria-pressed={table} className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-[13px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
          {table ? <ChartNoAxesColumn className="w-3.5 h-3.5" /> : <Table2 className="w-3.5 h-3.5" />}
          {table ? 'Gráfico' : 'Tabela'}
        </button>
      </header>

      {table ? (
        <div className="px-5 pb-5 pt-4 max-h-[300px] overflow-y-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200">
                <th className="py-2 font-medium">{hourly ? 'Hora' : 'Dia'}</th>
                <th className="py-2 font-medium text-right">Pagamentos</th>
                <th className="py-2 font-medium text-right">Receita</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(hourly ? series.filter((s) => s.count > 0) : [...series].reverse()).map((s) => (
                <tr key={s.t}>
                  <td className="py-2 text-slate-700">{long(s.t)}</td>
                  <td className="py-2 text-right tabular-nums text-slate-700">{s.count}</td>
                  <td className="py-2 text-right tabular-nums font-medium text-slate-900">{money(s.value)}</td>
                </tr>
              ))}
              {hourly && !series.some((s) => s.count > 0) && <tr><td colSpan={3} className="py-4 text-slate-500">Nenhum pagamento confirmado no período.</td></tr>}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative px-3 pb-3 pt-3" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={`${title}, ${when}`}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? '#cbd5e1' : '#eef2f6'} strokeWidth="1" />
                <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#64748b">{short(v)}</text>
              </g>
            ))}
            {series.map((s, i) => {
              const cxm = L + band * i + band / 2;
              const top = y(s.value);
              const hh = H - B - top;
              const r = Math.min(4, bw / 2, hh);
              return (
                <g key={s.t}>
                  {hover === i && <rect x={L + band * i} y={T} width={band} height={H - T - B} fill="#f1f5f9" />}
                  {s.value > 0 && (
                    <path
                      d={`M${cxm - bw / 2},${H - B} V${top + r} Q${cxm - bw / 2},${top} ${cxm - bw / 2 + r},${top} H${cxm + bw / 2 - r} Q${cxm + bw / 2},${top} ${cxm + bw / 2},${top + r} V${H - B} Z`}
                      fill={hover === i ? '#1c63b8' : BAR}
                    />
                  )}
                  {i % every === 0 && (
                    <text x={cxm} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">{axis(s.t)}</text>
                  )}
                  <rect x={L + band * i} y={T} width={band} height={H - T - B} fill="transparent" tabIndex={0}
                    aria-label={`${long(s.t)}: ${money(s.value)}, ${s.count} pagamentos`}
                    onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} style={{ outline: 'none' }} />
                </g>
              );
            })}
          </svg>
          {max <= 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-[13px] text-slate-500 bg-white/90 px-3 py-1.5 rounded-lg border border-slate-200">Nenhum pagamento confirmado no período</span>
            </div>
          )}
          {h && hover !== null && (
            <div
              className="absolute top-2 pointer-events-none bg-slate-900 text-white rounded-lg px-3 py-2 shadow-xl text-[12px] whitespace-nowrap -translate-x-1/2"
              style={{ left: `clamp(108px, ${12 + L + band * hover + band / 2}px, calc(100% - 108px))` }}
            >
              <div className="text-[14px] font-semibold tabular-nums">{money(h.value)}</div>
              <div className="text-slate-300">{long(h.t)} · {h.count} {h.count === 1 ? 'pagamento' : 'pagamentos'}</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
