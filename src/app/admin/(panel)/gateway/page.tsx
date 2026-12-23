'use client';
import { useEffect, useState } from 'react';
import { CreditCard, Dices, FlaskConical, KeyRound, Link2, LifeBuoy, PackageSearch, QrCode, Wallet, Webhook } from 'lucide-react';
import { api, Btn, Card, CopyBtn, Field, Label, Loading, Notice, PageHeader, Pill, SaveBar, Select, Toggle, money, useConfig, useToast } from '@/components/admin/ui';
import { fmtDateTime } from '@/lib/tracking';

type Status = { at: string; ok: boolean; error?: string } | null;
type Product = { hash: string; title: string; offers: { hash: string; title: string; amount: number }[] };

const PROVIDERS = [
  { v: 'ironpay', l: 'IronPay' },
  { v: 'paradise', l: 'Paradise' },
  { v: 'fruitfy', l: 'Fruitfy' },
  { v: 'atomicfy', l: 'AtomicfyPag' },
  { v: 'mercadopago', l: 'Mercado Pago' },
  { v: 'pagarme', l: 'Pagar.me' },
  { v: 'asaas', l: 'Asaas' },
  { v: 'maree', l: 'Maree' },
  { v: 'custom', l: 'Outro' },
];

export default function GatewayPage() {
  const { cfg, patch, save, saving, dirty, error, reload, lastError } = useConfig();
  const [origin, setOrigin] = useState('');
  const [fresh, setFresh] = useState(''); // segredo recém-gerado: depois de salvo ele não aparece mais inteiro
  const [products, setProducts] = useState<Product[] | null>(null);
  const [finding, setFinding] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; name?: string; error?: string } | null>(null);
  const toast = useToast();
  const [last, setLast] = useState<{ ironpay: Status; paradise: Status; fruitfy: Status; atomicfy: Status } | null>(null);
  useEffect(() => setOrigin(window.location.origin), []);
  useEffect(() => { api('/api/admin/gateway-test').then((j) => { if (j.ok) setLast(j); }); }, []);

  if (!cfg) return <Loading error={error} retry={reload} />;
  const g = cfg.gateway;
  const iron = g.provider === 'ironpay';
  const paradise = g.provider === 'paradise';
  const fruitfy = g.provider === 'fruitfy';
  const atomicfy = g.provider === 'atomicfy';
  const auto = iron || paradise || fruitfy || atomicfy; // cobram sozinhos na loja
  const pixOnly = paradise || fruitfy || atomicfy; // não cobram cartão
  const name = paradise ? 'Paradise' : fruitfy ? 'Fruitfy' : atomicfy ? 'AtomicfyPag' : 'IronPay';
  const key = paradise ? g.paradiseKey : fruitfy ? g.fruitfyToken : atomicfy ? g.atomicfyKey : g.secretKey;
  const ready = auto && !!key && !dirty;
  const keySaved = !!key && key.includes('•'); // chave já guardada volta do servidor coberta; mexer em outro campo não muda isso
  const webhookUrl = `${cfg.store.siteUrl || origin}/api/webhook/pix`;

  async function onSave() {
    if (pixOnly && !g.pixEnabled) return toast.show(`A ${name} só cobra no Pix: deixe o Pix ligado.`, 'error');
    if (!g.pixEnabled && !g.cardOn) return toast.show('Deixe pelo menos um método de pagamento ativo.', 'error');
    const ok = await save('gateway');
    toast.show(ok ? 'Pagamento salvo.' : lastError.current || 'Não foi possível salvar.', ok ? 'ok' : 'error');
  }

  async function testKey() {
    if (dirty) return toast.show('Salve a chave antes de testar.', 'error');
    setTesting(true);
    setTest(null);
    setTest(await api('/api/admin/gateway-test', {}));
    setTesting(false);
  }

  async function findProducts() {
    if (dirty) return toast.show('Salve as alterações antes de buscar.', 'error');
    setFinding(true);
    const j = await api('/api/admin/gateway-products', {});
    setFinding(false);
    if (!j.ok) return toast.show(j.error || 'Não foi possível buscar os produtos.', 'error');
    setProducts(j.products);
  }

  function generateSecret() {
    if (g.webhookSecret && !window.confirm('Gerar um novo segredo? O atual deixa de valer — atualize-o também no gateway.')) return;
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const value = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setFresh(value);
    patch('gateway', { webhookSecret: value });
  }


  return (
    <div>
      <PageHeader icon={CreditCard} title="Pagamento" desc="Métodos aceitos no checkout, credenciais do gateway e confirmação automática de pagamento.">
        <Pill tone={ready ? 'ok' : 'warn'}>{ready ? `${name} configurada` : auto && key ? 'Alterações não salvas' : 'Cobrança automática não conectada'}</Pill>
      </PageHeader>

      <div className="mb-4">
        {ready ? (
          <Notice tone="ok" title={`O checkout cobra pela ${name}`}>O Pix sai com QR Code e copia e cola{iron ? ', o cartão é cobrado à vista' : ''} e o pedido vira “Pago” sozinho.</Notice>
        ) : auto && key ? (
          <Notice tone="warn" title="Salve para aplicar">{keySaved ? `A chave da ${name} continua salva, não precisa colar de novo. ` : ''}Clique em Salvar para aplicar o que você mudou.</Notice>
        ) : auto ? (
          <Notice tone="warn" title={`Falta ${fruitfy ? 'o token da' : iron ? 'o token da' : 'a chave da'} ${name}`}>Cole {fruitfy ? 'o token e o Store-Id' : iron ? 'o token da API' : 'a chave secreta'} e salve. Até lá, o pedido entra como “Aguardando pagamento” e o cliente é orientado a falar com o suporte.</Notice>
        ) : (
          <Notice tone="warn" title="Este provedor não tem cobrança automática na loja">
          Hoje o pedido entra como “Aguardando pagamento” e o cliente é orientado a falar com o suporte.
          O pedido vira “Pago” quando o gateway chama o webhook abaixo ou quando você confirma manualmente em Pedidos.
          Para gerar o Pix e cobrar o cartão na própria loja, use a IronPay ou a Paradise.
        </Notice>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Métodos aceitos no checkout" desc="O cliente só consegue pagar com os métodos ligados." icon={Wallet}>
          <div className="divide-y divide-slate-100 -my-1">
            <Toggle icon={QrCode} label="Pix" desc="QR Code e copia e cola na hora." checked={!!g.pixEnabled} onChange={(v) => patch('gateway', { pixEnabled: v })} />
            <Toggle icon={CreditCard} label="Cartão de crédito" desc={pixOnly ? `A ${name} só cobra no Pix: no checkout o cartão aparece como “Indisponível no momento”.` : g.cardOn ? 'À vista, pago na própria loja.' : 'Desligado: aparece no checkout como “Indisponível no momento”.'} checked={!!g.cardOn && !pixOnly} onChange={(v) => (pixOnly ? toast.show(`A ${name} só cobra no Pix.`, 'error') : patch('gateway', { cardOn: v }))} />
          </div>
          {auto && (
            <div className="border-t border-slate-100 mt-1 pt-4">
              <Field label="Nome do recebedor do Pix" value={g.payeeName} maxLength={80} placeholder="Ex.: EMPRESA LTDA" onChange={(v) => patch('gateway', { payeeName: v })} hint={`Aparece na tela do Pix, acima de “Copiar código Pix”. Use o nome que o banco mostra ao pagar pela ${name} e atualize quando trocar. Em branco, a mensagem não aparece.`} />
            </div>
          )}
        </Card>

        <Card title="Credenciais do gateway" desc="Guardadas só no servidor." icon={KeyRound} action={<Pill tone={key ? 'ok' : 'off'}>{key ? (keySaved ? 'Chave salva' : 'Salve para aplicar') : 'Sem chave'}</Pill>}>
          <div className="space-y-4">
            <Select label="Gateway principal" value={g.provider} onChange={(v) => patch('gateway', { provider: v })}>
              {PROVIDERS.map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}
            </Select>
            {!auto && <Field label="Chave pública" value={g.publicKey} onChange={(v) => patch('gateway', { publicKey: v.trim() })} mono />}
            {paradise ? (
              <>
                <Field label="Chave secreta" type="password" value={g.paradiseKey} placeholder="sk_…" onChange={(v) => patch('gateway', { paradiseKey: v.replace(/\s/g, '') })} hint="Na Paradise: Configurações e API → Chave Secreta (Secret Key). O produto não precisa estar cadastrado lá." />
                {g.paradiseKey && !dirty && <Btn small variant="outline" icon={FlaskConical} busy={testing} onClick={testKey}>Testar a chave</Btn>}
                {test && !dirty && <Notice tone={test.ok ? 'ok' : 'error'}>{test.ok ? `Chave certa. Conta: ${test.name}.` : test.error || 'Não foi possível testar a chave.'}</Notice>}
              </>
            ) : fruitfy ? (
              <>
                <Field label="Token da API" type="password" value={g.fruitfyToken} placeholder="cole o token inteiro" onChange={(v) => patch('gateway', { fruitfyToken: v.replace(/\s/g, '') })} hint="Na Fruitfy: Integrações → API Tokens → Criar Novo Token. Aparece uma vez só." />
                <Field label="Store-Id (UUID da loja)" value={g.fruitfyStore} placeholder="0000aaaa-0000-0000-0000-000000000000" onChange={(v) => patch('gateway', { fruitfyStore: v.trim() })} mono hint="O UUID da loja, exibido junto com o token na Fruitfy." />
                <Field label="UUID do produto" value={g.fruitfyProduct} placeholder="ID do produto na Fruitfy" onChange={(v) => patch('gateway', { fruitfyProduct: v.trim() })} mono hint="Na Fruitfy: Produtos → Visualizar → Configurações. Toda cobrança usa este produto." />
                {g.fruitfyToken && g.fruitfyStore && !dirty && <Btn small variant="outline" icon={FlaskConical} busy={testing} onClick={testKey}>Testar a chave</Btn>}
                {test && !dirty && <Notice tone={test.ok ? 'ok' : 'error'}>{test.ok ? `Chave certa. Conta: ${test.name}.` : test.error || 'Não foi possível testar a chave.'}</Notice>}
              </>
            ) : atomicfy ? (
              <>
                <Field label="Chave secreta" type="password" value={g.atomicfyKey} placeholder="lgprod_sk_…" onChange={(v) => patch('gateway', { atomicfyKey: v.replace(/\s/g, '') })} hint="Na AtomicfyPag: Credenciais de API → Secret Key. Não precisa cadastrar produto nem webhook lá." />
                {g.atomicfyKey && !dirty && <Btn small variant="outline" icon={FlaskConical} busy={testing} onClick={testKey}>Testar a chave</Btn>}
                {test && !dirty && <Notice tone={test.ok ? 'ok' : 'error'}>{test.ok ? `Chave certa. Conta: ${test.name}.` : test.error || 'Não foi possível testar a chave.'}</Notice>}
              </>
            ) : (
              <Field label={iron ? 'Token da API' : 'Chave secreta / access token'} type="password" value={g.secretKey} onChange={(v) => patch('gateway', { secretKey: v.trim() })} hint="Para trocar, apague o campo e cole a nova." />
            )}
            {iron && (
              <details className="rounded-xl border border-slate-200" open={!!(g.productHash || g.offerHash) || undefined}>
                <summary className="cursor-pointer px-3.5 py-3 text-[13.5px] font-medium text-slate-700">Códigos de produto e oferta (opcional)</summary>
                <div className="space-y-4 px-3.5 pb-3.5">
                <p className="text-[13px] text-slate-500 leading-snug">Em branco, a loja usa sozinha o produto cadastrado na sua conta da IronPay. Preencha só para escolher outro.</p>
                <Field label="Código do produto" value={g.productHash} onChange={(v) => patch('gateway', { productHash: v.trim() })} mono hint="O “hash” do produto cadastrado na IronPay." />
                <Field label="Código da oferta" value={g.offerHash} onChange={(v) => patch('gateway', { offerHash: v.trim() })} mono hint="Pode colar o link de checkout da oferta: o código é o final dele." />
                <Btn small variant="outline" icon={PackageSearch} busy={finding} disabled={!g.secretKey} onClick={findProducts}>Buscar meus produtos na IronPay</Btn>
                {products && (products.length === 0 ? <p className="text-[13px] text-slate-500">Nenhum produto na conta. Cadastre o espelho no painel da IronPay primeiro.</p> : (
                  <ul className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {products.map((p) => (
                      <li key={p.hash} className="p-3 text-[13px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 min-w-0"><div className="font-medium text-slate-900 truncate">{p.title}</div><div className="font-mono text-[12px] text-slate-500">{p.hash}</div></div>
                          <Btn small variant="outline" onClick={() => patch('gateway', { productHash: p.hash, ...(p.offers.length === 1 ? { offerHash: p.offers[0].hash } : {}) })}>Usar</Btn>
                        </div>
                        {p.offers.map((f) => (
                          <button key={f.hash} onClick={() => patch('gateway', { productHash: p.hash, offerHash: f.hash })} className="mt-1.5 block text-left text-brand font-medium hover:underline">Oferta {f.hash} · {money(f.amount / 100)}</button>
                        ))}
                        {p.offers.length === 0 && <div className="mt-1 text-[12px] text-slate-500">A IronPay não listou as ofertas. Copie o código do link de checkout.</div>}
                      </li>
                    ))}
                  </ul>
                ))}
                </div>
              </details>
            )}
          </div>
        </Card>

        {auto && (() => {
          const keyed = [!!g.secretKey, !!g.paradiseKey, !!(g.fruitfyToken && g.fruitfyStore && g.fruitfyProduct), !!g.atomicfyKey].filter(Boolean).length;
          return (
          <Card title="Mais de um gateway ao mesmo tempo" desc="Se um falhar, o cliente recebe o Pix por outro que tiver chave salva." icon={LifeBuoy} className="lg:col-span-2" action={<Pill tone={g.backup && keyed >= 2 ? 'ok' : 'warn'}>{!g.backup ? 'Desligada' : keyed >= 2 ? 'Reserva ligada' : 'Falta a chave de outro gateway'}</Pill>}>
            <div className="-my-1"><Toggle icon={LifeBuoy} label="Reserva automática" desc={`Primeiro a ${name}. Se ela não gerar o Pix, outro gateway com chave salva gera na hora, sem o cliente perceber.`} checked={!!g.backup} onChange={(v) => patch('gateway', { backup: v })} /></div>
            {last && <div className="mt-3 space-y-2">{([['IronPay', last.ironpay], ['Paradise', last.paradise], ['Fruitfy', last.fruitfy], ['AtomicfyPag', last.atomicfy]] as const).map(([label, s]) => s && (
              <Notice key={label} tone={s.ok ? 'ok' : 'error'}>{s.ok ? `${label}: último Pix gerado em ${fmtDateTime(s.at)}.` : `${label}: não gerou o Pix em ${fmtDateTime(s.at)}. ${s.error ?? ''}`}</Notice>
            ))}</div>}
          </Card>
          );
        })()}

        {auto ? (
          <Card title="Confirmação do pagamento" desc="Automática, sem nada para cadastrar." icon={Link2} className="lg:col-span-2" action={<Pill tone={/^https:/.test(cfg.store.siteUrl || origin) ? 'ok' : 'off'}>{/^https:/.test(cfg.store.siteUrl || origin) ? 'Aviso ligado' : 'Só consulta'}</Pill>}>
            <p className="text-[13.5px] text-slate-600 leading-relaxed">Cada cobrança leva o endereço de aviso da loja. Quando a {name} avisa, a loja consulta a cobrança na {name} e só então marca o pedido como pago. Se o aviso não chegar, a loja confere os pedidos em aberto a cada 5 minutos. O aviso só funciona com o site publicado em https.</p>
          </Card>
        ) : (
        <Card title="Webhook de confirmação" desc="O gateway avisa a loja quando um pagamento é aprovado." icon={Webhook} className="lg:col-span-2" action={<Pill tone={g.webhookSecret ? 'ok' : 'warn'}>{g.webhookSecret ? 'Segredo definido' : 'Sem segredo'}</Pill>}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-4">
              <div>
                <Label>URL do webhook</Label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 truncate bg-slate-100 border border-slate-200 rounded-lg px-3 h-10 flex items-center text-[13px] font-mono text-slate-700">{webhookUrl}</code>
                  <CopyBtn text={webhookUrl} />
                </div>
              </div>
              <div>
                <Field label="Segredo do webhook" type="password" value={g.webhookSecret} onChange={(v) => patch('gateway', { webhookSecret: v.trim() })}
                  hint="Obrigatório. Sem segredo, toda chamada ao webhook é recusada." />
                <div className="mt-2"><Btn small variant="outline" icon={Dices} onClick={generateSecret}>Gerar segredo aleatório</Btn></div>
                {fresh && (
                  <div className="mt-3"><Notice tone="warn" title="Copie agora e salve">
                    <div className="flex items-center gap-2 mt-1"><code className="flex-1 min-w-0 break-all font-mono text-[12px]">{fresh}</code><CopyBtn text={fresh} /></div>
                    <div className="mt-1">Depois que você sair desta tela, só os 4 últimos caracteres ficam visíveis.</div>
                  </Notice></div>
                )}
              </div>
            </div>
            <div>
              <Label>Chamada esperada</Label>
              <pre className="text-[12.5px] leading-relaxed bg-[#0b1120] text-slate-100 rounded-xl p-4 overflow-x-auto font-mono">{`POST ${webhookUrl}
x-signature: SEU_SEGREDO
Content-Type: application/json

{ "orderId": "AS…", "paid": true }`}</pre>
              <p className="text-[12.5px] text-slate-500 mt-2 leading-snug">Ao receber, a loja marca o pedido como pago, registra “Pagamento confirmado” no rastreio e envia o e-mail ao cliente.</p>
            </div>
          </div>
        </Card>
        )}
      </div>

      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={reload} />
      {toast.node}
    </div>
  );
}
