'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { ArrowRight, Check, Copy, Link2, RefreshCw, Search } from 'lucide-react';
import { looksLikeRnCode, normalizeCode } from '@/lib/tracking';

/** Campo de busca do rastreio. Valida o formato do código antes de consultar. */
export function TrackSearch({ initial = '', size = 'lg', autoFocus = false }: { initial?: string; size?: 'lg' | 'md'; autoFocus?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const lg = size === 'lg';

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const c = normalizeCode(code);
    if (!c) return setError('Digite o código de rastreio.');
    // código curto demais nem vai ao servidor; dígito errado o servidor confere (e explica na página)
    if (looksLikeRnCode(c) && c.length < 12) return setError(`O código tem 12 caracteres (RN + 10 números). Você digitou ${c.length}.`);
    setError('');
    // no domínio próprio o site fica na raiz
    const base = window.location.pathname.startsWith('/transportadora') ? '/transportadora' : '';
    start(() => router.push(`${base}/rastreio/${encodeURIComponent(c)}`));
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className={`flex items-stretch bg-white rounded-xl shadow-lg ring-1 ${error ? 'ring-rose-400' : 'ring-black/5 focus-within:ring-2 focus-within:ring-rn'} ${lg ? 'p-1.5' : 'p-1'}`}>
        <span className={`flex items-center text-slate-400 ${lg ? 'pl-3.5' : 'pl-2.5'}`}><Search className={lg ? 'w-5 h-5' : 'w-4 h-4'} /></span>
        <input
          value={code}
          onChange={(e) => { setCode(e.target.value.toUpperCase()); if (error) setError(''); }}
          placeholder="RN0000000000"
          aria-label="Código de rastreio"
          aria-invalid={!!error}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocus}
          maxLength={40}
          className={`flex-1 min-w-0 bg-transparent outline-none font-mono tracking-wide text-rn-navy placeholder:text-slate-400 ${lg ? 'px-3 text-[17px] h-12' : 'px-2.5 text-[14px] h-10'}`}
        />
        <button
          type="submit"
          disabled={pending}
          className={`shrink-0 rounded-lg bg-rn hover:bg-rn-dark text-white font-semibold flex items-center gap-2 disabled:opacity-70 transition-colors ${lg ? 'px-5 sm:px-6 text-[15px]' : 'px-4 text-[13.5px]'}`}
        >
          {pending ? <RefreshCw className="w-4 h-4 animate-spin" /> : null}
          Rastrear
          {!pending && lg && <ArrowRight className="w-4 h-4 hidden sm:block" />}
        </button>
      </div>
      {error && <p role="alert" className={`mt-2 text-[13px] font-medium ${lg ? 'text-rose-200' : 'text-rose-600'}`}>{error}</p>}
    </form>
  );
}

function useCopied() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* navegador bloqueou a área de transferência: o texto continua visível para copiar à mão */
    }
  };
  return { copied, copy };
}

export function CopyCode({ code }: { code: string }) {
  const { copied, copy } = useCopied();
  return (
    <button type="button" onClick={() => copy(code)} className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[12.5px] font-semibold text-slate-600 hover:bg-slate-50">
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copiado' : 'Copiar'}
    </button>
  );
}

export function TrackActions() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { copied, copy } = useCopied();
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={() => start(() => router.refresh())} disabled={pending} className="h-10 rounded-lg bg-rn hover:bg-rn-dark text-white text-[13.5px] font-semibold flex items-center justify-center gap-2 disabled:opacity-70">
        <RefreshCw className={`w-4 h-4 ${pending ? 'animate-spin' : ''}`} /> {pending ? 'Atualizando…' : 'Atualizar'}
      </button>
      <button type="button" onClick={() => copy(window.location.href)} className="h-10 rounded-lg border border-slate-300 bg-white text-[13.5px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2">
        {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Link2 className="w-4 h-4" />} {copied ? 'Link copiado' : 'Copiar link'}
      </button>
    </div>
  );
}
