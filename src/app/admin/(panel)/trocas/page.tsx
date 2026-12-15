'use client';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Banknote, Mail, MessageCircle, Plus, StickyNote, Undo2 } from 'lucide-react';
import { api, Badge, Btn, Card, EmptyState, Field, Label, Loading, Modal, Notice, PageHeader, Segmented, Select, cx, inputCls, money, parseMoney, useToast } from '@/components/admin/ui';
import { KIND_LABEL, RETURN_KINDS, RETURN_LABEL, RETURN_STATUS, isOpenReturn } from '@/lib/returns';
import { STATUS_LABEL, fmtDateTime } from '@/lib/tracking';
import type { Order, ReturnRequest, ReturnStatus } from '@/lib/db';

type Row = ReturnRequest & { orderId: string; customer: Order['customer']; total: number; orderStatus: Order['status']; method: 'pix' | 'card' };
const TONE: Record<ReturnStatus, string> = {
  aberto: 'bg-amber-50 text-amber-800', aprovado: 'bg-blue-50 text-blue-700', recebido: 'bg-violet-50 text-violet-700', concluido: 'bg-emerald-50 text-emerald-700', recusado: 'bg-slate-100 text-slate-600',
};

export default function Page() { return <Suspense fallback={<Loading />}><Trocas /></Suspense>; }

function Trocas() {
  const qs = useSearchParams();
  const focus = qs.get('id');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'abertas' | 'todas'>(focus ? 'todas' : 'abertas');
  const [busy, setBusy] = useState('');
  const [refund, setRefund] = useState<Row | null>(null);
  const [creating, setCreating] = useState<string | null>(qs.get('novo'));
  const toast = useToast();

  const load = useCallback(async () => {
    setError('');
    const j = await api('/api/admin/returns');
    if (!j.ok) return setError(j.error || 'Não foi possível carregar.');
    setRows(j.returns);
  }, []);
  useEffect(() => { load(); }, [load]);
  const closeRefund = useCallback(() => setRefund(null), []);
  const closeCreate = useCallback(() => setCreating(null), []);

  async function send(key: string, body: object, msg: string) {
    setBusy(key);
    const j = await api('/api/admin/returns', body);
    setBusy('');
    if (!j.ok) return j.error || 'Não foi possível salvar.';
    setRows(j.returns);
    toast.show(msg);
    return '';
  }
  const quick = async (r: Row, body: object, msg: string) => { const e = await send(r.id, { orderId: r.orderId, id: r.id, ...body }, msg); if (e) toast.show(e, 'error'); };

  if (!rows) return <Loading error={error} retry={load} />;
  const open = rows.filter((r) => isOpenReturn(r.status));
  const list = tab === 'abertas' ? open : rows;

  return (
    <div>
      <PageHeader icon={Undo2} title="Trocas e devoluções" desc="Solicitações feitas pelo cliente na página Trocas da loja, ou abertas por você.">
        <Btn icon={Plus} onClick={() => setCreating('')}>Abrir solicitação</Btn>
      </PageHeader>
      <div className="mb-4"><Segmented value={tab} onChange={setTab} options={[{ value: 'abertas', label: 'Em andamento', count: open.length }, { value: 'todas', label: 'Todas', count: rows.length }]} /></div>

      {list.length === 0 && <Card flush><EmptyState icon={Undo2} title={tab === 'abertas' ? 'Nada em andamento' : 'Nenhuma solicitação ainda'} desc="Quando um cliente pedir troca ou devolução, aparece aqui e no sino." /></Card>}
      <div className="space-y-4">
        {list.map((r) => (
          <Item key={r.id} r={r} focus={r.id === focus} busy={busy === r.id}
            onStatus={(s) => quick(r, { status: s }, `Situação: ${RETURN_LABEL[s]}.`)} onNote={(note) => quick(r, { note }, 'Anotação salva.')} onRefund={() => setRefund(r)} />
        ))}
      </div>

      {refund && <RefundModal r={refund} max={refund.total - rows.filter((x) => x.orderId === refund.orderId && x.refundedAt && x.id !== refund.id).reduce((n, x) => n + (x.refund ?? 0), 0)} onClose={closeRefund}
        onSave={(v) => send(refund.id, { orderId: refund.orderId, id: refund.id, refund: v, status: 'concluido' }, 'Reembolso registrado.')} />}
      {creating !== null && <CreateModal order={creating} onClose={closeCreate} onSave={(orderId, kind, reason) => send('new', { orderId, create: { kind, reason } }, 'Solicitação aberta.')} />}
      {toast.node}
    </div>
  );
}

