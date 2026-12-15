'use client';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, CheckCheck, Headset, Mail, PackageSearch, RotateCcw, Search, Send, Trash2 } from 'lucide-react';
import { api, Avatar, Badge, Btn, Card, EmptyState, Loading, PageHeader, Segmented, cx, inputCls, useToast } from '@/components/admin/ui';
import { STATUS_LABEL, STATUS_TONE, fmtDateTime, type OrderStatus } from '@/lib/tracking';
import type { Ticket, TicketStatus } from '@/lib/tickets';

type Row = Omit<Ticket, 'token'> & { order: { id: string; trackingCode?: string; status: OrderStatus; name: string; total: number } | null; sameEmail: boolean };
const LABEL: Record<TicketStatus, string> = { open: 'Esperando você', answered: 'Respondido', closed: 'Encerrado' };
const TONE: Record<TicketStatus, string> = { open: 'bg-amber-50 text-amber-800', answered: 'bg-emerald-50 text-emerald-700', closed: 'bg-slate-100 text-slate-600' };
type Tab = 'open' | 'answered' | 'closed';

export default function Page() { return <Suspense fallback={<Loading />}><Atendimento /></Suspense>; }

function Atendimento() {
  const start = useSearchParams().get('id');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('open');
  const [selId, setSelId] = useState<string | null>(start);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const working = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (working.current) return;
    const j = await api('/api/admin/tickets');
    if (working.current) return; // uma ação começou no meio: a resposta dela é mais nova
    if (j.ok) { setRows(j.tickets); setError(''); } else if (!quiet) setError(j.error || 'Não foi possível carregar.');
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(true); }, 10_000);
    return () => clearInterval(t);
  }, [load]);

  const act = useCallback(async (body: object) => {
    working.current = true;
    const j = await api('/api/admin/tickets', body);
    working.current = false;
    if (j.ok) { setRows(j.tickets); window.dispatchEvent(new Event('painel-contadores')); }
    return j;
  }, []);

  const sel = rows?.find((r) => r.id === selId) ?? null;
  const unread = sel?.unread ? sel.id : '';
  useEffect(() => { if (unread && !document.hidden) act({ id: unread, read: true }); }, [unread, sel?.messages.length, act]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => (t ? [r.name, r.email, r.id, r.code, r.order?.id, r.order?.trackingCode].some((v) => (v || '').toLowerCase().includes(t)) : r.status === tab));
  }, [rows, tab, q]);

  if (!rows) return <Loading error={error} retry={() => load()} />;
  const count = (s: TicketStatus) => rows.filter((r) => r.status === s).length;

  async function reply(text: string) {
    if (!sel) return false;
    setBusy(true);
    const j = await act({ id: sel.id, reply: text });
    setBusy(false);
    if (!j.ok) { toast.show(j.error || 'Não foi possível enviar.', 'error'); return false; }
    const mail = j.email === 'sent' ? 'Resposta enviada no site e por e-mail.' : j.email === 'online' ? 'Resposta enviada. O cliente está com a conversa aberta.' : 'A resposta está no site, mas o e-mail não saiu (veja E-mails).';
    toast.show(mail, j.email === 'failed' || j.email === 'not-configured' ? 'error' : 'ok');
    return true;
  }
  async function simple(body: object, msg: string) {
    setBusy(true);
    const j = await act(body);
    setBusy(false);
    toast.show(j.ok ? msg : j.error || 'Não foi possível salvar.', j.ok ? 'ok' : 'error');
  }

  return (
    <div>
      <div className={cx(sel && 'hidden lg:block')}>
        <PageHeader icon={Headset} title="Atendimento" desc="Conversas abertas no SAC do site da transportadora. A sua resposta aparece no site e vai para o e-mail do cliente." />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[372px_minmax(0,1fr)] gap-4 items-start">
        <div className={cx(sel && 'hidden lg:block')}>
          <Card>
            <Segmented value={tab} onChange={(v) => { setTab(v); setQ(''); }} options={[{ value: 'open', label: 'Esperando', count: count('open') }, { value: 'answered', label: 'Respondidos' }, { value: 'closed', label: 'Encerrados' }]} />
            <label className="relative block mt-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Nome, e-mail, protocolo ou código" aria-label="Buscar atendimento" className={cx(inputCls, 'pl-9')} />
            </label>
            <ul className="mt-2 -mx-2 lg:max-h-[560px] overflow-y-auto">
              {list.length === 0 && <li className="py-8 px-4 text-center text-[13.5px] text-slate-500">{q ? 'Nada encontrado.' : tab === 'open' ? 'Ninguém esperando resposta.' : 'Nenhuma conversa aqui.'}</li>}
              {list.map((r) => {
                const last = r.messages[r.messages.length - 1];
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => { setSelId(r.id); if (window.innerWidth < 1024) window.scrollTo(0, 0); }} aria-current={selId === r.id} className={cx('w-full text-left px-2 py-2.5 rounded-xl flex items-start gap-3', selId === r.id ? 'bg-orange-50' : 'hover:bg-slate-50')}>
                      <Avatar name={r.name} size={36} />
                      <span className="flex-1 min-w-0">
                        <span className="flex items-baseline gap-2"><span className={cx('flex-1 truncate text-[14px] text-slate-900', r.unread ? 'font-bold' : 'font-medium')}>{r.name}</span><span className="text-[11.5px] text-slate-500 shrink-0">{fmtDateTime(r.updatedAt).slice(0, 5)} {fmtDateTime(r.updatedAt).slice(-5)}</span></span>
                        <span className={cx('block truncate text-[13px]', r.unread ? 'text-slate-900' : 'text-slate-500')}>{last.from === 'team' ? 'Você: ' : ''}{last.text}</span>
                      </span>
                      {r.unread && <span className="mt-2 w-2.5 h-2.5 rounded-full bg-brand shrink-0" aria-label="Não lida" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>

        <div className={cx('min-w-0', !sel && 'hidden lg:block')}>
          {!sel
            ? <Card><EmptyState icon={Headset} title={rows.length ? 'Escolha uma conversa' : 'Nenhum atendimento ainda'} desc={rows.length ? 'Selecione um cliente na lista para ler e responder.' : 'Quando alguém chamar no SAC do site da transportadora, a conversa aparece aqui.'} /></Card>
            : <Conversation key={sel.id} r={sel} busy={busy} onBack={() => setSelId(null)} onReply={reply}
                onStatus={(s) => simple({ id: sel.id, status: s }, s === 'closed' ? 'Atendimento encerrado.' : 'Atendimento reaberto.')}
                onRemove={() => { if (window.confirm(`Apagar a conversa com ${sel.name}? Não dá para desfazer.`)) { setSelId(null); simple({ id: sel.id, remove: true }, 'Conversa apagada.'); } }} />}
        </div>
      </div>
      {toast.node}
    </div>
  );
}

function Conversation({ r, busy, onBack, onReply, onStatus, onRemove }: { r: Row; busy: boolean; onBack: () => void; onReply: (t: string) => Promise<boolean>; onStatus: (s: 'open' | 'closed') => void; onRemove: () => void }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [r.messages.length]);
  async function send() { if (text.trim() && !busy && (await onReply(text))) setText(''); }

  return (
    <Card>
      <div className="flex items-start gap-3">
        <button type="button" onClick={onBack} aria-label="Voltar para a lista" className="lg:hidden w-9 h-9 -ml-2 rounded-lg hover:bg-slate-100 flex items-center justify-center shrink-0"><ArrowLeft className="w-5 h-5" /></button>
        <Avatar name={r.name} size={42} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-[15.5px] font-semibold text-slate-900 break-words min-w-0">{r.name}</span><Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge></div>
          <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1.5 text-[13px] text-slate-600 hover:text-slate-900 break-all"><Mail className="w-3.5 h-3.5 shrink-0" /> {r.email}</a>
          <div className="text-[12px] text-slate-500">Protocolo {r.id}</div>
        </div>
      </div>

      {(r.order || r.code || r.topic) && (
        <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 text-[13px] text-slate-600 space-y-1.5">
          {r.order ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <PackageSearch className="w-4 h-4 text-slate-400" />
              <Link href={`/admin/pedidos?q=${encodeURIComponent(r.order.id)}`} className="font-semibold text-brand hover:underline break-all">Pedido {r.order.id}</Link>
              <Badge tone={STATUS_TONE[r.order.status]}>{STATUS_LABEL[r.order.status]}</Badge>
              {r.order.trackingCode && <Link href={`/admin/rastreio?id=${encodeURIComponent(r.order.id)}`} className="font-mono text-[12.5px] hover:underline">{r.order.trackingCode}</Link>}
              {!r.sameEmail && <span className="basis-full text-[12.5px] text-amber-800">O e-mail desta conversa não é o da compra. Confirme quem é antes de passar dados do pedido.</span>}
            </div>
          ) : r.code && <div>Código informado: <span className="font-mono break-all">{r.code}</span> (não encontrado nos pedidos)</div>}
          {r.topic && <div>Leu antes: {r.topic}</div>}
        </div>
      )}

      <div ref={box} className="mt-4 rounded-xl border border-slate-200 bg-[#f7f8fa] p-4 space-y-3 h-[46vh] min-h-[260px] lg:h-[400px] overflow-y-auto">
        {r.messages.map((m) => (
          <div key={m.id}>
            <div className={cx('flex', m.from === 'team' ? 'justify-end' : 'justify-start')}>
              <div className={cx('max-w-[84%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap break-words', m.from === 'team' ? 'bg-slate-900 text-white rounded-br-md' : 'bg-white text-slate-900 border border-slate-200 rounded-bl-md')}>{m.text}</div>
            </div>
            <div className={cx('mt-1 text-[11.5px] text-slate-500', m.from === 'team' && 'text-right')}>{m.from === 'team' ? 'Você · ' : ''}{fmtDateTime(m.at)}</div>
          </div>
        ))}
      </div>

      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={4000} placeholder={`Responder ${r.name.split(' ')[0]}`} aria-label="Resposta"
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
        className={cx(inputCls, 'mt-3 h-auto py-2.5 resize-y')} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Btn icon={Send} onClick={send} busy={busy} disabled={!text.trim()}>Enviar resposta</Btn>
        {r.status === 'closed'
          ? <Btn variant="outline" icon={RotateCcw} disabled={busy} onClick={() => onStatus('open')}>Reabrir</Btn>
          : <Btn variant="outline" icon={CheckCheck} disabled={busy} onClick={() => onStatus('closed')}>Encerrar</Btn>}
        <span className="flex-1" />
        <Btn variant="ghost" icon={Trash2} disabled={busy} onClick={onRemove}>Apagar</Btn>
      </div>
    </Card>
  );
}
