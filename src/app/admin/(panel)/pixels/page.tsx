'use client';
import { useEffect, useState } from 'react';
import {
  Activity, BadgeCheck, ClipboardCheck, CreditCard, ExternalLink, Eye, FlaskConical, Hash, KeyRound, PackageSearch, QrCode, ShoppingCart, type LucideIcon,
} from 'lucide-react';
import { api, Btn, Card, CopyBtn, Field, Loading, Notice, PageHeader, Pill, SaveBar, Switch, cardBase, cx, inputCls, useConfig, useToast } from '@/components/admin/ui';
import { fmtDateTime } from '@/lib/tracking';

const isMeta = (v: string) => /^\d{8,20}$/.test(v);
const isTiktok = (v: string) => /^[A-Z0-9]{10,40}$/.test(v);

// aceita também o valor mascarado que o painel devolve depois de salvo
const isUtmify = (v: string) => /^[A-Za-z0-9_-]{20,120}$/.test(v) || v.startsWith('•');
const UTM_TEMPLATE = 'utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}';

const FUNNEL: { key: string; Icon: LucideIcon; title: string; when: string; conversion?: boolean }[] = [
  { key: 'PageView', Icon: Eye, title: 'Visitou a loja', when: 'A cada página aberta.' },
  { key: 'ViewContent', Icon: PackageSearch, title: 'Viu o produto', when: 'Ao abrir a página do produto, com o preço no Pix.' },
  { key: 'AddToCart', Icon: ShoppingCart, title: 'Colocou no carrinho', when: 'Ao escolher o modelo e adicionar, com valor e quantidade.' },
  { key: 'InitiateCheckout', Icon: ClipboardCheck, title: 'Abriu o checkout', when: 'Ao entrar na tela de finalizar a compra.' },
  { key: 'AddPaymentInfo', Icon: CreditCard, title: 'Fez o pedido', when: 'Ao tocar em “Fazer pedido” (Pix ou cartão), antes de pagar.' },
  { key: 'Purchase', Icon: BadgeCheck, title: 'Pagou', when: 'Quando o pagamento é confirmado, com o valor real do pedido. Uma vez por pedido.', conversion: true },
];

