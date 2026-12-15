'use client';
import { useState } from 'react';
import { AtSign, BadgeCheck, BellRing, Clock, KeyRound, ReceiptText, Mail, PackageCheck, Send, Truck, User, Zap } from 'lucide-react';
import { api, Btn, Card, Field, Loading, Notice, PageHeader, Pill, SaveBar, Toggle, cx, inputCls, useConfig, useToast } from '@/components/admin/ui';

export default function EmailsPage() {
  const { cfg, patch, save, saving, dirty, error, reload, lastError } = useConfig();
  const [to, setTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; error?: string } | null>(null);
  const toast = useToast();

  if (!cfg) return <Loading error={error} retry={reload} />;
  const e = cfg.email;
  const setTpl = (k: string, v: boolean) => patch('email', { templates: { ...e.templates, [k]: v } });

  async function onSave() {
    if (e.fromEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.fromEmail)) return toast.show('O e-mail remetente não é válido.', 'error');
    const ok = await save('email');
    toast.show(ok ? 'Configuração de e-mail salva.' : lastError.current || 'Não foi possível salvar.', ok ? 'ok' : 'error');
  }

  async function test() {
    if (dirty) return toast.show('Salve as alterações antes de testar.', 'error');
    setTesting(true);
    setResult(null);
    setResult(await api('/api/admin/test-email', { to: to.trim() }));
    setTesting(false);
  }

  return (
    <div>
      <PageHeader icon={Mail} title="E-mails" desc="Mensagens automáticas que o cliente recebe a cada etapa do pedido, enviadas pelo Resend.">
        <Pill tone={e.resendApiKey ? 'ok' : 'warn'}>{e.resendApiKey ? 'Resend conectado' : 'Resend não configurado'}</Pill>
      </PageHeader>

      {!e.resendApiKey && <div className="mb-4"><Notice tone="warn" title="Nenhum e-mail está sendo enviado">Sem a API key do Resend o cliente não recebe a confirmação de pagamento nem o código de rastreio.</Notice></div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Conta Resend" desc="Serviço que entrega os e-mails." icon={KeyRound}>
          <div className="space-y-4">
            <Field icon={KeyRound} label="API key" type="password" value={e.resendApiKey} onChange={(v) => patch('email', { resendApiKey: v.trim() })} placeholder="re_..." hint="Crie em resend.com → API Keys. Para trocar, apague o campo e cole a nova." />
            <Field icon={AtSign} label="E-mail remetente" value={e.fromEmail} onChange={(v) => patch('email', { fromEmail: v.trim() })} placeholder="contato@seudominio.com.br" hint="O domínio precisa estar verificado no Resend." />
            <Field icon={User} label="Nome do remetente" value={e.fromName} onChange={(v) => patch('email', { fromName: v })} />
          </div>
        </Card>

        <Card title="Quando enviar" desc="Cada aviso sai uma vez, na mudança de status." icon={Zap}>
          <div className="divide-y divide-slate-100 -my-1">
            <Toggle icon={ReceiptText} label="Pedido recebido" desc="Logo que o cliente finaliza, com o resumo e o link para pagar e acompanhar." checked={!!e.templates.received} onChange={(v) => setTpl('received', v)} />
            <Toggle icon={Clock} label="Lembrete de pagamento" desc="Uma vez só, se o pedido continuar sem pagamento. O prazo fica em Loja." checked={!!e.templates.reminder} onChange={(v) => setTpl('reminder', v)} />
            <Toggle icon={BadgeCheck} label="Pagamento confirmado" desc="Quando o gateway confirma ou você marca o pedido como pago. Leva o código de rastreio e o botão para o site da transportadora." checked={!!e.templates.paid} onChange={(v) => setTpl('paid', v)} />
            <Toggle icon={Truck} label="Pedido enviado" desc="Quando você marca como enviado. Repete o código e o botão de rastreio." checked={!!e.templates.shipped} onChange={(v) => setTpl('shipped', v)} />
            <Toggle icon={PackageCheck} label="Pedido entregue" desc="Quando você marca como entregue." checked={!!e.templates.delivered} onChange={(v) => setTpl('delivered', v)} />
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Avisos para você" desc="Pedido novo, pagamento confirmado e troca solicitada." icon={BellRing}>
          <Toggle icon={BellRing} label="Avisar sobre vendas" desc="Um e-mail no pedido novo e outro quando o pagamento for confirmado." checked={!!e.templates.newSale} onChange={(v) => setTpl('newSale', v)} />
          <div className="mt-2"><Field icon={AtSign} label="Seu e-mail" value={e.notifyEmail} onChange={(v) => patch('email', { notifyEmail: v.trim() })} placeholder="voce@email.com" hint="Em branco, nenhum aviso é enviado." /></div>
        </Card>
        <Card title="Enviar e-mail de teste" desc="Confirma que a chave e o remetente estão funcionando." icon={Send}>
          <div className="flex gap-2">
            <input value={to} onChange={(ev) => setTo(ev.target.value)} type="email" placeholder="seu@email.com" aria-label="E-mail de destino do teste"
              className={cx(inputCls, 'flex-1 min-w-0')} />
            <Btn variant="dark" icon={Send} onClick={test} busy={testing} disabled={!to.trim()}>Enviar teste</Btn>
          </div>
          {result && <div className="mt-3">{result.ok ? <Notice tone="ok">Enviado. Confira a caixa de entrada (e o spam) de {to}.</Notice> : <Notice tone="error">{result.error || 'Falha no envio.'}</Notice>}</div>}
        </Card>
      </div>
      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={reload} />
      {toast.node}
    </div>
  );
}
