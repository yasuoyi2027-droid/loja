// Opções de entrega do checkout, cadastradas em Painel → Entrega. Compartilhado entre navegador e servidor.

export type DeliveryOption = {
  id: string;
  name: string; // "Entrega padrão", "SEDEX"…
  text: string; // frase mostrada ao cliente; {data} vira a data de entrega
  days: number; // dias contados a partir do dia da compra
  date: string; // AAAA-MM-DD: data fixa. Depois que ela passa, voltam a valer os dias
  price: number; // somado ao frete dos produtos; 0 = sem acréscimo
  active: boolean;
};
/** O que foi prometido ao cliente fica gravado no pedido: mudar o painel depois não muda a data dele. */
export type OrderDelivery = { id: string; name: string; text: string; until: string };

export const DEFAULT_OPTIONS: DeliveryOption[] = [
  { id: 'padrao', name: 'Entrega padrão', text: 'Receba até {data}', days: 5, date: '', price: 0, active: true },
  { id: 'sedex', name: 'Correios SEDEX', text: 'Receba até {data}', days: 5, date: '', price: 0, active: false },
  { id: 'pac', name: 'Correios PAC', text: 'Receba até {data}', days: 10, date: '', price: 0, active: false },
];

const SP = 3 * 36e5; // Brasília é UTC-3 o ano inteiro
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const isoDay = (ms = Date.now()) => new Date(ms - SP).toISOString().slice(0, 10);

export const activeOptions = (list: DeliveryOption[]) => list.filter((o) => o.active);
export const untilOf = (o: DeliveryOption, now = Date.now()) => (o.date && o.date >= isoDay(now) ? o.date : isoDay(now + o.days * 864e5));
/** "2026-12-21" → "21 de dez" */
export const fmtUntil = (iso: string) => `${Number(iso.slice(8, 10))} de ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
export const deliveryText = (o: DeliveryOption, now = Date.now()) => o.text.replace(/\{data\}/gi, fmtUntil(untilOf(o, now)));
export const promise = (o: DeliveryOption, now = Date.now()): OrderDelivery => ({ id: o.id, name: o.name, text: deliveryText(o, now), until: untilOf(o, now) });

/** Maior prazo entre as opções ligadas, em dias a partir de hoje. É o que aparece nos textos gerais. */
export const promiseDays = (list: DeliveryOption[], now = Date.now()) =>
  Math.max(1, ...activeOptions(list).map((o) => Math.round((Date.parse(untilOf(o, now)) - Date.parse(isoDay(now))) / 864e5)));
