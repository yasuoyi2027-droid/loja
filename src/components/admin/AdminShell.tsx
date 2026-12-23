'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, Bell, BellRing, CalendarClock, ChevronRight, CircleCheck, Clock, CornerDownLeft, CreditCard, ExternalLink, Headset, LayoutDashboard, LogOut, Mail, Menu,
  Package, PackageSearch, Route, ShieldCheck, Undo2, Search, ShoppingBag, Star, Store, Truck, X, type LucideIcon,
} from 'lucide-react';
import { cx } from './ui';

type Counts = { tickets: number; pending: number; toShip: number; shipped: number; noCode: number; returns: number };
type NavItem = { href: string; label: string; Icon: LucideIcon; hint: string; badge?: keyof Counts };

const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Vendas',
    items: [
      { href: '/admin', label: 'Visão geral', Icon: LayoutDashboard, hint: 'Métricas e pendências' },
      { href: '/admin/pedidos', label: 'Pedidos', Icon: ShoppingBag, hint: 'Status, cliente e pagamento', badge: 'toShip' },
      { href: '/admin/rastreio', label: 'Rastreio', Icon: Route, hint: 'Códigos e movimentações', badge: 'noCode' },
      { href: '/admin/trocas', label: 'Trocas', Icon: Undo2, hint: 'Devoluções e reembolsos', badge: 'returns' },
      { href: '/admin/atendimento', label: 'Atendimento', Icon: Headset, hint: 'Conversas do SAC', badge: 'tickets' },
    ],
  },
  {
    title: 'Catálogo',
    items: [
      { href: '/admin/produtos', label: 'Produtos', Icon: Package, hint: 'Preços, estoque, fotos e frete' },
      { href: '/admin/avaliacoes', label: 'Avaliações', Icon: Star, hint: 'O que aparece na loja' },
    ],
  },
  {
    title: 'Configurações',
    items: [
      { href: '/admin/loja', label: 'Loja', Icon: Store, hint: 'Nome, suporte e site' },
      { href: '/admin/entrega', label: 'Entrega', Icon: CalendarClock, hint: 'Opções, prazo e frase do checkout' },
      { href: '/admin/gateway', label: 'Pagamento', Icon: CreditCard, hint: 'Pix, cartão e webhook' },
      { href: '/admin/pixels', label: 'Pixels', Icon: Activity, hint: 'Meta e TikTok' },
      { href: '/admin/emails', label: 'E-mails', Icon: Mail, hint: 'Avisos ao cliente' },
      { href: '/admin/transportadora', label: 'Transportadora', Icon: Truck, hint: 'Dados, domínio e integração' },
      { href: '/admin/telegram', label: 'Telegram', Icon: BellRing, hint: 'Avisos de Pix, entradas e erros' },
      { href: '/admin/seguranca', label: 'Segurança', Icon: ShieldCheck, hint: 'Autenticador, senha, aparelhos e cópias' },
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.items);
const isActive = (path: string, href: string) => (href === '/admin' ? path === '/admin' : path.startsWith(href));

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [bell, setBell] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [store, setStore] = useState('AchadinhoShow');

  // contadores do menu: recarrega a cada troca de tela e de tempos em tempos
  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/admin/summary', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (alive && j?.ok) { setCounts(j.counts); if (j.store) setStore(j.store); } })
      .catch(() => {});
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 45_000);
    window.addEventListener('painel-contadores', load);
    return () => { alive = false; clearInterval(t); window.removeEventListener('painel-contadores', load); };
  }, [path]);

  useEffect(() => { setDrawer(false); setBell(false); }, [path]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((v) => !v); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  async function logout() {
    setLeaving(true);
    await fetch('/api/admin/login', { method: 'DELETE' }).catch(() => {});
    window.location.href = '/admin/login';
  }

  const current = ALL.find((n) => isActive(path, n.href));
  const alerts = counts
    ? [
        counts.toShip > 0 && { href: '/admin/pedidos?status=paid', Icon: Package, tone: 'text-emerald-600 bg-emerald-50', title: `${counts.toShip} ${counts.toShip === 1 ? 'pedido pago' : 'pedidos pagos'} para enviar`, desc: 'Poste e informe o código de rastreio.' },
        counts.tickets > 0 && { href: '/admin/atendimento', Icon: Headset, tone: 'text-violet-600 bg-violet-50', title: `${counts.tickets} ${counts.tickets === 1 ? 'mensagem nova' : 'mensagens novas'} no SAC`, desc: 'O cliente está esperando resposta.' },
        counts.returns > 0 && { href: '/admin/trocas', Icon: Undo2, tone: 'text-rose-600 bg-rose-50', title: `${counts.returns} ${counts.returns === 1 ? 'troca ou devolução aberta' : 'trocas ou devoluções abertas'}`, desc: 'O cliente está esperando resposta.' },
        counts.noCode > 0 && { href: '/admin/rastreio', Icon: PackageSearch, tone: 'text-blue-600 bg-blue-50', title: `${counts.noCode} sem código de rastreio`, desc: 'O cliente ainda não consegue acompanhar.' },
        counts.pending > 0 && { href: '/admin/pedidos?status=pix_pending', Icon: Clock, tone: 'text-amber-600 bg-amber-50', title: `${counts.pending} aguardando pagamento`, desc: 'Confirme quando o valor cair.' },
      ].filter(Boolean) as { href: string; Icon: LucideIcon; tone: string; title: string; desc: string }[]
    : [];
  const urgent = (counts?.toShip ?? 0) + (counts?.noCode ?? 0) + (counts?.returns ?? 0) + (counts?.tickets ?? 0);

  const sidebar = (
    <div className="flex flex-col h-full bg-[#0b1120] text-slate-300">
      <div className="flex items-center gap-3 px-5 h-16 shrink-0 border-b border-white/5">
        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#ff7a4d] to-brand flex items-center justify-center text-white font-extrabold text-[16px] shadow-lg shadow-brand/30">
          {store.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <div className="text-white font-semibold text-[14.5px] leading-tight truncate">{store}</div>
          <div className="text-[11.5px] text-slate-500 leading-tight">Painel da loja</div>
        </div>
        <button onClick={() => setDrawer(false)} aria-label="Fechar menu" className="lg:hidden ml-auto w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center">
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{g.title}</div>
            <div className="space-y-0.5">
              {g.items.map((n) => {
                const active = isActive(path, n.href);
                const badge = n.badge && counts ? counts[n.badge] : 0;
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={active ? 'page' : undefined}
                    className={cx('group relative flex items-center gap-3 px-3 h-10 rounded-lg text-[14px] transition',
                      active ? 'bg-white/10 text-white font-medium' : 'text-slate-400 hover:text-white hover:bg-white/5')}
                  >
                    {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand" />}
                    <n.Icon className={cx('w-[18px] h-[18px] shrink-0', active ? 'text-brand' : 'text-slate-500 group-hover:text-slate-300')} />
                    <span className="flex-1 truncate">{n.label}</span>
                    {badge > 0 && <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center tabular-nums">{badge}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-white/5 space-y-1 shrink-0">
        <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-3 px-3 h-10 rounded-lg text-[14px] text-slate-400 hover:text-white hover:bg-white/5">
          <ExternalLink className="w-[18px] h-[18px] text-slate-500" /> Ver a loja
        </a>
        <button onClick={logout} disabled={leaving} className="w-full flex items-center gap-3 px-3 h-10 rounded-lg text-[14px] text-slate-400 hover:text-white hover:bg-white/5 text-left">
          <LogOut className="w-[18px] h-[18px] text-slate-500" /> {leaving ? 'Saindo…' : 'Sair'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-root min-h-screen bg-[#f5f6f8]">
      {/* lateral fixa (desktop) */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[260px] z-30">{sidebar}</aside>

      {/* gaveta (celular) */}
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85%] shadow-2xl">{sidebar}</div>
        </div>
      )}

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 h-16 bg-white/85 backdrop-blur border-b border-slate-200/80 flex items-center gap-3 px-4 md:px-8">
          <button onClick={() => setDrawer(true)} aria-label="Abrir menu" className="lg:hidden w-10 h-10 -ml-2 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700">
            <Menu className="w-5 h-5" />
          </button>
          <div className="hidden sm:flex items-center gap-1.5 text-[13.5px] min-w-0">
            <Link href="/admin" className="text-slate-500 hover:text-slate-900">Painel</Link>
            {current && current.href !== '/admin' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-semibold text-slate-900 truncate">{current.label}</span>
              </>
            )}
          </div>

          <button
            onClick={() => setPalette(true)}
            className="ml-auto flex items-center gap-2 h-10 w-full max-w-[150px] sm:max-w-[300px] px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-300 text-slate-500 text-[13.5px] transition"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="flex-1 text-left truncate">Buscar…</span>
            <kbd className="hidden sm:inline text-[11px] font-sans font-semibold text-slate-500 bg-white border border-slate-200 rounded px-1.5 py-0.5">⌘K</kbd>
          </button>

          <div className="relative">
            <button onClick={() => setBell((v) => !v)} aria-label="Pendências" aria-expanded={bell} className="relative w-10 h-10 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600">
              <Bell className="w-[19px] h-[19px]" />
              {urgent > 0 && <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-brand text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">{urgent}</span>}
            </button>
            {bell && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setBell(false)} />
                <div className="absolute right-0 top-12 z-40 w-[320px] max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 text-[14px] font-semibold text-slate-900">Pendências</div>
                  {alerts.length === 0 ? (
                    <div className="px-4 py-8 text-center">
                      <CircleCheck className="w-7 h-7 text-emerald-500 mx-auto" />
                      <div className="text-[13.5px] font-medium text-slate-800 mt-2">Tudo em dia</div>
                      <div className="text-[12.5px] text-slate-500">Nenhum pedido esperando ação.</div>
                    </div>
                  ) : (
                    <div className="py-1.5">
                      {alerts.map((a) => (
                        <Link key={a.href} href={a.href} className="flex items-start gap-3 px-4 py-2.5 hover:bg-slate-50">
                          <span className={cx('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', a.tone)}><a.Icon className="w-[18px] h-[18px]" /></span>
                          <span className="min-w-0">
                            <span className="block text-[13.5px] font-medium text-slate-900">{a.title}</span>
                            <span className="block text-[12.5px] text-slate-500">{a.desc}</span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <a href="/" target="_blank" rel="noreferrer" className="hidden md:inline-flex items-center gap-2 h-10 px-3.5 rounded-lg border border-slate-300 bg-white text-[13.5px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
            <ExternalLink className="w-4 h-4" /> Ver loja
          </a>
        </header>

        <main className="px-4 py-6 md:px-8 md:py-8 pb-28">
          <div className="max-w-[1180px] mx-auto">{children}</div>
        </main>
      </div>

      {palette && <Palette onClose={() => setPalette(false)} go={(href) => { setPalette(false); router.push(href); }} />}
    </div>
  );
}

/** Busca rápida: telas do painel e atalho para procurar pedidos. */
function Palette({ onClose, go }: { onClose: () => void; go: (href: string) => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);

  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const results = useMemo(() => {
    const term = norm(q.trim());
    const pages = ALL.filter((n) => !term || norm(n.label + ' ' + n.hint).includes(term)).map((n) => ({ key: n.href, href: n.href, Icon: n.Icon, title: n.label, sub: n.hint }));
    const extra = q.trim()
      ? [
          { key: 'orders', href: `/admin/pedidos?q=${encodeURIComponent(q.trim())}`, Icon: ShoppingBag, title: `Buscar pedidos por “${q.trim()}”`, sub: 'Nome, e-mail, telefone, número do pedido ou rastreio' },
        ]
      : [];
    return [...extra, ...pages];
  }, [q]);
  useEffect(() => setSel(0), [q]);

  const onKey = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === 'Enter' && results[sel]) go(results[sel].href);
  }, [results, sel, go, onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4" role="dialog" aria-label="Busca rápida">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-[560px] bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="flex items-center gap-3 px-4 h-14 border-b border-slate-100">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Ir para uma tela ou buscar um pedido…"
            className="flex-1 h-full outline-none text-[15px] text-slate-900 placeholder:text-slate-400 bg-transparent"
          />
          <kbd className="text-[11px] font-sans font-semibold text-slate-500 border border-slate-200 rounded px-1.5 py-0.5">esc</kbd>
        </div>
        <div className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 && <div className="py-8 text-center text-[13.5px] text-slate-500">Nada encontrado.</div>}
          {results.map((r, i) => (
            <button
              key={r.key}
              onMouseEnter={() => setSel(i)}
              onClick={() => go(r.href)}
              className={cx('w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left', i === sel ? 'bg-slate-100' : '')}
            >
              <span className={cx('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', i === sel ? 'bg-white text-brand shadow-sm' : 'bg-slate-100 text-slate-500')}>
                <r.Icon className="w-[18px] h-[18px]" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] font-medium text-slate-900 truncate">{r.title}</span>
                <span className="block text-[12.5px] text-slate-500 truncate">{r.sub}</span>
              </span>
              {i === sel && <CornerDownLeft className="w-4 h-4 text-slate-400 shrink-0" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
