'use client';
import { useEffect, useState } from 'react';
import { AtSign, BadgeCheck, BellRing, CalendarClock, Clock, Eye, Inbox, KeyRound, Mail, Monitor, PackageCheck, PackageSearch, ReceiptText, Route, Send, Smartphone, Store, Truck, User } from 'lucide-react';
import { api, Btn, Card, Field, Loading, Notice, PageHeader, Pill, SaveBar, Toggle, cx, inputCls, useConfig, useToast } from '@/components/admin/ui';

const CARRIER_MAILS = [['code', 'Código de rastreio'], ['shipped', 'Postada'], ['movement', 'Movimentação'], ['out', 'Saiu para entrega'], ['progress', 'Aviso de prazo'], ['delivered', 'Entregue'], ['support', 'Resposta do SAC']] as const;
const STORE_MAILS = [['received', 'Pedido recebido'], ['reminder', 'Lembrete'], ['paid', 'Pagamento confirmado'], ['newSale', 'Aviso para você']] as const;

export default function EmailsPage() {
  const { cfg, patch, save, saving, dirty, error, reload, lastError } = useConfig();
  const toast = useToast();

  if (!cfg) return <Loading error={error} retry={reload} />;
  const e = cfg.email;
  const domain = cfg.carrier.domain;
  const setTpl = (k: string, v: boolean) => patch('email', { templates: { ...e.templates, [k]: v } });

  async function onSave() {
    if (e.fromEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.fromEmail)) return toast.show('O e-mail remetente não é válido.', 'error');
    const ok = await save('email');
    toast.show(ok ? 'Configuração de e-mail salva.' : lastError.current || 'Não foi possível salvar.', ok ? 'ok' : 'error');
  }

  return (
    <div>
      <PageHeader icon={Mail} title="E-mails" desc="Mensagens automáticas de cada etapa: as da compra saem com a marca da loja, e as de rastreio, com a da transportadora.">
        <Pill tone={e.resendApiKey ? 'ok' : 'warn'}>{e.resendApiKey ? 'Resend conectado' : 'Resend não configurado'}</Pill>
      </PageHeader>

      {!e.resendApiKey && <div className="mb-4"><Notice tone="warn" title="Nenhum e-mail está sendo enviado">Cole a API key do Resend abaixo e salve. Sem ela o cliente não recebe o código de rastreio.</Notice></div>}

      <Preview dirty={dirty} toast={toast.show} />

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="E-mails da transportadora" desc={domain ? `Saem de rastreio@${domain}` : 'Informe o domínio em Transportadora para saírem com o endereço dela.'} icon={Truck}>
          <div className="divide-y divide-slate-100 -my-1">
            <Toggle icon={PackageSearch} label="Código de rastreio" desc="Assim que o pagamento é confirmado." checked={!!e.templates.code} onChange={(v) => setTpl('code', v)} />
            <Toggle icon={Truck} label="Encomenda postada" desc={cfg.carrier.autoShip ? `No dia seguinte ao pagamento, a partir das ${cfg.carrier.autoShipHour}h, ou quando você marcar como enviado.` : 'Quando você marca o pedido como enviado.'} checked={!!e.templates.shipped} onChange={(v) => setTpl('shipped', v)} />
            <Toggle icon={Route} label="Movimentações" desc="Em trânsito, saiu para entrega e as outras que você lançar em Rastreio." checked={!!e.templates.movement} onChange={(v) => setTpl('movement', v)} />
            <Toggle icon={CalendarClock} label="Aviso de prazo automático" desc={`Depois de postada, se passar o intervalo sem novidade, o cliente recebe o dia do prazo (ex.: 12 de ${cfg.carrier.totalDays}) e a data limite.`} checked={!!e.templates.progress} onChange={(v) => setTpl('progress', v)} />
            {e.templates.progress && (
              <label className="flex items-center gap-2 py-3 text-[13.5px] text-slate-700">
                Avisar a cada
                <select value={e.progressDays} onChange={(ev) => patch('email', { progressDays: Number(ev.target.value) })} className={cx(inputCls, 'w-auto cursor-pointer')}>
                  {[3, 5, 7, 10, 15].map((n) => <option key={n} value={n}>{n} dias sem novidade</option>)}
                </select>
              </label>
            )}
            <Toggle icon={PackageCheck} label="Encomenda entregue" desc="Quando você marca como entregue." checked={!!e.templates.delivered} onChange={(v) => setTpl('delivered', v)} />
          </div>
        </Card>
        <Card title="E-mails da loja" desc="Compra e pagamento." icon={Store}>
          <div className="divide-y divide-slate-100 -my-1">
            <Toggle icon={ReceiptText} label="Pedido recebido" desc="Logo que o cliente finaliza, com o Pix para pagar." checked={!!e.templates.received} onChange={(v) => setTpl('received', v)} />
            <Toggle icon={Clock} label="Lembrete de pagamento" desc="Uma vez só, se continuar sem pagamento. O prazo fica em Loja." checked={!!e.templates.reminder} onChange={(v) => setTpl('reminder', v)} />
            <Toggle icon={BadgeCheck} label="Pagamento confirmado" desc="Resumo da compra, endereço e código de rastreio." checked={!!e.templates.paid} onChange={(v) => setTpl('paid', v)} />
          </div>
        </Card>

        <Card title="Conta Resend" desc="Serviço que entrega os e-mails." icon={KeyRound}>
          <div className="space-y-4">
            <Field icon={KeyRound} label="API key" type="password" value={e.resendApiKey} onChange={(v) => patch('email', { resendApiKey: v.trim() })} placeholder="re_..." hint="Crie em resend.com → API Keys. Para trocar, apague o campo e cole a nova." />
            <Field icon={AtSign} label="Remetente dos e-mails da loja" value={e.fromEmail} onChange={(v) => patch('email', { fromEmail: v.trim() })} placeholder="contato@seudominio.com.br"
              hint={domain ? `Se este domínio não estiver verificado no Resend, eles saem de pedidos@${domain}.` : 'O domínio precisa estar verificado no Resend.'} />
            <Field icon={User} label="Nome do remetente" value={e.fromName} onChange={(v) => patch('email', { fromName: v })} />
          </div>
        </Card>
        <div className="space-y-4">
          <Card title="Avisos para você" desc="Pedido novo, pagamento confirmado e troca solicitada." icon={BellRing}>
            <Toggle icon={BellRing} label="Avisar sobre vendas" desc="Um e-mail no pedido novo e outro quando o pagamento for confirmado." checked={!!e.templates.newSale} onChange={(v) => setTpl('newSale', v)} />
            <div className="mt-2"><Field icon={AtSign} label="Seu e-mail" value={e.notifyEmail} onChange={(v) => patch('email', { notifyEmail: v.trim() })} placeholder="voce@email.com" hint="Em branco, nenhum aviso é enviado." /></div>
          </Card>
          <Card title="Receber e-mails no SAC" desc={cfg.carrier.sacEmail ? `Para ${cfg.carrier.sacEmail} ter caixa de entrada.` : 'Caixa de entrada no Resend.'} icon={Inbox}>
            <ol className="list-decimal pl-5 space-y-1.5 text-[13px] text-slate-600 leading-snug">
              <li>No Resend, abra <b>Domains</b>, entre no domínio{domain ? <> <b>{domain}</b></> : ''} e ligue <b>Receiving</b>.</li>
              <li>Ele mostra um registro <b>MX</b>. Copie para o DNS, no site onde você comprou o domínio, e apague o MX antigo se houver.</li>
              <li>Volte ao Resend e toque em <b>I&apos;ve added the record</b>.</li>
              <li>As mensagens aparecem em <b>Emails → Receiving</b>.</li>
            </ol>
          </Card>
        </div>
      </div>
      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={reload} />
      {toast.node}
    </div>
  );
}

