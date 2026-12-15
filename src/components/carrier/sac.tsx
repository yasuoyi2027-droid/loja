'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Headset, MessageCircle, Send, X } from 'lucide-react';

type Msg = { id: string; from: 'client' | 'team'; text: string; at: string };
type Ticket = { id: string; name: string; closed: boolean; messages: Msg[] };
type Saved = { id: string; token: string; seen: number };
type View = 'home' | 'answer' | 'form' | 'chat';

const KEY = 'rn-sac';
const read = (): Saved | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (v: Saved | null) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* navegação privada */ } };
const time = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 text-[16px] sm:text-[14.5px] text-rn-navy placeholder:text-slate-400 outline-none focus:border-rn focus:ring-4 focus:ring-rn/10';
const primary = 'h-11 rounded-lg bg-rn hover:bg-rn-dark text-white text-[14.5px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60';

/** Botão de qualquer parte do site que abre o SAC. */
export function OpenSac({ className, children }: { className?: string; children: React.ReactNode }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event('abrir-sac'))}>{children}</button>;
}

/** SAC flutuante: perguntas frequentes primeiro; se não resolver, nome e e-mail, e a conversa vai para o painel. */
export function Sac({ name, faq }: { name: string; faq: { q: string; a: string }[] }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('home');
  const [topic, setTopic] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [form, setForm] = useState({ name: '', email: '', code: '', text: '', site: '' });
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const keep = useCallback((v: Saved | null) => { setSaved(v); write(v); }, []);

  const call = useCallback(async (path: string, token?: string, body?: object) => {
    try {
      const r = await fetch('/api/sac' + path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { 'x-sac-token': token } : {}) }, body: body && JSON.stringify(body) });
      return { status: r.status, ...(await r.json()) };
    } catch { return { ok: false, status: 0, error: 'Sem conexão. Tente de novo.' }; }
  }, []);

  // conversa guardada neste aparelho, ou aberta pelo botão do e-mail (#sac=protocolo.token)
  useEffect(() => {
    const fromLink = () => {
      const m = window.location.hash.match(/^#sac=(SAC\d{8})\.([\w-]{20,60})$/);
      if (!m) return false;
      history.replaceState(null, '', window.location.pathname + window.location.search);
      keep({ id: m[1], token: m[2], seen: 0 });
      setView('chat'); setOpen(true);
      return true;
    };
    if (!fromLink()) setSaved(read());
    const show = () => setOpen(true);
    window.addEventListener('abrir-sac', show);
    window.addEventListener('hashchange', fromLink);
    return () => { window.removeEventListener('abrir-sac', show); window.removeEventListener('hashchange', fromLink); };
  }, [keep]);

  const id = saved?.id, token = saved?.token;
  const chatting = open && view === 'chat';
  useEffect(() => {
    if (!id || !token) return;
    let alive = true;
    const load = async () => {
      if (document.hidden) return;
      const j = await call(`/${id}${chatting ? '?aberta=1' : ''}`, token);
      if (!alive) return;
      if (j.ok) setTicket(j.ticket);
      else if (j.status === 404) { keep(null); setTicket(null); setView((v) => (v === 'chat' ? 'home' : v)); }
    };
    load();
    const t = setInterval(load, chatting ? 7_000 : 60_000);
    document.addEventListener('visibilitychange', load);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, [id, token, chatting, call, keep]);

  const total = ticket?.messages.length ?? 0;
  const answers = ticket?.messages.filter((m) => m.from === 'team').length ?? 0;
  const news = Math.max(0, answers - (saved?.seen ?? 0));
  useEffect(() => {
    if (!chatting) return;
    end.current?.scrollIntoView({ block: 'end' });
    if (saved && answers !== saved.seen) keep({ ...saved, seen: answers });
  }, [chatting, total, answers, saved, keep]);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  const go = (v: View) => { setError(''); setView(v); };
  function toForm() {
    const m = window.location.pathname.match(/\/rastreio\/([^/]+)/);
    if (m && !form.code) setForm((f) => ({ ...f, code: decodeURIComponent(m[1]).toUpperCase() }));
    go('form');
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const j = await call('', undefined, { ...form, topic: topic === null ? '' : faq[topic].q });
    setBusy(false);
    if (!j.ok) return setError(j.error || 'Não foi possível enviar.');
    setTicket(j.ticket);
    keep({ id: j.ticket.id, token: j.token, seen: 0 });
    setForm((f) => ({ ...f, text: '' }));
    setView('chat');
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!saved || !draft.trim() || busy) return;
    setBusy(true); setError('');
    const j = await call(`/${saved.id}`, saved.token, { text: draft });
    setBusy(false);
    if (!j.ok) return setError(j.error || 'Não foi possível enviar.');
    setTicket(j.ticket);
    setDraft('');
  }

  const back = view === 'home' ? null : () => go(view === 'form' && topic !== null ? 'answer' : 'home');

  return (
    <>
      {open && (
        <div ref={panel} tabIndex={-1} role="dialog" aria-label={`SAC ${name}`}
          className="fixed z-50 inset-x-3 bottom-3 sm:inset-x-auto sm:right-6 sm:bottom-24 sm:w-[384px] h-[min(620px,calc(100dvh-24px))] sm:h-[min(620px,calc(100dvh-128px))] bg-white rounded-2xl shadow-[0_24px_70px_-12px_rgba(7,26,53,.45)] ring-1 ring-slate-900/10 flex flex-col overflow-hidden outline-none">
          <div className="bg-rn-navy text-white px-4 h-[68px] shrink-0 flex items-center gap-3">
            {back
              ? <button type="button" onClick={back} aria-label="Voltar" className="w-9 h-9 -ml-1.5 rounded-lg hover:bg-white/10 flex items-center justify-center"><ArrowLeft className="w-5 h-5" /></button>
              : <span className="w-10 h-10 rounded-full bg-rn flex items-center justify-center shrink-0"><Headset className="w-5 h-5" /></span>}
            <div className="min-w-0 flex-1">
              <div className="text-[15.5px] font-bold leading-tight">SAC</div>
              <div className="text-[12.5px] text-white/65 truncate">{view === 'chat' && ticket ? `Protocolo ${ticket.id}` : name}</div>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="w-9 h-9 -mr-1.5 rounded-lg hover:bg-white/10 flex items-center justify-center"><X className="w-5 h-5" /></button>
          </div>

          {view === 'home' && (
            <>
              <div className="flex-1 overflow-y-auto overscroll-contain">
                <div className="px-5 pt-5 pb-3">
                  <h2 className="text-[19px] font-extrabold tracking-tight text-rn-navy">Como podemos ajudar?</h2>
                  <p className="text-[13.5px] text-slate-500 mt-0.5">Veja as dúvidas mais comuns ou fale com o atendimento.</p>
                </div>
                {saved && (
                  <button type="button" onClick={() => go('chat')} className="mx-5 mb-3 w-[calc(100%-40px)] rounded-xl bg-rn-light px-4 py-3 text-left flex items-center gap-3">
                    <MessageCircle className="w-5 h-5 text-rn shrink-0" />
                    <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-rn-navy">Continuar sua conversa</span><span className="block text-[12.5px] text-slate-500">{news > 0 ? 'Você tem uma resposta nova' : `Protocolo ${saved.id}`}</span></span>
                    {news > 0 && <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />}
                  </button>
                )}
                <ul className="border-t border-slate-100 divide-y divide-slate-100">
                  {faq.map((f, i) => (
                    <li key={f.q}>
                      <button type="button" onClick={() => { setTopic(i); setSolved(false); go('answer'); }} className="w-full px-5 py-3.5 flex items-center gap-3 text-left text-[14.5px] text-rn-navy hover:bg-slate-50">
                        <span className="flex-1">{f.q}</span><ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-4 border-t border-slate-100"><button type="button" onClick={() => { setTopic(null); if (saved && !ticket?.closed) go('chat'); else toForm(); }} className={`w-full ${primary}`}>Falar com o atendimento</button></div>
            </>
          )}

          {view === 'answer' && topic !== null && (
            <div className="flex-1 overflow-y-auto overscroll-contain p-5">
              <h2 className="text-[18px] font-bold text-rn-navy leading-snug">{faq[topic].q}</h2>
              <p className="mt-2.5 text-[14.5px] leading-relaxed text-slate-600">{faq[topic].a}</p>
              <div className="mt-6 pt-5 border-t border-slate-100">
                {solved
                  ? <p role="status" className="flex items-center gap-2 text-[14px] font-medium text-emerald-700"><Check className="w-4 h-4" /> Que bom! Se precisar, é só chamar.</p>
                  : (
                    <>
                      <p className="text-[14px] font-semibold text-rn-navy">Isso resolveu a sua dúvida?</p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setSolved(true)} className="h-11 rounded-lg border border-slate-300 text-[14px] font-semibold text-slate-700 hover:bg-slate-50">Resolveu</button>
                        <button type="button" onClick={() => (saved && !ticket?.closed ? go('chat') : toForm())} className={primary}>Ainda não</button>
                      </div>
                    </>
                  )}
              </div>
            </div>
          )}

          {view === 'form' && (
            <form onSubmit={start} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-3.5">
                <div>
                  <h2 className="text-[18px] font-bold text-rn-navy">Fale com o atendimento</h2>
                  <p className="text-[13.5px] text-slate-500 mt-0.5">A resposta chega aqui e no seu e-mail.</p>
                </div>
                <label className="block"><span className="block text-[13px] font-medium text-slate-700 mb-1">Nome</span><input required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`${input} h-11`} /></label>
                <label className="block"><span className="block text-[13px] font-medium text-slate-700 mb-1">E-mail</span><input required type="email" maxLength={160} autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={`${input} h-11`} /></label>
                <label className="block"><span className="block text-[13px] font-medium text-slate-700 mb-1">Código de rastreio <span className="text-slate-400 font-normal">(se tiver)</span></span><input maxLength={40} autoComplete="off" autoCapitalize="characters" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="RN0000000000" className={`${input} h-11 font-mono`} /></label>
                <label className="block"><span className="block text-[13px] font-medium text-slate-700 mb-1">Sua dúvida</span><textarea required minLength={3} maxLength={2000} rows={4} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} className={`${input} py-2.5 resize-none`} /></label>
                <input tabIndex={-1} aria-hidden="true" autoComplete="off" value={form.site} onChange={(e) => setForm({ ...form, site: e.target.value })} className="absolute -left-[9999px] w-px h-px opacity-0" />
                {error && <p role="alert" className="text-[13.5px] text-rose-600">{error}</p>}
              </div>
              <div className="p-4 border-t border-slate-100"><button disabled={busy} className={`w-full ${primary}`}>{busy ? 'Enviando…' : 'Enviar'}</button></div>
            </form>
          )}

          {view === 'chat' && (
            <>
              <div className="flex-1 overflow-y-auto overscroll-contain bg-[#f4f6fa] px-4 py-4 space-y-3" aria-live="polite">
                {!ticket && <p className="text-center text-[13.5px] text-slate-500 py-8">Carregando a conversa…</p>}
                {ticket?.messages.map((m, i) => (
                  <div key={m.id}>
                    <div className={`flex ${m.from === 'client' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap break-words ${m.from === 'client' ? 'bg-rn text-white rounded-br-md' : 'bg-white text-rn-navy ring-1 ring-slate-200 rounded-bl-md'}`}>{m.text}</div>
                    </div>
                    <div className={`mt-1 text-[11.5px] text-slate-500 ${m.from === 'client' ? 'text-right' : ''}`}>{m.from === 'team' ? 'Atendimento · ' : ''}{time(m.at)}</div>
                    {i === 0 && total === 1 && <p className="mt-4 rounded-xl bg-white ring-1 ring-slate-200 px-4 py-3 text-[13.5px] leading-relaxed text-slate-600">Recebemos a sua mensagem. Pode fechar esta janela: a resposta também vai para o seu e-mail.</p>}
                  </div>
                ))}
                {ticket?.closed && <p className="text-center text-[13px] text-slate-500 pt-2">Atendimento encerrado. Escreva para reabrir ou <button type="button" onClick={() => { keep(null); setTicket(null); setTopic(null); toForm(); }} className="font-semibold text-rn">abra um novo</button>.</p>}
                <div ref={end} />
              </div>
              <form onSubmit={send} className="p-3 border-t border-slate-100">
                {error && <p role="alert" className="text-[13px] text-rose-600 px-1 pb-2">{error}</p>}
                <div className="flex items-end gap-2">
                  <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} rows={1} placeholder="Escreva a mensagem" aria-label="Mensagem"
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(); } }}
                    className={`${input} py-2.5 min-h-[44px] max-h-32 resize-none [field-sizing:content]`} />
                  <button aria-label="Enviar" disabled={busy || !draft.trim()} className="w-11 h-11 shrink-0 rounded-lg bg-rn hover:bg-rn-dark text-white flex items-center justify-center disabled:opacity-50"><Send className="w-5 h-5" /></button>
                </div>
              </form>
            </>
          )}
        </div>
      )}

      <button type="button" onClick={() => { if (!open && news > 0) setView('chat'); setOpen((v) => !v); }} aria-label={open ? 'Fechar o SAC' : news > 0 ? 'Abrir o SAC, há uma resposta nova' : 'Abrir o SAC'} aria-expanded={open}
        className={`fixed z-40 right-4 bottom-4 sm:right-6 sm:bottom-6 w-[60px] h-[60px] rounded-full bg-rn hover:bg-rn-dark text-white shadow-[0_12px_30px_-6px_rgba(18,87,224,.7)] ring-4 ring-white/70 items-center justify-center ${open ? 'hidden sm:flex' : 'flex'}`}>
        {open ? <X className="w-6 h-6" /> : <Headset className="w-7 h-7" />}
        {!open && news > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[22px] h-[22px] px-1 rounded-full bg-rose-500 ring-2 ring-white text-[12px] font-bold flex items-center justify-center">{news}</span>}
      </button>
    </>
  );
}
