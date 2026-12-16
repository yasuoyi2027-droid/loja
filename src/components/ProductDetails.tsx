'use client';
import { useState } from 'react';
import { I } from './icons';
import { useCatalog } from './ShopContext';

export function Especificacao() {
  const { specs } = useCatalog();
  const [open, setOpen] = useState(false);
  if (!specs.length) return null;
  return (
    <section>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="w-full px-3 h-12 flex items-center gap-4 text-ink">
        <span className="text-[14px] font-medium">Especificação</span>
        <span className="ml-auto min-w-0 truncate text-[14px]">{open ? '' : specs.map((s) => s.k).join(', ')}</span>
        <I.Chevron className={`w-3.5 h-3.5 shrink-0 text-[#bdbdbd] transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <dl className="px-3 pb-3 text-[14px] leading-5">
          {specs.map((s, i) => (
            <div key={i} className="flex gap-3 py-1.5">
              <dt className="w-[42%] shrink-0 text-[#757575]">{s.k}</dt>
              <dd className="text-ink">{s.v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

export function Descricao() {
  const { description } = useCatalog();
  const [open, setOpen] = useState(false);
  if (!description) return null;
  return (
    <section className="border-t border-line">
      <div className="px-3 pt-3.5 pb-4">
        <h2 className="text-[14px] font-medium text-ink">Descrição</h2>
        <p className={`text-[14px] text-[#555] mt-2.5 whitespace-pre-line leading-[22px] ${open ? '' : 'line-clamp-5'}`}>{description}</p>
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="w-full h-12 border-t border-line text-[14px] text-ink flex items-center justify-center gap-2">
        {open ? 'Ver Menos' : 'Ver Mais'}
        <I.Chevron className={`w-3 h-3 text-[#9e9e9e] ${open ? '-rotate-90' : 'rotate-90'}`} />
      </button>
    </section>
  );
}
