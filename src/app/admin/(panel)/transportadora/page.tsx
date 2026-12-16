'use client';
import { useEffect, useState } from 'react';
import { AtSign, Building2, CalendarClock, Code2, ExternalLink, FlaskConical, Globe, KeyRound, MapPin, PackageCheck, PackagePlus, Phone, PlugZap, Trash2, Truck, Type } from 'lucide-react';
import { api, Btn, Card, CopyBtn, Field, Loading, Notice, PageHeader, Pill, SaveBar, Toggle, cx, inputCls, useConfig, useToast } from '@/components/admin/ui';
import { cleanDomain, validDomain } from '@/lib/carrier-url';
import { fmtCnpj, fmtPhone, onlyDigits, validCnpj } from '@/lib/validators';

export default function TransportadoraAdmin() {
  const { cfg, patch, save, saving, dirty, error, reload, lastError } = useConfig();
  const [testCode, setTestCode] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const toast = useToast();

  if (!cfg) return <Loading error={error} retry={reload} />;
  const c = cfg.carrier;

  async function onSave() {
    const days = Number(c.totalDays);
    if (!Number.isInteger(days) || days < 1 || days > 120) return toast.show('O prazo máximo deve ser um número de dias entre 1 e 120.', 'error');
    if (c.baseUrl && !/^https?:\/\//i.test(c.baseUrl)) return toast.show('A URL base precisa começar com https://', 'error');
    const phone = onlyDigits(c.phone);
    if (phone && phone.length !== 10 && phone.length !== 11) return toast.show('Telefone: use DDD + número, sem o 55. Ex.: 11987654321', 'error');
    const ok = await save('carrier', { ...cfg, carrier: { ...c, phone, totalDays: days, baseUrl: (c.baseUrl || '').trim() } });
    toast.show(ok ? 'Transportadora salva.' : lastError.current || 'Não foi possível salvar.', ok ? 'ok' : 'error');
  }

  async function test() {
    if (dirty) return toast.show('Salve as alterações antes de testar.', 'error');
    setTesting(true);
    setResult(null);
    setResult(await api('/api/admin/test-carrier', { code: testCode.trim() }));
    setTesting(false);
  }

  return (
    <div>
      <PageHeader icon={Truck} title="Transportadora" desc="O site de rastreio da transportadora, o código gerado em cada pedido e a integração com o seu sistema de entregas.">
        <Pill tone={c.baseUrl ? 'ok' : 'off'}>{c.baseUrl ? 'API configurada' : 'Rastreio manual'}</Pill>
        <Btn variant="outline" icon={ExternalLink} href="/transportadora" target="_blank">Abrir site da transportadora</Btn>
      </PageHeader>

      <div className="mb-4">
        <Notice title="O código de rastreio nasce junto com o pedido">
          Cada pedido novo recebe um código no formato <span className="font-mono font-semibold">RN + 10 números</span> (ex.: RN4827193055). Ele aparece na confirmação da compra e nos e-mails,
          e é a chave de consulta no site da transportadora e na sua API. O formato é próprio, diferente do dos Correios, para o cliente não consultar no lugar errado.
        </Notice>
      </div>

      <div className="mb-4"><DomainCard c={c} dirty={dirty} onChange={(v) => patch('carrier', { domain: v })} onChecked={reload} toast={toast.show} /></div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Dados da transportadora" desc="Nome e prazo aparecem também no checkout e nos e-mails; CNPJ, endereço e telefone, no site da transportadora." icon={Truck}>
          <div className="space-y-4">
            <Field icon={Type} label="Nome exibido ao cliente" value={c.name} onChange={(v) => patch('carrier', { name: v })} />
            <Field icon={Building2} label="CNPJ" value={c.cnpj} onChange={(v) => patch('carrier', { cnpj: v })} placeholder="00.000.000/0000-00" mono
              error={c.cnpj && c.cnpj.replace(/[^0-9a-z]/gi, '').length >= 14 && !validCnpj(c.cnpj) ? 'CNPJ inválido. Confira os números.' : undefined}
              ok={validCnpj(c.cnpj || '') ? fmtCnpj(c.cnpj) : undefined} />
            <Field icon={MapPin} label="Endereço completo" value={c.address} onChange={(v) => patch('carrier', { address: v })} placeholder="Rua, número, bairro, cidade/UF, CEP" />
            <Field icon={Phone} label="Telefone / WhatsApp" value={c.phone} onChange={(v) => patch('carrier', { phone: v })} placeholder="11987654321" mono
              hint="DDD + número. Celular também vira botão de WhatsApp. Em branco, vale o contato da loja." ok={/^\d{10,11}$/.test(onlyDigits(c.phone)) ? fmtPhone(c.phone) : undefined} />
            <Field icon={AtSign} label="E-mail do SAC" value={c.sacEmail} onChange={(v) => patch('carrier', { sacEmail: v.trim() })} placeholder="sac@transportadora.com.br"
              hint="Aparece no site e recebe as respostas dos e-mails de rastreio. Para ter caixa de entrada, veja E-mails." />
            <Field icon={CalendarClock} label="Prazo máximo de entrega (dias)" type="number" value={c.totalDays} onChange={(v) => patch('carrier', { totalDays: v })}
              hint="Aparece no checkout, nos e-mails e no site da transportadora." />
            <div className="border-t border-slate-100 pt-1">
              <Toggle icon={PackageCheck} label="Marcar como enviado automaticamente" desc="No dia seguinte ao pagamento. Domingo e feriado nacional passam para o próximo dia. O cliente recebe o e-mail de postagem e o prazo começa a contar."
                checked={!!c.autoShip} onChange={(v) => patch('carrier', { autoShip: v })} />
              {c.autoShip && (
                <label className="flex flex-wrap items-center gap-2 pb-1 text-[13.5px] text-slate-700">
                  A partir das
                  <select value={c.autoShipHour} onChange={(ev) => patch('carrier', { autoShipHour: Number(ev.target.value) })} className={cx(inputCls, 'w-auto cursor-pointer')}>
                    {Array.from({ length: 15 }, (_, i) => i + 8).map((h) => <option key={h} value={h}>{h}h</option>)}
                  </select>
                  <span className="text-[12.5px] text-slate-500">Escolha uma hora em que tudo já foi postado.</span>
                </label>
              )}
            </div>
          </div>
        </Card>

        <Card title="Integração por API" desc="Opcional. O site consulta o seu sistema pelo código do pedido. Sem API, o cliente vê as movimentações que você lança em Rastreio." icon={PlugZap}>
          <div className="space-y-4">
            <Field icon={Globe} label="URL base da API" value={c.baseUrl} onChange={(v) => patch('carrier', { baseUrl: v })} placeholder="https://api.suatransportadora.com.br" mono
              hint="A cada consulta do cliente, o site chama GET {URL base}/track/{código}" />
            <Field icon={KeyRound} label="Chave da API" type="password" value={c.apiKey} onChange={(v) => patch('carrier', { apiKey: v })} hint="Enviada como Authorization: Bearer …" />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start mt-4">
        <Card title="Testar conexão" desc="Consulta a API salva com um código de rastreio real." icon={FlaskConical}>
          <div className="flex gap-2">
            <input value={testCode} onChange={(e) => setTestCode(e.target.value.toUpperCase())} placeholder="Código de rastreio para teste" aria-label="Código para teste"
              className={cx(inputCls, 'flex-1 min-w-0 font-mono text-[13px]')} />
            <Btn variant="dark" icon={FlaskConical} onClick={test} busy={testing} disabled={!c.baseUrl}>Testar</Btn>
          </div>
          {!c.baseUrl && <p className="text-[12.5px] text-slate-500 mt-2">Informe e salve a URL base para habilitar o teste.</p>}
          {result && (
            <div className="mt-3">
              {result.ok
                ? <Notice tone="ok">Conexão OK — resposta em {result.ms} ms com {result.events} movimentação(ões).</Notice>
                : <Notice tone="error">{result.error || 'Falha no teste.'}{result.http ? ` (HTTP ${result.http})` : ''}</Notice>}
            </div>
          )}
        </Card>

        <Card title="Formato que a API deve responder" desc="Para quem for integrar o sistema da transportadora." icon={Code2}>
          <pre className="text-[12.5px] leading-relaxed bg-[#0b1120] text-slate-100 rounded-xl p-4 overflow-x-auto font-mono">{`GET /track/RN4827193055
Authorization: Bearer SUA_CHAVE

{
  "status": "Em trânsito",
  "events": [
    { "date": "2026-12-14T09:30:00-03:00",
      "status": "Objeto postado",
      "location": "Belo Horizonte/MG" }
  ]
}`}</pre>
          <p className="text-[12.5px] text-slate-500 mt-2 leading-snug">As movimentações da API aparecem junto com as lançadas no admin, em ordem de data. Se a API estiver fora do ar, o cliente continua vendo as registradas aqui.</p>
        </Card>
      </div>
      <div className="mt-4"><Inbound hint={c.inboundKeyHint} siteUrl={cfg.store.siteUrl} toast={toast.show} /></div>
      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={reload} />
      {toast.node}
    </div>
  );
}

/** Domínio comprado só para o site da transportadora. */
function DomainCard({ c, dirty, onChange, onChecked, toast }: { c: any; dirty: boolean; onChange: (v: string) => void; onChecked: () => void; toast: (m: string, t?: 'ok' | 'error') => void }) {
  const [busy, setBusy] = useState(false);
  const domain = cleanDomain(c.domain);
  const on = !!domain && !!c.domainOn && !dirty;
  async function check() {
    if (dirty) return toast('Salve o domínio antes de conferir.', 'error');
    setBusy(true);
    const j = await api('/api/admin/carrier-domain', {});
    setBusy(false);
    toast(j.ok ? 'Domínio funcionando. Os links de rastreio já usam ele.' : j.error || 'Não foi possível conferir.', j.ok ? 'ok' : 'error');
    onChecked();
  }
  return (
    <Card title="Domínio da transportadora" desc="O site de rastreio abre direto no domínio que você comprou para ela, separado da loja." icon={Globe}
      action={<Pill tone={on ? 'ok' : domain ? 'warn' : 'off'}>{on ? 'Funcionando' : domain ? 'Falta conferir' : 'Sem domínio próprio'}</Pill>}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-3 min-w-0">
          <Field icon={Globe} label="Domínio" value={c.domain} onChange={onChange} placeholder="transportadorarn.com.br" mono
            error={domain && domain.includes('.') && !validDomain(domain) ? 'Domínio inválido.' : undefined}
            hint="Só o endereço, sem https. Em branco, o site continua em /transportadora, dentro da loja." />
          <div className="flex flex-wrap gap-2">
            <Btn variant="dark" icon={PlugZap} onClick={check} busy={busy} disabled={!domain}>Conferir domínio</Btn>
            {on && <Btn variant="outline" icon={ExternalLink} href={`https://${domain}`} target="_blank">Abrir</Btn>}
          </div>
        </div>
        <ol className="list-decimal pl-5 space-y-1.5 text-[13px] text-slate-600 leading-snug">
          <li>Escreva o domínio aqui e salve.</li>
          <li>Na Vercel, abra o projeto da loja, vá em <b>Settings → Domains</b> e adicione o mesmo domínio.</li>
          <li>A Vercel mostra os registros de <b>DNS</b>. Copie os dois campos (tipo e valor) para o site onde você comprou o domínio.</li>
          <li>Volte aqui e toque em <b>Conferir domínio</b>. Até dar certo, os links continuam usando o endereço da loja.</li>
        </ol>
      </div>
    </Card>
  );
}

/** Chave para o sistema de entregas do lojista puxar pedidos e mandar movimentações. */
function Inbound({ hint, siteUrl, toast }: { hint?: string; siteUrl?: string; toast: (m: string, t?: 'ok' | 'error') => void }) {
  const [last4, setLast4] = useState(hint || '');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const base = siteUrl || origin;

  async function act(action: 'create' | 'revoke') {
    if (last4 && !window.confirm(action === 'create' ? 'Gerar uma chave nova? A atual para de funcionar na hora.' : 'Revogar a chave? O seu sistema perde o acesso na hora.')) return;
    setBusy(true);
    const j = await api('/api/admin/integration', { action });
    setBusy(false);
    if (!j.ok) return toast(j.error || 'Não foi possível concluir.', 'error');
    setKey(action === 'create' ? j.key : '');
    setLast4(action === 'create' ? j.hint : '');
    toast(action === 'create' ? 'Chave gerada.' : 'Chave revogada.');
  }

  const pre = 'text-[12.5px] leading-relaxed bg-[#0b1120] text-slate-100 rounded-xl p-4 overflow-x-auto font-mono';
  return (
    <Card title="Ligar o seu sistema de entregas na loja" desc="O seu sistema puxa os pedidos pagos e manda as movimentações. Elas aparecem no site da transportadora na hora." icon={PackagePlus}
      action={<Pill tone={last4 ? 'ok' : 'off'}>{last4 ? `Chave ••••${last4}` : 'Desligado'}</Pill>}>
      <div className="flex flex-wrap gap-2">
        <Btn variant="dark" icon={KeyRound} busy={busy} onClick={() => act('create')}>{last4 ? 'Gerar chave nova' : 'Gerar chave'}</Btn>
        {last4 && <Btn variant="danger" icon={Trash2} disabled={busy} onClick={() => act('revoke')}>Revogar</Btn>}
      </div>
      {key && (
        <div className="mt-3"><Notice tone="warn" title="Copie agora. Ela não aparece de novo.">
          <div className="flex items-center gap-2 mt-1"><code className="flex-1 min-w-0 break-all font-mono text-[12px]">{key}</code><CopyBtn text={key} /></div>
        </Notice></div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-slate-700 mb-1.5">1. Puxar os pedidos pagos</div>
          <pre className={pre}>{`GET ${base}/api/integracao/pedidos?status=pago
Authorization: Bearer SUA_CHAVE`}</pre>
          <p className="text-[12.5px] text-slate-500 mt-2 leading-snug">Devolve código, destinatário, endereço e itens. <b>status</b> aceita pago, enviado, entregue, aguardando, cancelado ou todos. Também aceita <b>desde</b>, <b>limite</b> (até 200) e <b>pagina</b>.</p>
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-slate-700 mb-1.5">2. Mandar uma movimentação</div>
          <pre className={pre}>{`POST ${base}/api/integracao/movimentacoes
Authorization: Bearer SUA_CHAVE
Content-Type: application/json

{ "codigo": "RN4827193055",
  "status": "Objeto em trânsito",
  "local": "Extrema/MG",
  "data": "2026-12-15T10:00:00-03:00",
  "situacao": "enviado" }`}</pre>
          <p className="text-[12.5px] text-slate-500 mt-2 leading-snug"><b>situacao</b> é opcional: enviado ou entregue muda o pedido e avisa o cliente por e-mail. Mandar a mesma movimentação duas vezes não duplica. Data no futuro é recusada.</p>
        </div>
      </div>
    </Card>
  );
}
