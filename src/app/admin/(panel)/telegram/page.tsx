'use client';
import { useEffect, useState } from 'react';
import { BellRing, ExternalLink, KeyRound, Link2, QrCode, Send, ShieldAlert, TriangleAlert } from 'lucide-react';
import { api, Btn, Card, Field, Loading, Notice, PageHeader, Pill, SaveBar, Toggle, useConfig, useToast } from '@/components/admin/ui';

export default function TelegramAdmin() {
  const { cfg, patch, save, saving, dirty, error, reload, lastError } = useConfig();
  const toast = useToast();
  const [bot, setBot] = useState<{ ok: boolean; username?: string; error?: string } | null>(null);
  const [chats, setChats] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState('');
  const token: string = cfg?.alerts?.telegramToken || '';
  const saved = token.includes('•');
  useEffect(() => { if (saved) api('/api/admin/telegram').then((j) => setBot(j as any)); else setBot(null); }, [saved, token]);

  if (!cfg) return <Loading error={error} retry={reload} />;
  const a = cfg.alerts;
  const linked = saved && !!a.telegramChat;

  async function onSave() {
    const ok = await save('alerts');
    toast.show(ok ? 'Avisos salvos.' : lastError.current || 'Não foi possível salvar.', ok ? 'ok' : 'error');
  }
  async function run(action: string, chat?: string) {
    if (dirty) return toast.show('Salve as alterações antes.', 'error');
    setBusy(chat || action);
    const j = await api('/api/admin/telegram', { action, chat });
    setBusy('');
    if (!j.ok) return toast.show(j.error || 'Não foi possível concluir.', 'error');
    if (action === 'test') return toast.show('Enviado. Olhe o seu Telegram.');
    setChats(j.chats ?? []);
    if (j.linked) { toast.show(`Ligado: ${j.linked}.`); reload(); }
  }

  return (
    <div>
      <PageHeader icon={BellRing} title="Telegram" desc="A loja te avisa na hora quando o Pix falha, quando alguém tenta entrar no painel e quando o site dá erro.">
        <Pill tone={linked ? 'ok' : 'warn'}>{linked ? 'Ligado' : 'Desligado'}</Pill>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Ligar o bot" desc="Leva um minuto." icon={Link2} action={<Pill tone={linked ? 'ok' : 'off'}>{linked ? `Enviando para ${a.telegramName || 'você'}` : 'Falta ligar'}</Pill>}>
          <div className="space-y-4">
            <Field icon={KeyRound} label="1. Token do bot" type="password" value={a.telegramToken} placeholder="123456789:AA…" onChange={(v) => patch('alerts', { telegramToken: v.replace(/\s/g, '') })} hint="No Telegram, abra o @BotFather, mande /newbot, escolha um nome e copie o token. Cole aqui e salve." />
            {saved && !dirty && bot && !bot.ok && <Notice tone="error">{bot.error}</Notice>}
            {saved && !dirty && bot?.ok && (
              <>
                <div className="text-[13.5px] text-slate-600">
                  <div className="font-medium text-slate-900">2. Fale com o seu bot</div>
                  <a href={`https://t.me/${bot.username}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-brand font-medium hover:underline mt-1">Abrir @{bot.username} <ExternalLink className="w-3.5 h-3.5" /></a>
                  <div className="mt-0.5">Toque em <b>Iniciar</b> e mande um “oi”.</div>
                </div>
                <div>
                  <div className="text-[13.5px] font-medium text-slate-900 mb-2">3. Ligue a sua conversa</div>
                  <div className="flex flex-wrap gap-2">
                    <Btn small variant={linked ? 'outline' : undefined} icon={Link2} busy={busy === 'find'} onClick={() => run('find')}>{linked ? 'Trocar conversa' : 'Ligar minha conversa'}</Btn>
                    {linked && <Btn small variant="outline" icon={Send} busy={busy === 'test'} onClick={() => run('test')}>Enviar teste</Btn>}
                  </div>
                </div>
                {chats.length > 0 && (
                  <div>
                    <p className="text-[13px] text-slate-500 mb-2">Mais de uma conversa falou com o bot. Escolha a sua:</p>
                    <ul className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {chats.map((c) => <li key={c.id} className="flex items-center gap-3 px-3.5 py-2.5"><span className="flex-1 min-w-0 truncate text-[13.5px] text-slate-900">{c.name}</span><Btn small variant="outline" busy={busy === c.id} onClick={() => run('use', c.id)}>Usar</Btn></li>)}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </Card>

        <Card title="O que avisar" desc="Erro repetido chega como contagem, para não encher o seu Telegram." icon={BellRing}>
          <div className="divide-y divide-slate-100 -my-1">
            <Toggle icon={QrCode} label="Pix e pagamento" desc="Gateway que falhou, cliente que ficou sem Pix, cartão com erro e valor pago a menos." checked={!!a.pix} onChange={(v) => patch('alerts', { pix: v })} />
            <Toggle icon={ShieldAlert} label="Entradas no painel" desc="Quem entrou, senha ou código errado, bloqueio por tentativas, senha ou chave trocada." checked={!!a.login} onChange={(v) => patch('alerts', { login: v })} />
            <Toggle icon={TriangleAlert} label="Erros do site" desc="Página que quebrou, checkout com erro, falha no Meta, na UTMify ou no envio de e-mail." checked={!!a.site} onChange={(v) => patch('alerts', { site: v })} />
          </div>
        </Card>
      </div>

      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={reload} />
      {toast.node}
    </div>
  );
}
