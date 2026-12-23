'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check, CircleAlert, CircleCheck, CircleX, Copy, Eye, EyeOff, Info, LoaderCircle, RefreshCw, TriangleAlert,
  type LucideIcon,
} from 'lucide-react';

export type Icon = LucideIcon;

/** fetch JSON para o admin: sessão expirada volta para o login. */
export async function api<T = any>(url: string, body?: unknown): Promise<T & { ok?: boolean; error?: string }> {
  try {
    const res = await fetch(url, body === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.status === 401) {
      window.location.href = '/admin/login';
      return { ok: false, error: 'Sessão expirada.' } as any;
    }
    const j = await res.json().catch(() => null);
    if (!j) return { ok: false, error: `Erro ${res.status} no servidor.` } as any;
    return j;
  } catch {
    return { ok: false, error: 'Sem conexão com o servidor.' } as any;
  }
}

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ───────────────────────── Estrutura ───────────────────────── */

export function PageHeader({ title, desc, icon: Ico, children }: { title: string; desc?: string; icon?: Icon; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-3 mb-6">
      {Ico && (
        <span className="hidden sm:flex w-11 h-11 rounded-xl bg-white border border-slate-200 shadow-sm items-center justify-center text-brand shrink-0">
          <Ico className="w-5 h-5" strokeWidth={2} />
        </span>
      )}
      <div className="flex-1 min-w-[220px]">
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900 leading-tight">{title}</h1>
        {desc && <p className="text-[13.5px] text-slate-500 mt-1 max-w-2xl leading-relaxed">{desc}</p>}
      </div>
      {children && <div className="flex flex-wrap max-w-full items-center gap-2">{children}</div>}
    </div>
  );
}

export const cardBase = 'bg-white border border-slate-200/80 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)]';

