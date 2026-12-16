'use client';
import { CalendarClock, PauseCircle } from 'lucide-react';
import { shipPlan } from '@/lib/tracking';
import type { Order } from '@/lib/db';

export type AutoShipCfg = { autoShip: boolean; autoShipHour: number };

/** Quando o pedido pago vai ser marcado como enviado sozinho, com a opção de segurar. */
export function AutoShip({ o, cfg, busy, onHold }: { o: Order; cfg: AutoShipCfg; busy: boolean; onHold: (hold: boolean) => void }) {
  const plan = shipPlan(o, cfg);
  if (!plan) return null;
  const when = new Date(plan.at).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
  const held = plan.state === 'held', Icon = held ? PauseCircle : CalendarClock;
  return (
    <div className="flex items-start gap-2 text-[13px] text-slate-600">
      <Icon className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
      <span>
        {held ? 'Envio automático pausado neste pedido. Marque como enviado quando postar.'
          : plan.state === 'missed' ? 'Pedido antigo: o envio automático não mexe nele. Marque como enviado se já postou.'
          : `Será marcado como enviado ${when}, a partir das ${cfg.autoShipHour}h.`}{' '}
      {plan.state !== 'missed' && <button type="button" disabled={busy} onClick={() => onHold(!held)} className="font-semibold text-brand hover:underline">{held ? 'Voltar ao automático' : 'Não enviar ainda'}</button>}
      </span>
    </div>
  );
}
