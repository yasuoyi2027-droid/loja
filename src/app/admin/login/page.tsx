'use client';
import '@fontsource-variable/inter';
import { useState } from 'react';
import { ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle, Lock, ShieldCheck, Smartphone } from 'lucide-react';

export default function LoginPage() {
  const [p, setP] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'senha' | 'codigo'>('senha');
  const [recovery, setRecovery] = useState(false);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr('');
    setBusy(true);
    try {
      const res = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: p, code: step === 'codigo' ? code : '' }) });
      const j = await res.json().catch(() => ({}));
      if (j.ok) { window.location.href = '/admin'; return; }
      if (j.need === 'code' && step === 'senha') { setStep('codigo'); setBusy(false); return; }
      if (res.status === 401 && j.need !== 'code') { setStep('senha'); setCode(''); }
      setErr(j.error || (res.status === 429 ? 'Muitas tentativas. Aguarde alguns minutos.' : 'Senha incorreta.'));
    } catch {
      setErr('Sem conexão com o servidor.');
    }
    setBusy(false);
  }

  return (
    <div className="admin-root min-h-screen bg-[#0b1120] flex items-center justify-center p-4 relative overflow-hidden">
      <div aria-hidden className="absolute -top-40 -right-32 w-[520px] h-[520px] rounded-full bg-brand/25 blur-[120px]" />
      <div aria-hidden className="absolute -bottom-48 -left-40 w-[520px] h-[520px] rounded-full bg-blue-500/15 blur-[120px]" />

      <div className="relative w-full max-w-[400px]">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ff7a4d] to-brand flex items-center justify-center text-white font-extrabold text-[20px] shadow-lg shadow-brand/40">A</span>
          <div>
            <div className="text-white font-semibold text-[17px] leading-tight">AchadinhoShow</div>
            <div className="text-slate-400 text-[12.5px] leading-tight">Painel da loja</div>
          </div>
        </div>

        <form onSubmit={submit} className="bg-white rounded-2xl p-7 shadow-2xl">
          <h1 className="text-[20px] font-bold tracking-tight text-slate-900">{step === 'senha' ? 'Entrar no painel' : 'Confirme que é você'}</h1>
          <p className="text-[13.5px] text-slate-500 mt-1">
            {step === 'senha' ? 'Digite a senha de administrador para continuar.' : recovery ? 'Digite um dos códigos de recuperação que você guardou. Cada um funciona uma vez.' : 'Digite o código de 6 números que aparece no aplicativo autenticador.'}
          </p>

          {step === 'codigo' && (
            <div className="mt-6">
              <label className="block">
                <span className="block text-[13px] font-medium text-slate-700 mb-1.5">{recovery ? 'Código de recuperação' : 'Código do autenticador'}</span>
                <span className="relative block">
                  <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    key={recovery ? 'r' : 'c'}
                    value={code}
                    onChange={(e) => setCode(recovery ? e.target.value.toUpperCase().slice(0, 12) : e.target.value.replace(/\D/g, '').slice(0, 6))}
                    autoFocus
                    inputMode={recovery ? 'text' : 'numeric'}
                    autoComplete="one-time-code"
                    placeholder={recovery ? 'XXXXX-XXXXX' : '000000'}
                    aria-invalid={!!err}
                    className={`w-full h-12 pl-9 pr-3 rounded-lg border text-[18px] font-mono tracking-[0.25em] outline-none transition focus:ring-4 placeholder:text-slate-300 ${err ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10' : 'border-slate-300 focus:border-brand focus:ring-brand/10'}`}
                  />
                </span>
              </label>
              <button type="button" onClick={() => { setRecovery((v) => !v); setCode(''); setErr(''); }} className="mt-2 text-[13px] font-semibold text-brand hover:underline">
                {recovery ? 'Usar o aplicativo autenticador' : 'Estou sem o celular'}
              </button>
            </div>
          )}

          <label className={step === 'senha' ? 'block mt-6' : 'hidden'}>
            <span className="block text-[13px] font-medium text-slate-700 mb-1.5">Senha</span>
            <span className="relative block">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type={show ? 'text' : 'password'}
                value={p}
                onChange={(e) => setP(e.target.value)}
                autoFocus
                autoComplete="current-password"
                aria-invalid={!!err}
                className={`w-full h-11 pl-9 pr-11 rounded-lg border text-[14px] outline-none transition focus:ring-4 ${err ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10' : 'border-slate-300 focus:border-brand focus:ring-brand/10'}`}
              />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center">
                {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </span>
          </label>
          {err && <div role="alert" className="flex items-start gap-1.5 text-[13px] text-rose-600 mt-2"><CircleAlert className="w-4 h-4 shrink-0 mt-px" />{err}</div>}

          <button type="submit" disabled={busy || !p || (step === 'codigo' && code.length < (recovery ? 10 : 6))} className="mt-5 w-full h-11 rounded-lg bg-brand hover:bg-brand-dark text-white text-[14.5px] font-semibold flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50">
            {busy ? <LoaderCircle className="w-4 h-4 animate-spin" /> : null}
            {busy ? 'Entrando…' : 'Entrar'}
            {!busy && <ArrowRight className="w-4 h-4" />}
          </button>

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-2.5 text-[12.5px] text-slate-500 leading-snug">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-px" />
            A sessão expira em 8 horas. Depois de várias tentativas erradas o acesso fica bloqueado por 10 minutos.
          </div>
        </form>

        <a href="/" className="block text-center text-[13px] text-slate-400 hover:text-white mt-5">← Voltar para a loja</a>
      </div>
    </div>
  );
}