/** Mostra cada e-mail como o cliente recebe e envia o escolhido, ou todos, como teste. */
function Preview({ dirty, toast }: { dirty: boolean; toast: (m: string, t?: 'ok' | 'error') => void }) {
  const [kind, setKind] = useState<string>('code');
  const [mail, setMail] = useState<{ subject: string; html: string } | null>(null);
  const [error, setError] = useState('');
  const [wide, setWide] = useState(false);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let on = true;
    setError('');
    api(`/api/admin/test-email?tipo=${kind}`).then((j) => { if (!on) return; if (j.ok) setMail(j); else setError(j.error || 'Não foi possível abrir o e-mail.'); });
    return () => { on = false; };
  }, [kind]);

  async function send(all: boolean) {
    if (dirty) return toast('Salve as alterações antes de testar.', 'error');
    setBusy(all ? 'all' : 'one');
    const kinds = all ? [...CARRIER_MAILS, ...STORE_MAILS].map(([k]) => k) : [kind];
    const j = await api('/api/admin/test-email', { to: to.trim(), kinds });
    setBusy('');
    toast(j.ok ? `${j.sent === 1 ? 'E-mail enviado' : `${j.sent} e-mails enviados`}. Confira a caixa de entrada e o spam.` : j.error || 'Falha no envio.', j.ok ? 'ok' : 'error');
  }

  const group = (title: string, list: readonly (readonly [string, string])[]) => (
    <div>
      <div className="text-[12.5px] font-medium text-slate-500 mb-2">{title}</div>
      <div className="flex flex-wrap lg:flex-col gap-1.5">
        {list.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={cx('px-3 h-9 rounded-lg text-[13.5px] text-left border', kind === k ? 'bg-slate-900 border-slate-900 text-white font-semibold' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50')}>{l}</button>
        ))}
      </div>
    </div>
  );

  return (
    <Card title="Ver como o cliente recebe" desc="Com um pedido de exemplo." icon={Eye}>
      <div className="grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)] gap-5">
        <div className="space-y-4">
          {group('Transportadora', CARRIER_MAILS)}
          {group('Loja', STORE_MAILS)}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-3 mb-2">
            <div className="flex-1 min-w-0 truncate text-[13.5px] text-slate-600">Assunto: <b className="text-slate-900">{mail?.subject ?? '…'}</b></div>
            <div className="hidden sm:flex gap-1">
              <Btn small variant={wide ? 'outline' : 'dark'} icon={Smartphone} onClick={() => setWide(false)}>Celular</Btn>
              <Btn small variant={wide ? 'dark' : 'outline'} icon={Monitor} onClick={() => setWide(true)}>Computador</Btn>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex justify-center">
            {error ? <div className="p-6 text-[13.5px] text-rose-700">{error}</div>
              : <iframe title="Prévia do e-mail" sandbox="" srcDoc={mail?.html ?? ''} className={cx('h-[620px] bg-white w-full', !wide && 'max-w-[390px]')} />}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <input value={to} onChange={(ev) => setTo(ev.target.value)} type="email" placeholder="seu@email.com" aria-label="E-mail de destino do teste" className={cx(inputCls, 'flex-1 min-w-[200px]')} />
            <Btn variant="dark" icon={Send} onClick={() => send(false)} busy={busy === 'one'} disabled={!to.trim() || !!busy}>Enviar este</Btn>
            <Btn variant="outline" onClick={() => send(true)} busy={busy === 'all'} disabled={!to.trim() || !!busy}>Enviar todos</Btn>
          </div>
        </div>
      </div>
    </Card>
  );
}
