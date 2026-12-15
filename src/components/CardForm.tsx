'use client';
import { onlyDigits } from '@/lib/validators';

export type CardFields = { number: string; holder: string; expiry: string; cvv: string };
export const EMPTY_CARD: CardFields = { number: '', holder: '', expiry: '', cvv: '' };

export const cardPayload = (c: CardFields) => {
  const [m, y] = c.expiry.split('/');
  return { number: onlyDigits(c.number), holder: c.holder.trim(), month: Number(m), year: y?.length === 2 ? 2000 + Number(y) : 0, cvv: c.cvv };
};

const input = 'mt-1 w-full border border-gray-300 rounded px-3 py-2.5 text-[16px] outline-none focus:border-brand bg-white';

export function CardForm({ value, onChange }: { value: CardFields; onChange: (c: CardFields) => void }) {
  const set = (p: Partial<CardFields>) => onChange({ ...value, ...p });
  const expiry = (v: string) => {
    const d = onlyDigits(v).slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  };
  return (
    <div className="mt-3 space-y-3 text-[13px]">
      <label className="block">Número do cartão
        <input value={value.number} onChange={(e) => set({ number: onlyDigits(e.target.value).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ') })} inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" className={input} />
      </label>
      <label className="block">Nome como está no cartão
        <input value={value.holder} onChange={(e) => set({ holder: e.target.value.slice(0, 80) })} autoComplete="cc-name" autoCapitalize="characters" className={input} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">Validade
          <input value={value.expiry} onChange={(e) => set({ expiry: expiry(e.target.value) })} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/AA" className={input} />
        </label>
        <label className="block">CVV
          <input value={value.cvv} onChange={(e) => set({ cvv: onlyDigits(e.target.value).slice(0, 4) })} inputMode="numeric" autoComplete="cc-csc" placeholder="123" className={input} />
        </label>
      </div>
      <p className="text-[11px] text-ink-faint leading-snug">Cobrança à vista. Os dados do cartão são enviados à empresa de pagamento e não ficam salvos na loja.</p>
    </div>
  );
}
