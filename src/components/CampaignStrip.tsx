import { brl } from '@/lib/format';

/** "Black Friday prorrogada" vira nome + complemento, para o nome ter o peso e o resto ficar discreto. */
export function splitCampaign(name: string): [string, string] {
  const m = name.trim().match(/^(.*\S)\s+(prorrogad[ao]|estendid[ao]|antecipad[ao])$/i);
  return m ? [m[1], m[2].toLowerCase()] : [name.trim(), ''];
}

/** Faixa de preço da promoção em andamento, de ponta a ponta, logo abaixo das fotos. */
export function CampaignStrip({ name, price, from, off, ends }: { name: string; price: number; from: number; off: number; ends?: string }) {
  const [title, extra] = splitCampaign(name);
  const until = ends ? `até ${ends.slice(8, 10)}/${ends.slice(5, 7)}` : '';
  const line = [extra, until].filter(Boolean).join(' ');
  return (
    <section className="mt-1 bg-[#111] text-white px-3 py-3 flex items-center justify-between gap-4">
      <div className="shrink-0">
        <div className="text-[28px] font-extrabold leading-none tracking-tight">{brl(price)}</div>
        {off > 0 && (
          <div className="mt-2 flex items-center gap-1.5 text-[12px] leading-none">
            <s className="text-white/60">{brl(from)}</s>
            <span className="bg-brand font-bold px-1.5 py-[3px] rounded-[3px]">-{off}%</span>
          </div>
        )}
      </div>
      <div className="min-w-0 text-right">
        <div className="text-[17px] font-extrabold uppercase leading-[1.1] tracking-tight">{title}</div>
        {line && <div className="text-[12px] text-white/70 leading-none mt-1.5 first-letter:uppercase">{line}</div>}
      </div>
    </section>
  );
}