function Item({ r, focus, busy, onStatus, onNote, onRefund }: { r: Row; focus: boolean; busy: boolean; onStatus: (s: ReturnStatus) => void; onNote: (n: string) => void; onRefund: () => void }) {
  const [note, setNote] = useState(r.note ?? '');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (focus) ref.current?.scrollIntoView({ block: 'center' }); }, [focus]);
  const wa = r.customer.phone.replace(/\D/g, '');
  return (
    <div ref={ref} className={cx('rounded-2xl', focus && 'ring-2 ring-brand')}>
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-semibold text-slate-900">{KIND_LABEL[r.kind]}</span>
          <Badge tone={TONE[r.status]}>{RETURN_LABEL[r.status]}</Badge>
          <span className="text-[12.5px] text-slate-500">{fmtDateTime(r.createdAt)} · aberta {r.source === 'cliente' ? 'pelo cliente' : 'pela loja'}</span>
          <span className="ml-auto text-[12px] font-mono text-slate-500">{r.id.toUpperCase()}</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 mt-4">
          <div className="min-w-0">
            <p className="text-[14px] text-slate-700 whitespace-pre-wrap break-words leading-relaxed">{r.reason}</p>
            <div className="mt-3 text-[13px] text-slate-600">
              <Link href={`/admin/pedidos?q=${r.orderId}`} className="font-semibold text-brand hover:underline">Pedido {r.orderId}</Link> · {r.customer.name} · {money(r.total)} no {r.method === 'pix' ? 'Pix' : 'cartão'} · {STATUS_LABEL[r.orderStatus]}
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              {r.customer.email && <Btn small variant="outline" icon={Mail} href={`mailto:${r.customer.email}?subject=${encodeURIComponent(`${KIND_LABEL[r.kind]} do pedido ${r.orderId}`)}`}>E-mail</Btn>}
              {wa.length >= 10 && <Btn small variant="outline" icon={MessageCircle} href={`https://wa.me/55${wa}`} target="_blank">WhatsApp</Btn>}
            </div>
            {r.refundedAt && <div className="mt-4"><Notice tone="ok">{money(r.refund!)} devolvidos ao cliente em {fmtDateTime(r.refundedAt)}.</Notice></div>}
          </div>
          <div className="space-y-3">
            <Select label="Situação" value={r.status} disabled={busy} onChange={(v) => onStatus(v as ReturnStatus)}>{RETURN_STATUS.map((s) => <option key={s} value={s}>{RETURN_LABEL[s]}</option>)}</Select>
            {r.status === 'recebido' && <p className="text-[12px] text-slate-500 leading-snug">Se o produto puder ser vendido de novo, some a unidade no estoque em Produtos.</p>}
            <label className="block"><Label hint="só você vê">Anotação</Label><textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={cx(inputCls, 'h-auto py-2')} /></label>
            <div className="flex flex-wrap gap-2">
              <Btn small variant="outline" icon={StickyNote} busy={busy} disabled={note === (r.note ?? '')} onClick={() => onNote(note)}>Salvar anotação</Btn>
              {!r.refundedAt && <Btn small variant="dark" icon={Banknote} onClick={onRefund}>Registrar reembolso</Btn>}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function RefundModal({ r, max, onClose, onSave }: { r: Row; max: number; onClose: () => void; onSave: (v: number) => Promise<string> }) {
  const [v, setV] = useState(max.toFixed(2).replace('.', ','));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const bad = await onSave(parseMoney(v));
    setBusy(false);
    if (bad) setErr(bad); else onClose();
  }
  return (
    <Modal title="Registrar reembolso" desc={`Pedido ${r.orderId}. Devolva o dinheiro primeiro pelo ${r.method === 'pix' ? 'Pix' : 'estorno do cartão'}; aqui fica só o registro. O dinheiro não sai por esta tela.`} onClose={onClose}>
      <form onSubmit={go} className="space-y-4">
        <Field icon={Banknote} label="Valor devolvido (R$)" value={v} onChange={(x) => { setV(x); setErr(''); }} inputMode="decimal" hint={`Até ${money(max)}.`} />
        {err && <Notice tone="error">{err}</Notice>}
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn type="submit" busy={busy}>Registrar e concluir</Btn></div>
      </form>
    </Modal>
  );
}

function CreateModal({ order, onClose, onSave }: { order: string; onClose: () => void; onSave: (id: string, kind: string, reason: string) => Promise<string> }) {
  const [f, setF] = useState({ id: order, kind: 'devolucao', reason: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const bad = await onSave(f.id.trim().toUpperCase(), f.kind, f.reason);
    setBusy(false);
    if (bad) setErr(bad); else onClose();
  }
  return (
    <Modal title="Abrir solicitação" desc="Para quando o cliente pedir pelo WhatsApp ou por e-mail." onClose={onClose}>
      <form onSubmit={go} className="space-y-4">
        <Field label="Número do pedido" value={f.id} onChange={(id) => setF({ ...f, id })} mono placeholder="AS…" />
        <Select label="Tipo" value={f.kind} onChange={(kind) => setF({ ...f, kind })}>{RETURN_KINDS.map((k) => <option key={k.v} value={k.v}>{KIND_LABEL[k.v]}</option>)}</Select>
        <label className="block"><Label>Motivo</Label><textarea rows={3} maxLength={1000} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={cx(inputCls, 'h-auto py-2')} /></label>
        {err && <Notice tone="error">{err}</Notice>}
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn type="submit" busy={busy} disabled={!f.id.trim() || !f.reason.trim()}>Abrir</Btn></div>
      </form>
    </Modal>
  );
}