export function Card({
  title, desc, icon: Ico, action, children, className = '', flush,
}: {
  title?: string; desc?: string; icon?: Icon; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean;
}) {
  const hasHead = !!(title || desc || action);
  return (
    <section className={cx(cardBase, className)}>
      {hasHead && (
        <header className="flex items-start gap-3 px-5 pt-5">
          {Ico && (
            <span className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Ico className="w-[18px] h-[18px]" />
            </span>
          )}
          <div className="flex-1 min-w-0">
            {title && <h2 className="text-[15px] font-semibold text-slate-900 leading-snug">{title}</h2>}
            {desc && <p className="text-[13px] text-slate-500 mt-0.5 leading-snug">{desc}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cx(flush ? '' : 'px-5 pb-5', hasHead ? (flush ? 'mt-4' : 'pt-4') : flush ? '' : 'pt-5')}>{children}</div>
    </section>
  );
}

const STAT_TONE = {
  brand: 'bg-orange-50 text-brand',
  green: 'bg-emerald-50 text-emerald-600',
  blue: 'bg-blue-50 text-blue-600',
  amber: 'bg-amber-50 text-amber-600',
  violet: 'bg-violet-50 text-violet-600',
  slate: 'bg-slate-100 text-slate-600',
};

/** Cartão de métrica. `delta` em % (positivo/negativo) comparando com o período anterior. */
export function Stat({
  label, value, sub, icon: Ico, tone = 'slate', delta,
}: {
  label: string; value: string; sub?: string; icon: Icon; tone?: keyof typeof STAT_TONE; delta?: number | null;
}) {
  return (
    <div className={cx(cardBase, 'p-4 sm:p-5')}>
      <div className="flex items-center gap-2.5">
        <span className={cx('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', STAT_TONE[tone])}>
          <Ico className="w-[18px] h-[18px]" />
        </span>
        <span className="text-[13px] font-medium text-slate-500 leading-tight">{label}</span>
      </div>
      <div className="mt-3 flex items-end gap-2 flex-wrap">
        <span className="text-[21px] sm:text-[26px] font-bold tracking-tight text-slate-900 leading-none tabular-nums whitespace-nowrap">{value}</span>
        {typeof delta === 'number' && Number.isFinite(delta) && (
          <span className={cx('text-[12px] font-semibold px-1.5 py-0.5 rounded-md mb-0.5', delta >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}>
            {delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(0)}%
          </span>
        )}
      </div>
      {sub && <div className="text-[12px] text-slate-500 mt-1.5">{sub}</div>}
    </div>
  );
}

export function EmptyState({ icon: Ico, title, desc, children }: { icon: Icon; title: string; desc?: string; children?: React.ReactNode }) {
  return (
    <div className="py-12 px-6 text-center">
      <span className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
        <Ico className="w-6 h-6" />
      </span>
      <div className="mt-3 text-[14px] font-semibold text-slate-800">{title}</div>
      {desc && <p className="text-[13px] text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">{desc}</p>}
      {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
    </div>
  );
}

/* ───────────────────────── Formulários ───────────────────────── */

export const inputCls =
  'w-full bg-white border border-slate-300 rounded-lg px-3 h-10 text-[14px] text-slate-900 placeholder:text-slate-400 outline-none transition ' +
  'focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:bg-slate-50 disabled:text-slate-500';

export function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <span className="flex items-baseline gap-2 mb-1.5">
      <span className="text-[13px] font-medium text-slate-700">{children}</span>
      {hint && <span className="text-[12px] text-slate-400">{hint}</span>}
    </span>
  );
}

export function Field({
  label, hint, value, onChange, type = 'text', placeholder, mono, disabled, icon: Ico, error, ok, suffix, maxLength, autoComplete = 'off', inputMode, autoFocus,
}: {
  label: string; hint?: React.ReactNode; value: string | number | undefined; onChange: (v: string) => void;
  type?: string; placeholder?: string; mono?: boolean; disabled?: boolean; icon?: Icon; error?: string; ok?: string; suffix?: React.ReactNode; maxLength?: number;
  autoComplete?: string; inputMode?: 'numeric' | 'decimal' | 'text'; autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  const secret = type === 'password';
  // Chave de API não é senha: num campo do tipo senha, o navegador pode preencher sozinho a senha salva do painel por cima da
  // chave. Por isso é texto coberto por bolinhas. Senhas de verdade informam o próprio autoComplete e seguem como senha.
  const apiKey = secret && autoComplete === 'off';
  return (
    <label className="block">
      <Label>{label}</Label>
      <span className="relative block">
        {Ico && <Ico className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />}
        <input
          type={secret ? (show || apiKey ? 'text' : 'password') : type}
          style={apiKey && !show ? ({ WebkitTextSecurity: 'disc' } as React.CSSProperties) : undefined}
          {...(apiKey ? { 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true, autoCapitalize: 'none', autoCorrect: 'off' } : {})}
          value={value ?? ''}
          disabled={disabled}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete={autoComplete}
          inputMode={inputMode}
          autoFocus={autoFocus}
          spellCheck={false}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
          className={cx(inputCls, (mono || secret) && 'font-mono text-[13px]', Ico && 'pl-9', (secret || !!suffix) && 'pr-11',
            error && 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10', ok && !error && 'border-emerald-400')}
        />
        {secret && (
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ocultar' : 'Mostrar'}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center">
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
        {!secret && suffix && <span className="absolute right-2 top-1/2 -translate-y-1/2">{suffix}</span>}
      </span>
      {error ? (
        <span className="flex items-center gap-1 text-[12px] text-rose-600 mt-1.5"><CircleAlert className="w-3.5 h-3.5 shrink-0" />{error}</span>
      ) : ok ? (
        <span className="flex items-center gap-1 text-[12px] text-emerald-600 mt-1.5"><CircleCheck className="w-3.5 h-3.5 shrink-0" />{ok}</span>
      ) : hint ? (
        <span className="block text-[12px] text-slate-500 mt-1.5 leading-snug">{hint}</span>
      ) : null}
    </label>
  );
}

export function Select({ label, value, onChange, children, disabled }: { label?: string; value: string; onChange: (v: string) => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, 'pr-8 cursor-pointer')}>
        {children}
      </select>
    </label>
  );
}

/** Interruptor liga/desliga. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-50',
        checked ? 'bg-brand' : 'bg-slate-300')}
    >
      <span className={cx('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
    </button>
  );
}

/** Linha com título, descrição e interruptor. */
export function Toggle({ label, desc, checked, onChange, icon: Ico }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void; icon?: Icon }) {
  return (
    <div className="flex items-center gap-3 py-3">
      {Ico && (
        <span className={cx('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', checked ? 'bg-orange-50 text-brand' : 'bg-slate-100 text-slate-400')}>
          <Ico className="w-[18px] h-[18px]" />
        </span>
      )}
      <div className="flex-1 min-w-0">
        <div className="text-[14px] font-medium text-slate-900">{label}</div>
        {desc && <div className="text-[12.5px] text-slate-500 leading-snug">{desc}</div>}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

export function Btn({
  children, onClick, variant = 'primary', busy, disabled, type = 'button', small, icon: Ico, href, target,
}: {
  children: React.ReactNode; onClick?: () => void; variant?: 'primary' | 'outline' | 'ghost' | 'danger' | 'dark';
  busy?: boolean; disabled?: boolean; type?: 'button' | 'submit'; small?: boolean; icon?: Icon; href?: string; target?: string;
}) {
  const v = {
    primary: 'bg-brand text-white shadow-sm hover:bg-brand-dark',
    dark: 'bg-slate-900 text-white shadow-sm hover:bg-slate-800',
    outline: 'border border-slate-300 text-slate-700 bg-white shadow-sm hover:bg-slate-50',
    ghost: 'text-slate-600 hover:bg-slate-100',
    danger: 'text-rose-700 border border-rose-200 bg-white hover:bg-rose-50',
  }[variant];
  const cls = cx(v, small ? 'text-[13px] px-3 h-8 gap-1.5' : 'text-[14px] px-4 h-10 gap-2',
    'inline-flex items-center justify-center font-semibold rounded-lg transition whitespace-nowrap outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-50 disabled:cursor-not-allowed');
  const inner = (
    <>
      {busy ? <LoaderCircle className={cx(small ? 'w-3.5 h-3.5' : 'w-4 h-4', 'animate-spin')} /> : Ico ? <Ico className={small ? 'w-3.5 h-3.5' : 'w-4 h-4'} /> : null}
      {children}
    </>
  );
  if (href) return <a href={href} target={target} rel={target ? 'noreferrer' : undefined} className={cls}>{inner}</a>;
  return <button type={type} onClick={onClick} disabled={disabled || busy} className={cls}>{inner}</button>;
}

/* ───────────────────────── Indicadores ───────────────────────── */

export function Badge({ children, tone }: { children: React.ReactNode; tone: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-[12px] font-semibold pl-2 pr-2.5 py-0.5 rounded-full whitespace-nowrap', tone)}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {children}
    </span>
  );
}

/** Selo de estado de integração: conectado, pendente, desligado. */
export function Pill({ tone, children }: { tone: 'ok' | 'warn' | 'off' | 'error'; children: React.ReactNode }) {
  const t = {
    ok: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    warn: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    off: 'bg-slate-100 text-slate-600 ring-slate-500/20',
    error: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  }[tone];
  const dot = { ok: 'bg-emerald-500', warn: 'bg-amber-500', off: 'bg-slate-400', error: 'bg-rose-500' }[tone];
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-[12px] font-semibold px-2 py-0.5 rounded-full ring-1 ring-inset whitespace-nowrap', t)}>
      <span className={cx('w-1.5 h-1.5 rounded-full', dot)} />
      {children}
    </span>
  );
}

export function Notice({ tone = 'info', title, children }: { tone?: 'info' | 'warn' | 'ok' | 'error'; title?: string; children: React.ReactNode }) {
  const t = {
    info: { box: 'bg-blue-50 border-blue-200 text-blue-900', ico: 'text-blue-600', I: Info },
    warn: { box: 'bg-amber-50 border-amber-200 text-amber-900', ico: 'text-amber-600', I: TriangleAlert },
    ok: { box: 'bg-emerald-50 border-emerald-200 text-emerald-900', ico: 'text-emerald-600', I: CircleCheck },
    error: { box: 'bg-rose-50 border-rose-200 text-rose-900', ico: 'text-rose-600', I: CircleX },
  }[tone];
  return (
    <div className={cx('border rounded-xl px-4 py-3 text-[13px] leading-relaxed flex gap-3', t.box)}>
      <t.I className={cx('w-[18px] h-[18px] shrink-0 mt-0.5', t.ico)} />
      <div className="min-w-0">
        {title && <div className="font-semibold mb-0.5">{title}</div>}
        {children}
      </div>
    </div>
  );
}

/** Controle segmentado (abas pequenas). */
export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto no-scrollbar bg-slate-100 rounded-lg p-1 gap-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cx('h-8 px-3 rounded-md text-[13px] font-medium whitespace-nowrap transition flex items-center gap-1.5',
            value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
        >
          {o.label}
          {typeof o.count === 'number' && (
            <span className={cx('text-[11px] font-semibold px-1.5 rounded-full tabular-nums', value === o.value ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-600')}>{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function CopyBtn({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1600); }, () => {})}
      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-[13px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50 whitespace-nowrap"
    >
      {done ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
      {done ? 'Copiado' : label}
    </button>
  );
}

/** Iniciais em um círculo colorido (cor estável por nome). */
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const parts = (name || '?').trim().split(/\s+/);
  const ini = ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
  const tones = ['bg-blue-100 text-blue-700', 'bg-emerald-100 text-emerald-700', 'bg-violet-100 text-violet-700', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-700', 'bg-cyan-100 text-cyan-700'];
  let h = 0;
  for (const c of name || '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span className={cx('rounded-full flex items-center justify-center font-semibold shrink-0', tones[h % tones.length])} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {ini}
    </span>
  );
}

/* ───────────────────────── Feedback ───────────────────────── */

export function useToast() {
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'error' } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((msg: string, tone: 'ok' | 'error' = 'ok') => {
    clearTimeout(timer.current);
    setToast({ msg, tone });
    timer.current = setTimeout(() => setToast(null), tone === 'error' ? 6000 : 3000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const node = toast ? (
    <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 sm:left-auto sm:right-5 sm:translate-x-0 z-[60] w-[calc(100%-2rem)] sm:w-auto sm:max-w-sm bg-slate-900 text-white rounded-xl shadow-2xl px-4 py-3 text-[13.5px] flex items-start gap-2.5">
      {toast.tone === 'ok' ? <CircleCheck className="w-[18px] h-[18px] text-emerald-400 shrink-0 mt-px" /> : <CircleAlert className="w-[18px] h-[18px] text-rose-400 shrink-0 mt-px" />}
      <span className="leading-snug">{toast.msg}</span>
    </div>
  ) : null;
  return { show, node };
}

/** Barra fixa que aparece quando há alterações não salvas. */
export function SaveBar({ dirty, saving, onSave, onDiscard }: { dirty: boolean; saving?: boolean; onSave: () => void; onDiscard?: () => void }) {
  if (!dirty) return null;
  return (
    <div className="fixed bottom-4 inset-x-0 z-40 px-4 lg:pl-[276px] pointer-events-none">
      <div className="pointer-events-auto mx-auto max-w-xl bg-slate-900 text-white rounded-2xl shadow-2xl pl-4 pr-2 py-2 flex items-center gap-3">
        <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0 animate-pulse" />
        <span className="flex-1 text-[13.5px] font-medium">Alterações não salvas</span>
        {onDiscard && (
          <button type="button" onClick={onDiscard} disabled={saving} className="h-9 px-3 rounded-lg text-[13px] font-semibold text-slate-300 hover:bg-white/10">Descartar</button>
        )}
        <button type="button" onClick={onSave} disabled={saving} className="h-9 px-4 rounded-lg bg-brand hover:bg-brand-dark text-[13px] font-semibold flex items-center gap-2 disabled:opacity-60">
          {saving && <LoaderCircle className="w-4 h-4 animate-spin" />}
          Salvar
        </button>
      </div>
    </div>
  );
}

/** Carrega a configuração e salva uma seção por vez. */
export function useConfig() {
  const [cfg, setCfg] = useState<any>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  /** mensagem do último salvamento que falhou */
  const lastError = useRef('');

  const load = useCallback(async () => {
    setError('');
    const j = await api('/api/admin/config');
    if (!j || j.ok === false || !j.gateway) {
      setError(j?.error || 'Não foi possível carregar a configuração.');
      return;
    }
    setCfg(j);
    setDirty(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  // avisa antes de sair da página com alterações pendentes
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const patch = useCallback((section: string, values: Record<string, any>) => {
    setCfg((c: any) => ({ ...c, [section]: { ...c[section], ...values } }));
    setDirty(true);
  }, []);

  const save = useCallback(async (section: string, current?: any): Promise<boolean> => {
    setSaving(true);
    const source = current ?? cfg;
    const j = await api('/api/admin/config', { [section]: source[section] });
    setSaving(false);
    if (!j.ok) { lastError.current = j.error || 'Não foi possível salvar.'; return false; }
    lastError.current = '';
    setCfg(j.config);
    setDirty(false);
    setError('');
    return true;
  }, [cfg]);

  return { cfg, patch, save, saving, dirty, error, reload: load, lastError };
}

/** Janela para ações que pedem atenção (confirmar senha, registrar reembolso). */
export function Modal({ title, desc, onClose, children }: { title: string; desc?: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full sm:max-w-[460px] max-h-[92vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl p-6">
        <h2 className="text-[17px] font-bold tracking-tight text-slate-900">{title}</h2>
        {desc && <p className="text-[13.5px] text-slate-500 mt-1 leading-relaxed">{desc}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

export function Loading({ error, retry }: { error?: string; retry?: () => void }) {
  if (error) {
    return (
      <EmptyState icon={CircleAlert} title={error} desc="Verifique a conexão com o servidor e tente de novo.">
        {retry && <Btn variant="outline" icon={RefreshCw} onClick={retry}>Tentar novamente</Btn>}
      </EmptyState>
    );
  }
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Carregando">
      <div className="h-7 w-48 bg-slate-200 rounded-lg" />
      <div className="h-4 w-80 max-w-full bg-slate-200/70 rounded mt-3" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-7">
        <div className="h-44 bg-white border border-slate-200/80 rounded-2xl" />
        <div className="h-44 bg-white border border-slate-200/80 rounded-2xl" />
      </div>
      <div className="h-64 bg-white border border-slate-200/80 rounded-2xl mt-4" />
    </div>
  );
}

export const money = (n: number) => 'R$ ' + (n ?? 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Lê um valor digitado em reais: "1.234,56", "451,16" ou "451.16". Inválido vira NaN. */
export const parseMoney = (v: string) => { const t = v.trim().replace(/^R\$\s*/, ''); return t === '' ? NaN : Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); };
export const moneyInput = (n: number) => n.toFixed(2).replace('.', ',');
