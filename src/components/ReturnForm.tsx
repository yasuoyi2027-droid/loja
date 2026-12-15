'use client';
import { useState } from 'react';
import { RETURN_KINDS } from '@/lib/returns';

const input = 'w-full border rounded-lg px-3 h-11 text-[16px] text-ink outline-none focus:border-brand bg-white';

export function ReturnForm({ order }: { order: string }) {
  const [f, setF] = useState({ orderId: order, email: '', kind: '', reason: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const set = (v: Partial<typeof f>) => { setF((x) => ({ ...x, ...v })); setError(''); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/trocas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
      const j = await res.json();
      if (j.ok) setDone(j.protocol);
      else setError(j.error || 'Não foi possível enviar. Tente de novo.');
    } catch {
      setError('Sem conexão. Tente de novo.');
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div role="status" className="border border-emerald-300 bg-emerald-50 rounded-lg p-4">
        <div className="font-bold text-emerald-800">Solicitação enviada</div>
        <p className="text-[13px] text-emerald-900 mt-1">Protocolo <b>{done}</b>. Vamos responder no e-mail da compra.</p>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block"><span className="block text-[13px] font-semibold text-ink mb-1">Número do pedido</span>
        <input className={input} value={f.orderId} onChange={(e) => set({ orderId: e.target.value.toUpperCase() })} placeholder="Começa com AS" autoCapitalize="characters" required /></label>
      <label className="block"><span className="block text-[13px] font-semibold text-ink mb-1">E-mail usado na compra</span>
        <input className={input} type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(e) => set({ email: e.target.value })} required /></label>
      <fieldset>
        <legend className="text-[13px] font-semibold text-ink mb-1">O que você precisa</legend>
        <div className="space-y-2">
          {RETURN_KINDS.map((k) => (
            <label key={k.v} className={`flex items-start gap-2.5 border rounded-lg p-3 cursor-pointer ${f.kind === k.v ? 'border-brand bg-brand-light' : ''}`}>
              <input type="radio" name="kind" value={k.v} checked={f.kind === k.v} onChange={() => set({ kind: k.v })} className="mt-1 accent-[#EE4D2D]" required />
              <span><span className="block text-[14px] text-ink font-medium">{k.l}</span><span className="block text-[12px]">{k.hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block"><span className="block text-[13px] font-semibold text-ink mb-1">Conte o que aconteceu</span>
        <textarea className={`${input} h-auto py-2.5`} rows={4} maxLength={1000} value={f.reason} onChange={(e) => set({ reason: e.target.value })} required /></label>
      {error && <p role="alert" className="text-[13px] text-red-600">{error}</p>}
      <button disabled={busy} className="w-full bg-brand text-white font-bold h-12 rounded disabled:opacity-60">{busy ? 'Enviando…' : 'Enviar solicitação'}</button>
    </form>
  );
}
