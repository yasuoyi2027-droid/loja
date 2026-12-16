'use client';
import { CalendarClock, CalendarDays, MessageSquareText, Plus, Trash2, Truck, Type, Wallet } from 'lucide-react';
import { Btn, Card, Field, Loading, Notice, PageHeader, Pill, SaveBar, Toggle, useConfig, useToast } from '@/components/admin/ui';
import { deliveryText, isoDay, type DeliveryOption } from '@/lib/delivery';

// no formulário, dias e preço ficam como texto enquanto a pessoa digita
type Draft = Omit<DeliveryOption, 'days' | 'price'> & { days: number | string; price: number | string };
const num = (v: number | string) => Number(String(v).replace(',', '.')) || 0;

export default function EntregaAdmin() {
  const { cfg, patch, save, saving, dirty, error, reload, lastError } = useConfig();
  const toast = useToast();
  if (!cfg) return <Loading error={error} retry={reload} />;
  const list: Draft[] = cfg.delivery.options;
  const set = (options: Draft[]) => patch('delivery', { options });
  const change = (id: string, v: Partial<Draft>) => set(list.map((o) => (o.id === id ? { ...o, ...v } : o)));
  const on = list.filter((o) => o.active).length;

  async function onSave() {
    if (!on) return toast.show('Deixe pelo menos uma opção de entrega ligada.', 'error');
    const ok = await save('delivery');
    toast.show(ok ? 'Entrega salva.' : lastError.current || 'Não foi possível salvar.', ok ? 'ok' : 'error');
  }
  const add = () => set([...list, { id: Math.random().toString(36).slice(2, 10), name: '', text: 'Receba até {data}', days: 5, date: '', price: 0, active: true }]);

  return (
    <div>
      <PageHeader icon={CalendarClock} title="Entrega" desc="As opções que o cliente escolhe no checkout, com a data e a frase de cada uma.">
        <Pill tone={on ? 'ok' : 'warn'}>{on === 1 ? '1 opção ligada' : `${on} opções ligadas`}</Pill>
        {list.length < 10 && <Btn icon={Plus} onClick={add}>Nova opção</Btn>}
      </PageHeader>

      <Notice tone="warn" title="A data que aparece aqui vira compromisso com o cliente">
        Ela fica gravada no pedido e aparece também no e-mail e no rastreio. Se a encomenda não chegar até esse dia, o cliente pode cancelar e pedir o dinheiro de volta (CDC, art. 35). Use um prazo que você consegue cumprir.
      </Notice>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start mt-4">
        {list.map((o, i) => {
          const past = !!o.date && o.date < isoDay();
          return (
            <Card key={o.id} title={o.name || 'Nova opção'} icon={Truck} desc={i === 0 ? 'A primeira opção ligada já vem marcada no checkout e aparece na página do produto.' : undefined}
              action={list.length > 1 ? <Btn small variant="danger" icon={Trash2} onClick={() => { if (window.confirm(`Excluir ${o.name || 'esta opção'}?`)) set(list.filter((x) => x.id !== o.id)); }}>Excluir</Btn> : undefined}>
              <div className="space-y-4">
                <div className="-my-3"><Toggle label="Mostrar no checkout" checked={o.active} onChange={(v) => change(o.id, { active: v })} /></div>
                <Field icon={Type} label="Nome" value={o.name} maxLength={40} onChange={(v) => change(o.id, { name: v })} placeholder="Ex.: Correios SEDEX" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field icon={CalendarClock} label="Dias a partir de hoje" type="number" value={o.days} onChange={(v) => change(o.id, { days: v })} hint="Conta sozinho a partir do dia em que o cliente compra." />
                  <Field icon={CalendarDays} label="Ou uma data fixa" type="date" value={o.date} onChange={(v) => change(o.id, { date: v })} error={past ? 'Esta data já passou. Valem os dias ao lado.' : undefined} hint="Em branco, valem os dias ao lado." />
                </div>
                <Field icon={MessageSquareText} label="Frase" value={o.text} maxLength={80} onChange={(v) => change(o.id, { text: v })} hint="Onde estiver {data}, entra o dia da entrega." />
                <Field icon={Wallet} label="Acréscimo no frete (R$)" inputMode="decimal" value={o.price} onChange={(v) => change(o.id, { price: v })} hint="0 = grátis, quando o frete dos produtos está grátis." />
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-3">
                  <div className="text-[12px] text-slate-500">O cliente vê</div>
                  <div className="text-[14px] font-semibold text-slate-900 mt-0.5">{o.name || 'Nome da opção'}</div>
                  <div className="text-[13.5px] text-slate-700">{deliveryText({ ...o, days: Math.min(120, Math.max(0, Math.round(num(o.days)))), price: num(o.price) })}</div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={reload} />
      {toast.node}
    </div>
  );
}
