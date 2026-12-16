import { CampaignCountdown } from './CampaignCountdown';

/** "Black Friday prorrogada" vira nome + complemento, para cada parte ter o seu destaque. */
export function splitCampaign(name: string): [string, string] {
  const m = name.trim().match(/^(.*\S)\s+(prorrogad[ao]|estendid[ao]|antecipad[ao])$/i);
  return m ? [m[1], m[2].toLowerCase()] : [name.trim(), ''];
}

/**
 * Banner animado da promoção. Com a data do último dia preenchida no painel, mostra a contagem até o fim dela.
 * As animações ficam em globals.css e param para quem pede menos movimento no aparelho.
 */
export function CampaignStrip({ name, off, freeShipping, ends, className = '' }: { name: string; off: number; freeShipping?: boolean; ends?: string; className?: string }) {
  const [title, extra] = splitCampaign(name);
  const [first, ...rest] = title.split(/\s+/);
  const big = title.length <= 13;
  const ticker = [name, off > 0 ? `${off}% OFF` : '', freeShipping ? 'Frete grátis' : '', ends ? `Até ${ends.slice(8, 10)}/${ends.slice(5, 7)}` : ''].filter(Boolean);
  const run = Array.from({ length: 4 }, () => ticker).flat();
  return (
    <div className={`camp relative overflow-hidden bg-[#0a0a0a] text-white ${className}`} role="img" aria-label={ticker.join(', ')}>
      <span className="camp-glow" /><span className="camp-glow camp-glow-2" /><span className="camp-lines" />
      <div className="relative flex items-center justify-between gap-3 px-4 pt-3.5 pb-3">
        <div className="min-w-0">
          <div className={`camp-title font-black italic uppercase leading-[.95] tracking-[-.03em] pr-1 ${big ? 'text-[29px] max-[359px]:text-[24px]' : 'text-[20px]'}`}>
            {first}{rest.length > 0 && <> <span className="camp-hot">{rest.join(' ')}</span></>}
          </div>
          <div className="mt-2 flex items-center gap-2 min-h-[20px]">
            {extra && <span className="camp-tag bg-brand text-[12px] font-extrabold uppercase tracking-[.14em] leading-none px-2.5 py-[5px]"><span className="block">{extra}</span></span>}
            {ends && <CampaignCountdown ends={ends} />}
          </div>
        </div>
        {off > 0 && (
          <div className="camp-off shrink-0 text-right leading-none">
            <div className="text-[34px] max-[359px]:text-[28px] font-black tracking-[-.04em]">{off}<span className="text-[20px] align-[9px]">%</span></div>
            <div className="text-[12px] font-extrabold tracking-[.2em] text-brand -mr-[.2em]">OFF</div>
          </div>
        )}
      </div>
      <div className="relative bg-brand overflow-hidden h-[22px] flex items-center">
        <div className="camp-ticker flex shrink-0 text-[11px] font-bold uppercase tracking-[.06em] whitespace-nowrap">
          {[0, 1].map((k) => <span key={k} className="flex shrink-0">{run.map((t, i) => <span key={i} className="flex items-center"><span className="px-3">{t}</span><span className="w-1 h-1 rounded-full bg-white/70" /></span>)}</span>)}
        </div>
      </div>
      <span className="camp-shine" />
    </div>
  );
}
