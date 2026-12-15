'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  DatabaseBackup, Download, History, KeyRound, Laptop, LogOut, Plus, RefreshCw, ShieldCheck, ShieldOff, Smartphone,
} from 'lucide-react';
import { api, Btn, Card, CopyBtn, Field, Loading, Modal, Notice, PageHeader, Pill, cx, useToast } from '@/components/admin/ui';

type Session = { id: string; createdAt: number; lastSeen: number; ip: string; ua: string; current: boolean };
type LogRow = { id: number; at: number; kind: string; detail: string; ip: string; n: number };
type Data = { totp: boolean; totpSince: number | null; recoveryLeft: number; ownPassword: boolean; passwordChangedAt: number | null; sessions: Session[]; log: LogRow[] };
type Backup = { name: string; size: number; at: number };
type Ask = { title: string; desc: string; cta: string; run: (auth: { password: string; code: string }) => Promise<{ ok?: boolean; error?: string }> };

const LOG: Record<string, { l: string; tone?: 'bad' | 'warn' }> = {
  login: { l: 'Entrou no painel' }, 'login-fail': { l: 'Tentativa de entrada recusada', tone: 'bad' }, logout: { l: 'Saiu do painel' },
  'totp-on': { l: 'Autenticador ligado' }, 'totp-off': { l: 'Autenticador desligado', tone: 'warn' }, 'recovery-new': { l: 'Códigos de recuperação renovados' },
  'recovery-used': { l: 'Entrou com código de recuperação', tone: 'warn' }, password: { l: 'Senha trocada', tone: 'warn' }, 'session-end': { l: 'Aparelho desconectado' },
  backup: { l: 'Cópia de segurança criada' }, 'backup-download': { l: 'Cópia de segurança baixada', tone: 'warn' }, refund: { l: 'Reembolso registrado' },
  secret: { l: 'Chave alterada', tone: 'warn' }, config: { l: 'Configuração alterada' }, catalog: { l: 'Produto alterado' },
};
const when = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const size = (b: number) => (b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
function device(ua: string) {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Aparelho';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'navegador';
  return `${os} · ${br}`;
}
const isLocal = (ip: string) => !ip || ip === '::1' || ip.startsWith('127.') || ip === '::ffff:127.0.0.1' || ip === 'local';

export default function SegurancaPage() {
  const [d, setD] = useState<Data | null>(null);
  const [backups, setBackups] = useState<Backup[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    setError('');
    const [j, b] = await Promise.all([api('/api/admin/security'), api('/api/admin/backup')]);
    if (!j.ok) return setError(j.error || 'Não foi possível carregar.');
    setD(j as any);
    if (b.ok) setBackups(b.backups);
  }, []);
  useEffect(() => { load(); }, [load]);
  const closeAsk = useCallback(() => setAsk(null), []);

  if (!d) return <Loading error={error} retry={load} />;
  const sec = (body: object) => api('/api/admin/security', body);

  const startSetup = () => setAsk({
    title: 'Ligar o autenticador', desc: 'Confirme a sua senha para começar.', cta: 'Continuar',
    run: async (a) => { const j = await sec({ action: 'totp-start', ...a }); if (j.ok) setSetup({ secret: j.secret, qr: j.qr }); return j; },
  });
  const turnOff = () => setAsk({
    title: 'Desligar o autenticador', desc: 'O painel volta a abrir só com a senha. Quem descobrir a senha entra.', cta: 'Desligar',
    run: async (a) => { const j = await sec({ action: 'totp-disable', ...a }); if (j.ok) { toast.show('Autenticador desligado.'); load(); } return j; },
  });
  const renew = () => setAsk({
    title: 'Gerar códigos novos', desc: 'Os códigos de recuperação antigos param de funcionar.', cta: 'Gerar códigos',
    run: async (a) => { const j = await sec({ action: 'recovery-renew', ...a }); if (j.ok) { setCodes(j.codes); load(); } return j; },
  });
  const download = (b: Backup) => setAsk({
    title: 'Baixar cópia de segurança', desc: 'O arquivo tem os dados dos clientes e as chaves da loja. Guarde em lugar seguro e não envie para ninguém.', cta: 'Baixar',
    run: async (a) => {
      try {
        const res = await fetch('/api/admin/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'download', name: b.name, ...a }) });
        if (!res.ok) return await res.json();
        const url = URL.createObjectURL(await res.blob());
        const el = document.createElement('a');
        el.href = url; el.download = b.name; el.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        load();
        return { ok: true };
      } catch { return { ok: false, error: 'Sem conexão com o servidor.' }; }
    },
  });
  async function newBackup() {
    setBusy('backup');
    const j = await api('/api/admin/backup', { action: 'create' });
    setBusy('');
    if (!j.ok) return toast.show(j.error || 'Não foi possível criar a cópia.', 'error');
    setBackups(j.backups);
    toast.show('Cópia criada.');
  }
  async function end(id?: string) {
    setBusy(id || 'all');
    const j = await sec(id ? { action: 'session-end', id } : { action: 'sessions-end' });
    setBusy('');
    toast.show(j.ok ? (id ? 'Aparelho desconectado.' : 'Os outros aparelhos foram desconectados.') : j.error || 'Não foi possível concluir.', j.ok ? 'ok' : 'error');
    load();
  }
  const others = d.sessions.filter((s) => !s.current).length;

  return (
    <div>
      <PageHeader icon={ShieldCheck} title="Segurança" desc="Quem entra no painel, de onde, e o que foi alterado.">
        <Pill tone={d.totp && d.ownPassword ? 'ok' : 'warn'}>{d.totp && d.ownPassword ? 'Conta protegida' : 'Proteção incompleta'}</Pill>
      </PageHeader>

      {!d.ownPassword && <div className="mb-4"><Notice tone="warn" title="Você ainda usa a senha de exemplo">Crie a sua abaixo. Fora do seu computador a senha de exemplo não funciona.</Notice></div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Aplicativo autenticador" desc="Além da senha, o painel pede um código que muda a cada 30 segundos no seu celular." icon={Smartphone} action={<Pill tone={d.totp ? 'ok' : 'off'}>{d.totp ? 'Ligado' : 'Desligado'}</Pill>}>
          {d.totp ? (
            <>
              <p className="text-[13.5px] text-slate-600">Ligado em {when(d.totpSince!)}. Restam <b className={d.recoveryLeft <= 3 ? 'text-rose-600' : 'text-slate-900'}>{d.recoveryLeft} códigos de recuperação</b>.</p>
              <div className="flex flex-wrap gap-2 mt-4">
                <Btn variant="outline" icon={RefreshCw} onClick={renew}>Gerar códigos novos</Btn>
                <Btn variant="danger" icon={ShieldOff} onClick={turnOff}>Desligar</Btn>
              </div>
            </>
          ) : (
            <>
              <p className="text-[13.5px] text-slate-600">Funciona com Google Authenticator, Microsoft Authenticator, 2FAS e outros. Leva um minuto.</p>
              <div className="mt-4"><Btn icon={ShieldCheck} onClick={startSetup}>Ligar autenticador</Btn></div>
            </>
          )}
        </Card>
        <PasswordCard totp={d.totp} changedAt={d.passwordChangedAt} onDone={() => { toast.show('Senha trocada. Os outros aparelhos foram desconectados.'); load(); }} />
      </div>

      <div className="mt-4">
        <Card title="Aparelhos conectados" desc="Cada entrada vale por 8 horas." icon={Laptop} flush
          action={others > 0 ? <Btn small variant="outline" icon={LogOut} busy={busy === 'all'} onClick={() => end()}>Desconectar os outros</Btn> : undefined}>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {d.sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] font-medium text-slate-900 flex flex-wrap items-center gap-2">{device(s.ua)}{s.current && <Pill tone="ok">Este aparelho</Pill>}</div>
                  <div className="text-[12.5px] text-slate-500">{isLocal(s.ip) ? 'Este computador' : `IP ${s.ip}`} · entrou {when(s.createdAt)} · visto {when(s.lastSeen)}</div>
                </div>
                {!s.current && <Btn small variant="danger" busy={busy === s.id} onClick={() => end(s.id)}>Desconectar</Btn>}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start mt-4">
        <Card title="Cópias de segurança" desc="Uma por dia, automática. Ficam as 14 mais novas." icon={DatabaseBackup} flush
          action={<Btn small variant="outline" icon={Plus} busy={busy === 'backup'} onClick={newBackup}>Criar agora</Btn>}>
          <ul className="divide-y divide-slate-100 border-t border-slate-100 max-h-[380px] overflow-y-auto">
            {backups.length === 0 && <li className="px-5 py-6 text-[13.5px] text-slate-500 text-center">Nenhuma cópia ainda.</li>}
            {backups.map((b) => (
              <li key={b.name} className="flex items-center gap-3 px-5 py-2.5">
                <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium text-slate-900">{when(b.at)}</div><div className="text-[12px] text-slate-500">{size(b.size)}</div></div>
                <Btn small variant="outline" icon={Download} onClick={() => download(b)}>Baixar</Btn>
              </li>
            ))}
          </ul>
          <p className="px-5 py-3 border-t border-slate-100 text-[12.5px] text-slate-500 leading-snug">As cópias ficam no mesmo servidor da loja. Baixe uma de vez em quando e guarde em outro lugar.</p>
        </Card>

        <Card title="Registro de atividade" desc="As últimas 60 ações no painel." icon={History} flush>
          <ul className="divide-y divide-slate-100 border-t border-slate-100 max-h-[440px] overflow-y-auto">
            {d.log.map((r) => {
              const k = LOG[r.kind] ?? { l: r.kind };
              return (
                <li key={r.id} className="px-5 py-2.5 flex gap-3">
                  <span className={cx('mt-1.5 w-2 h-2 rounded-full shrink-0', k.tone === 'bad' ? 'bg-rose-500' : k.tone === 'warn' ? 'bg-amber-500' : 'bg-slate-300')} />
                  <div className="min-w-0">
                    <div className="text-[13.5px] text-slate-900">{k.l}{r.n > 1 && <b className="text-slate-500"> ×{r.n}</b>}</div>
                    <div className="text-[12px] text-slate-500 break-words">{when(r.at)}{r.detail && ` · ${r.detail}`}{!isLocal(r.ip) && ` · IP ${r.ip}`}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {ask && <AskModal ask={ask} totp={d.totp} onClose={closeAsk} />}
      {setup && <SetupModal setup={setup} onClose={() => setSetup(null)} onDone={(c) => { setSetup(null); setCodes(c); load(); }} />}
      {codes && <CodesModal codes={codes} onClose={() => setCodes(null)} />}
      {toast.node}
    </div>
  );
}

const CodeField = ({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) => (
  <Field label="Código do autenticador" value={value} onChange={onChange} mono autoComplete="one-time-code" autoFocus={autoFocus} maxLength={12} placeholder="000000" hint="Sem o celular, use um código de recuperação." />
);

function AskModal({ ask, totp, onClose }: { ask: Ask; totp: boolean; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const j = await ask.run({ password, code });
    setBusy(false);
    if (j.ok) onClose(); else setErr(j.error || 'Não foi possível concluir.');
  }
  return (
    <Modal title={ask.title} desc={ask.desc} onClose={onClose}>
      <form onSubmit={go} className="space-y-4">
        <Field icon={KeyRound} label="Sua senha" type="password" value={password} onChange={setPassword} autoComplete="current-password" autoFocus />
        {totp && <CodeField value={code} onChange={setCode} />}
        {err && <Notice tone="error">{err}</Notice>}
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn type="submit" busy={busy} disabled={!password || (totp && !code)}>{ask.cta}</Btn></div>
      </form>
    </Modal>
  );
}

function SetupModal({ setup, onClose, onDone }: { setup: { secret: string; qr: string }; onClose: () => void; onDone: (codes: string[]) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const j = await api('/api/admin/security', { action: 'totp-confirm', code });
    setBusy(false);
    if (j.ok) onDone(j.codes); else setErr(j.error || 'Código incorreto.');
  }
  return (
    <Modal title="Ligue ao seu celular" desc="1. Abra o aplicativo autenticador. 2. Toque em adicionar conta. 3. Leia o código abaixo." onClose={onClose}>
      { }
      <img src={setup.qr} alt="QR code para o aplicativo autenticador" className="w-[200px] h-[200px] mx-auto border border-slate-200 rounded-xl" />
      <div className="mt-4">
        <div className="text-[12.5px] text-slate-500 mb-1">Não consegue ler? Digite esta chave no aplicativo:</div>
        <div className="flex items-center gap-2"><code className="flex-1 min-w-0 break-all bg-slate-100 rounded-lg px-3 py-2 text-[13px] font-mono">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code><CopyBtn text={setup.secret} /></div>
      </div>
      <form onSubmit={go} className="mt-4 space-y-4">
        <Field label="Código que apareceu no aplicativo" value={code} onChange={(v) => { setCode(v.replace(/\D/g, '').slice(0, 6)); setErr(''); }} mono inputMode="numeric" autoComplete="one-time-code" placeholder="000000" />
        {err && <Notice tone="error">{err}</Notice>}
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn type="submit" busy={busy} disabled={code.length !== 6}>Ligar</Btn></div>
      </form>
    </Modal>
  );
}

function CodesModal({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const [saved, setSaved] = useState(false);
  function file() {
    const url = URL.createObjectURL(new Blob([`Códigos de recuperação do painel\nCada um funciona uma vez.\n\n${codes.join('\n')}\n`], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'codigos-de-recuperacao.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <Modal title="Guarde os códigos de recuperação" desc="Se perder o celular, um destes códigos abre o painel. Cada um funciona uma vez. Eles não aparecem de novo." onClose={() => { if (saved) onClose(); }}>
      <div className="grid grid-cols-2 gap-2 font-mono text-[14px] bg-slate-100 rounded-xl p-4 text-slate-900 text-center">{codes.map((c) => <span key={c}>{c}</span>)}</div>
      <div className="flex gap-2 mt-3"><CopyBtn text={codes.join('\n')} label="Copiar todos" /><Btn small variant="outline" icon={Download} onClick={file}>Baixar arquivo</Btn></div>
      <label className="flex items-center gap-2 mt-5 text-[13.5px] text-slate-700 cursor-pointer"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="w-4 h-4 accent-[#EE4D2D]" /> Guardei os códigos em lugar seguro</label>
      <div className="mt-4 flex justify-end"><Btn disabled={!saved} onClick={onClose}>Concluir</Btn></div>
    </Modal>
  );
}

function PasswordCard({ totp, changedAt, onDone }: { totp: boolean; changedAt: number | null; onDone: () => void }) {
  const empty = { password: '', next: '', again: '', code: '' };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof typeof empty) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setErr(''); };
  const short = f.next.length > 0 && f.next.length < 10;
  const differs = f.again.length > 0 && f.again !== f.next;
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const j = await api('/api/admin/security', { action: 'password', password: f.password, next: f.next, code: f.code });
    setBusy(false);
    if (!j.ok) return setErr(j.error || 'Não foi possível trocar.');
    setF(empty);
    onDone();
  }
  return (
    <Card title="Senha do painel" desc={changedAt ? `Trocada em ${when(changedAt)}.` : 'Trocar a senha desconecta os outros aparelhos.'} icon={KeyRound}>
      <form onSubmit={go} className="space-y-4">
        <Field label="Senha atual" type="password" value={f.password} onChange={set('password')} autoComplete="current-password" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Senha nova" type="password" value={f.next} onChange={set('next')} autoComplete="new-password" error={short ? 'Pelo menos 10 caracteres.' : undefined} hint="10 caracteres ou mais." />
          <Field label="Repita a senha nova" type="password" value={f.again} onChange={set('again')} autoComplete="new-password" error={differs ? 'As senhas não são iguais.' : undefined} />
        </div>
        {totp && <CodeField value={f.code} onChange={set('code')} />}
        {err && <Notice tone="error">{err}</Notice>}
        <Btn type="submit" variant="dark" busy={busy} disabled={!f.password || f.next.length < 10 || f.next !== f.again || (totp && !f.code)}>Trocar senha</Btn>
      </form>
    </Card>
  );
}
