'use client';
import { AtSign, Building2, CalendarClock, CalendarX, Clock, FileText, Globe, Headset, MapPin, MessageCircle, Store, Tag, Type } from 'lucide-react';
import { fmtCnpj, validCnpj } from '@/lib/validators';
import { Card, Field, Loading, Notice, PageHeader, SaveBar, useConfig, useToast } from '@/components/admin/ui';

export default function LojaAdmin() {
  const { cfg, patch, save, saving, dirty, error, reload, lastError } = useConfig();
  const toast = useToast();
  if (!cfg) return <Loading error={error} retry={reload} />;
  const s = cfg.store;

  async function onSave() {
    const wa = (s.supportWhatsapp || '').replace(/\D/g, '');
    if (wa && (wa.length < 12 || wa.length > 13)) return toast.show('WhatsApp: use DDI + DDD + número, só dígitos. Ex.: 5511987654321', 'error');
    if (s.siteUrl && !/^https?:\/\//i.test(s.siteUrl)) return toast.show('O endereço do site precisa começar com https://', 'error');
    const ok = await save('store', { ...cfg, store: { ...s, expireDays: Number(s.expireDays), reminderHours: Number(s.reminderHours), supportWhatsapp: wa, siteUrl: (s.siteUrl || '').trim().replace(/\/$/, '') } });
    toast.show(ok ? 'Dados da loja salvos.' : lastError.current || 'Não foi possível salvar.', ok ? 'ok' : 'error');
  }

  const noCompany = !s.companyName || !s.cnpj || !s.companyAddress;

  return (
    <div>
      <PageHeader icon={Store} title="Loja" desc="Informações gerais usadas na loja, no suporte e nos e-mails." />
      {noCompany && <div className="mb-4"><Notice tone="warn" title="Faltam os dados da empresa">Razão social, CNPJ e endereço são obrigatórios em loja online (Decreto 7.962/2013). Eles aparecem no rodapé, nos termos e na política de privacidade.</Notice></div>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Identidade" desc="Como a loja se apresenta ao cliente." icon={Store}>
          <div className="space-y-4">
            <Field icon={Type} label="Nome da loja" value={s.name} onChange={(v) => patch('store', { name: v })} />
            <Field icon={Globe} label="Endereço do site" value={s.siteUrl} onChange={(v) => patch('store', { siteUrl: v })} placeholder="https://www.sualoja.com.br" mono hint="Usado nos links dos e-mails." />
          </div>
        </Card>
        <Card title="Atendimento" desc="Canais mostrados na página de suporte." icon={Headset}>
          <div className="space-y-4">
            <Field icon={MessageCircle} label="WhatsApp do suporte" value={s.supportWhatsapp} onChange={(v) => patch('store', { supportWhatsapp: v })} placeholder="5511987654321" mono hint="DDI + DDD + número, só dígitos." />
            <Field icon={AtSign} label="E-mail do suporte" value={s.supportEmail} onChange={(v) => patch('store', { supportEmail: v.trim() })} />
          </div>
        </Card>
        <Card title="Empresa" desc="Aparece no rodapé, nos termos e na privacidade." icon={Building2}>
          <div className="space-y-4">
            <Field icon={FileText} label="Razão social" value={s.companyName} onChange={(v) => patch('store', { companyName: v })} />
            <Field icon={Building2} label="CNPJ" value={s.cnpj} onChange={(v) => patch('store', { cnpj: v })} placeholder="00.000.000/0000-00" mono
              error={s.cnpj && s.cnpj.replace(/[^0-9a-z]/gi, '').length >= 14 && !validCnpj(s.cnpj) ? 'CNPJ inválido. Confira os números.' : undefined}
              ok={validCnpj(s.cnpj || '') ? fmtCnpj(s.cnpj) : undefined} />
            <Field icon={MapPin} label="Endereço completo" value={s.companyAddress} onChange={(v) => patch('store', { companyAddress: v })} placeholder="Rua, número, bairro, cidade/UF, CEP" />
          </div>
        </Card>
        <div className="space-y-4">
          <Card title="Promoção" desc="Aparece na faixa acima do preço do produto e nos selos da loja." icon={Tag}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field icon={Tag} label="Nome" value={s.promoName} onChange={(v) => patch('store', { promoName: v })} placeholder="Ex.: Ofertas Relâmpago" maxLength={30} />
              <Field icon={CalendarX} label="Último dia" type="date" value={s.campaignEnds} onChange={(v) => patch('store', { campaignEnds: v })} />
              <Field icon={Tag} label="Cupom" value={s.promoCoupon} onChange={(v) => patch('store', { promoCoupon: v.toUpperCase() })} placeholder="Ex.: PRORROGABLACK" maxLength={20} hint="Dá nome ao desconto que já está no preço. Em branco = sem cupom." />
            </div>
            <p className="text-[12.5px] text-slate-500 mt-3 leading-snug">Sem data, o cronômetro vai até 23:59 e recomeça todo dia, com a data de entrega de quem pede hoje. Com o último dia preenchido, ele mostra “Termina em” até esse dia e depois a faixa some. Nome em branco esconde a faixa.</p>
          </Card>
          <Card title="Pedidos não pagos" desc="Libera o estoque de quem não concluiu o pagamento." icon={Clock}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field icon={CalendarClock} label="Cancelar depois de (dias)" type="number" value={s.expireDays} onChange={(v) => patch('store', { expireDays: v })} hint="0 = nunca cancelar." />
              <Field icon={Clock} label="Lembrar depois de (horas)" type="number" value={s.reminderHours} onChange={(v) => patch('store', { reminderHours: v })} hint="Um e-mail só. 0 = não lembrar." />
            </div>
          </Card>
        </div>
      </div>
      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={reload} />
      {toast.node}
    </div>
  );
}