export default function PixelsPage() {
  const { cfg, patch, save, saving, dirty, error, reload, lastError } = useConfig();
  const toast = useToast();
  if (!cfg) return <Loading error={error} retry={reload} />;

  const p = cfg.pixel as { metaId?: string; metaToken?: string; tiktokId?: string; utmifyToken?: string; events: Record<string, boolean> };
  const utmify = (p.utmifyToken || '').trim();
  const utmifyBad = !!utmify && !isUtmify(utmify);
  const metaId = (p.metaId || '').trim();
  const tiktokId = (p.tiktokId || '').trim();
  const metaBad = !!metaId && !isMeta(metaId);
  const tiktokBad = !!tiktokId && !isTiktok(tiktokId);
  const setEvent = (k: string, v: boolean) => patch('pixel', { events: { ...p.events, [k]: v } });
  const activeCount = FUNNEL.filter((f) => p.events[f.key] !== false).length;
  const anyPixel = (isMeta(metaId) || isTiktok(tiktokId));
  const pixOn = !!p.events.PurchaseOnPixGenerated;

  async function onSave() {
    if (metaBad) return toast.show('O ID do Meta Pixel tem só números (geralmente 15 ou 16).', 'error');
    if (tiktokBad) return toast.show('O ID do TikTok Pixel tem só letras e números (geralmente 20).', 'error');
    if (utmifyBad) return toast.show('Token da UTMify incompleto. Copie de novo, inteiro.', 'error');
    const ok = await save('pixel');
    toast.show(ok ? 'Pixels salvos. Já valem para os próximos visitantes.' : lastError.current || 'Não foi possível salvar.', ok ? 'ok' : 'error');
  }

  function openTest() {
    if (dirty) return toast.show('Salve as alterações antes de testar.', 'error');
    window.open('/?pixel_debug=1', '_blank', 'noopener');
  }

  return (
    <div>
      <PageHeader icon={Activity} title="Pixels" desc="Conecte a loja ao Meta, ao TikTok e à UTMify para medir as vendas dos anúncios e deixar as campanhas otimizarem por compra.">
        <Btn variant="outline" icon={FlaskConical} onClick={openTest}>Testar na loja</Btn>
      </PageHeader>

      {!anyPixel && (
        <div className="mb-4">
          <Notice tone="warn" title="Nenhum pixel conectado">
            Sem um ID válido a loja não envia nenhum evento. Cole abaixo o ID do pixel de pelo menos uma plataforma.
          </Notice>
        </div>
      )}

      {/* Plataformas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Platform
          saved={!dirty} mark="M" markCls="bg-gradient-to-br from-[#0a7cff] to-[#0052cc]"
          name="Meta Pixel" sub="Facebook e Instagram Ads"
          state={metaBad ? 'error' : isMeta(metaId) ? 'ok' : 'off'}
          help="Gerenciador de Eventos → Fontes de dados → seu pixel → “ID do conjunto de dados”."
          link="https://business.facebook.com/events_manager2" linkLabel="Abrir Gerenciador de Eventos"
        >
          <Field
            label="ID do pixel" icon={Hash} mono maxLength={20} placeholder="Ex.: 1234567890123456"
            value={p.metaId} onChange={(v) => patch('pixel', { metaId: v.replace(/\s/g, '') })}
            error={metaBad ? 'Só números, de 8 a 20 dígitos.' : undefined}
            ok={isMeta(metaId) ? 'Formato válido.' : undefined}
            hint="Só os números, sem espaços."
          />
          <div className="mt-4"><Field
            label="Token de acesso (API de Conversões)" icon={KeyRound} type="password" mono placeholder="EAA…"
            value={p.metaToken} onChange={(v) => patch('pixel', { metaToken: v.replace(/\s/g, '') })}
            hint="No mesmo pixel: Configurações → API de Conversões → Gerar token de acesso. Com ele, a compra paga chega ao Meta mesmo se o cliente fechar a página."
          /></div>
          {p.metaToken && !dirty && <TokenTest />}
        </Platform>

        <Platform
          saved={!dirty} mark="T" markCls="bg-slate-900"
          name="TikTok Pixel" sub="TikTok Ads"
          state={tiktokBad ? 'error' : isTiktok(tiktokId) ? 'ok' : 'off'}
          help="TikTok Ads Manager → Ferramentas → Eventos → Eventos da Web → seu pixel → “ID”."
          link="https://ads.tiktok.com/" linkLabel="Abrir TikTok Ads Manager"
        >
          <Field
            label="ID do pixel" icon={Hash} mono maxLength={40} placeholder="Ex.: C4A1B2C3D4E5F6G7H8I9"
            value={p.tiktokId} onChange={(v) => patch('pixel', { tiktokId: v.replace(/\s/g, '').toUpperCase() })}
            error={tiktokBad ? 'Só letras e números, de 10 a 40 caracteres.' : undefined}
            ok={isTiktok(tiktokId) ? 'Formato válido.' : undefined}
            hint="Letras e números, sem espaços."
          />
        </Platform>

        <Platform
          saved={!dirty} mark="U" markCls="bg-gradient-to-br from-[#2563eb] to-[#1e3a8a]" what="token" className="lg:col-span-2"
          name="UTMify" sub="Vendas pendentes e aprovadas no painel da UTMify"
          state={utmifyBad ? 'error' : utmify ? 'ok' : 'off'}
          help="UTMify → Integrações → Webhooks → Credenciais de API → Adicionar Credencial → Criar Credencial."
          link="https://app.utmify.com.br/" linkLabel="Abrir UTMify"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
            <div className="min-w-0">
              <Field
                label="Token (credencial de API)" icon={KeyRound} type="password" mono placeholder="Cole o token aqui"
                value={p.utmifyToken} onChange={(v) => patch('pixel', { utmifyToken: v.replace(/\s/g, '') })}
                error={utmifyBad ? 'Token incompleto. Copie de novo, inteiro.' : undefined}
                hint="Cada pedido novo entra como pendente e muda para aprovado quando o Pix é pago."
              />
              {utmify && !dirty && <UtmifyLast />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[13px] font-medium text-slate-700">Parâmetros de URL dos anúncios do Meta</span>
                <CopyBtn text={UTM_TEMPLATE} />
              </div>
              <code className="block rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-[12px] leading-relaxed font-mono text-slate-600 break-all">{UTM_TEMPLATE}</code>
              <p className="text-[12px] text-slate-500 mt-1.5 leading-snug">No anúncio: Rastreamento → Parâmetros de URL. É assim que a UTMify sabe de qual anúncio veio cada venda.</p>
            </div>
          </div>
        </Platform>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-4 mt-4 items-start">
        {/* Funil */}
        <Card
          title="Eventos do funil"
          desc="O que a loja avisa aos pixels em cada passo do cliente, do primeiro acesso ao pagamento."
          action={<Pill tone={activeCount === FUNNEL.length ? 'ok' : 'warn'}>{activeCount} de {FUNNEL.length} ativos</Pill>}
        >
          <ol>
            {FUNNEL.map((f, i) => {
              const on = p.events[f.key] !== false;
              const last = i === FUNNEL.length - 1;
              return (
                <li key={f.key} className="relative flex gap-3.5 pb-5 last:pb-0">
                  {!last && <span className="absolute left-[19px] top-10 bottom-0 w-px bg-slate-200" />}
                  <span className={cx('relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition',
                    !on ? 'bg-slate-100 text-slate-400' : f.conversion ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30' : 'bg-orange-50 text-brand')}>
                    <f.Icon className="w-5 h-5" />
                  </span>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={cx('text-[14px] font-semibold', on ? 'text-slate-900' : 'text-slate-400')}>{i + 1}. {f.title}</span>
                      <code className="text-[11.5px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{f.key}</code>
                      {f.conversion && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">conversão</span>}
                    </div>
                    <p className="text-[12.5px] text-slate-500 mt-0.5 leading-snug">{f.when}</p>
                  </div>
                  <div className="pt-2"><Switch checked={on} onChange={(v) => setEvent(f.key, v)} label={`${f.title} (${f.key})`} /></div>
                </li>
              );
            })}
          </ol>
          <p className="mt-5 pt-4 border-t border-slate-100 text-[12.5px] text-slate-500 leading-relaxed">
            No TikTok o evento de compra chega com o nome <code className="font-mono text-slate-700">CompletePayment</code>, que é o padrão da plataforma.
            O <code className="font-mono text-slate-700">Purchase</code> sai do navegador do cliente na página do pedido: se ele fechar a página antes de pagar, o evento sai quando ele voltar a ela. Com o token do Meta salvo, o servidor também avisa o Meta na hora do pagamento, e os dois contam como uma venda só.
          </p>
        </Card>

        <div className="space-y-4 min-w-0">
          {/* Purchase no Pix gerado */}
          <section className={cx(cardBase, 'p-5', pixOn && 'ring-2 ring-amber-300 border-amber-300')}>
            <div className="flex items-start gap-3">
              <span className={cx('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', pixOn ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600')}>
                <QrCode className="w-[18px] h-[18px]" />
              </span>
              <div className="flex-1 min-w-0">
                <h2 className="text-[15px] font-semibold text-slate-900">Contar compra no Pix gerado</h2>
                <p className="text-[13px] text-slate-500 mt-0.5 leading-snug">Dispara <code className="font-mono text-slate-700">Purchase</code> assim que o cliente faz o pedido no Pix, sem esperar o pagamento.</p>
              </div>
              <Switch checked={pixOn} onChange={(v) => setEvent('PurchaseOnPixGenerated', v)} label="Contar compra no Pix gerado" />
            </div>
            <div className="mt-4">
              <Notice tone="warn" title={pixOn ? 'Ligado: os relatórios vão contar Pix não pago como venda' : 'Desligado (recomendado)'}>
                Pix gerado não é Pix pago. Com isto ligado, o pixel registra como compra quem ainda não pagou: o número de vendas e o ROAS dos anúncios ficam maiores do que o dinheiro que entrou, e a campanha passa a buscar quem gera Pix, não quem paga.
              </Notice>
            </div>
          </section>

          {/* Teste */}
          <Card title="Testar a instalação" desc="Veja os eventos saindo em tempo real, sem depender de extensão." icon={FlaskConical}>
            <ol className="space-y-2.5 text-[13px] text-slate-600">
              {[
                'Salve o ID do pixel e clique em “Abrir loja em modo de teste”.',
                'Navegue como um cliente: produto, carrinho, checkout.',
                'O painel no canto da loja lista cada evento e diz se foi para o Meta e para o TikTok.',
              ].map((t, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-px">{i + 1}</span>
                  <span className="leading-snug">{t}</span>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              <Btn variant="dark" icon={FlaskConical} onClick={openTest}>Abrir loja em modo de teste</Btn>
            </div>
            <p className="text-[12px] text-slate-500 mt-3 leading-snug">
              O painel só aparece para quem abre a loja por este botão. Para conferir do lado da plataforma, use “Testar eventos” no Gerenciador de Eventos do Meta ou o TikTok Pixel Helper.
            </p>
          </Card>
        </div>
      </div>

      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={reload} />
      {toast.node}
    </div>
  );
}

/** Último envio de compra pelo servidor e teste com o código do Gerenciador de Eventos. */
function TokenTest() {
  const [last, setLast] = useState<{ at: string; ok: boolean; error?: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; error?: string } | null>(null);
  useEffect(() => { api('/api/admin/test-meta').then((j) => { if (j.ok) setLast(j.last); }); }, []);
  async function test() {
    setBusy(true);
    setRes(null);
    setRes(await api('/api/admin/test-meta', { code }));
    setBusy(false);
  }
  return (
    <div className="mt-4 space-y-3">
      {last && <Notice tone={last.ok ? 'ok' : 'error'}>{last.ok ? 'Última compra avisada ao Meta em ' : 'A última compra não chegou ao Meta em '}{fmtDateTime(last.at)}.{last.error ? ` ${last.error}` : ''}</Notice>}
      <div>
        <div className="text-[13px] font-medium text-slate-700 mb-1.5">Testar o token</div>
        <div className="flex gap-2">
          <input value={code} onChange={(e) => setCode(e.target.value.trim().toUpperCase())} placeholder="TEST12345" aria-label="Código de teste do Meta" className={cx(inputCls, 'flex-1 min-w-0 font-mono text-[13px]')} />
          <Btn variant="dark" icon={FlaskConical} busy={busy} disabled={!code} onClick={test}>Testar</Btn>
        </div>
        <p className="text-[12px] text-slate-500 mt-1.5 leading-snug">O código fica em Gerenciador de Eventos → Testar eventos. O teste não entra nos relatórios.</p>
      </div>
      {res && <Notice tone={res.ok ? 'ok' : 'error'}>{res.ok ? 'O Meta recebeu o teste. Ele aparece em “Testar eventos” em alguns segundos.' : res.error || 'Não foi possível testar.'}</Notice>}
    </div>
  );
}

/** Último envio de venda à UTMify. */
function UtmifyLast() {
  const [last, setLast] = useState<{ at: string; ok: boolean; order: string; sale: string; error?: string } | null | undefined>(undefined);
  useEffect(() => { api('/api/admin/utmify').then((j) => { if (j.ok) setLast(j.last); }); }, []);
  if (last === undefined) return null;
  const sale = last && ({ waiting_payment: 'pendente', paid: 'aprovada', refunded: 'devolvida' } as Record<string, string>)[last.sale];
  return (
    <div className="mt-4">
      {!last ? <Notice tone="info">Token salvo. A próxima venda confirma se ele está certo: o resultado aparece aqui.</Notice>
        : last.ok ? <Notice tone="ok">Última venda enviada em {fmtDateTime(last.at)}: pedido {last.order}, {sale}.</Notice>
        : <Notice tone="error">O pedido {last.order} não chegou à UTMify em {fmtDateTime(last.at)}. {last.error}</Notice>}
    </div>
  );
}

function Platform({
  mark, markCls, name, sub, state, saved, help, link, linkLabel, what = 'ID', className, children,
}: {
  what?: string; className?: string;
  saved: boolean; mark: string; markCls: string; name: string; sub: string; state: 'ok' | 'off' | 'error'; help: string; link: string; linkLabel: string; children: React.ReactNode;
}) {
  return (
    <section className={cx(cardBase, 'p-5', className)}>
      <div className="flex items-center gap-3">
        <span className={cx('w-11 h-11 rounded-xl flex items-center justify-center text-white text-[18px] font-extrabold shrink-0', markCls)}>{mark}</span>
        <div className="flex-1 min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900 leading-tight">{name}</h2>
          <p className="text-[13px] text-slate-500">{sub}</p>
        </div>
        <Pill tone={state}>{state === 'ok' ? (saved ? 'Conectado' : `${what === 'ID' ? 'ID válido' : 'Token novo'} · salve`) : state === 'error' ? `${what === 'ID' ? 'ID' : 'Token'} inválido` : 'Não configurado'}</Pill>
      </div>
      <div className="mt-4">{children}</div>
      <div className="mt-4 pt-4 border-t border-slate-100">
        <div className="text-[12px] font-semibold text-slate-700">Onde encontro o {what}?</div>
        <p className="text-[12.5px] text-slate-500 mt-0.5 leading-snug">{help}</p>
        <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 mt-2 text-[13px] font-semibold text-brand hover:underline">
          {linkLabel} <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </section>
  );
}
