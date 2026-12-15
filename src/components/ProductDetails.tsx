'use client';
import { useState } from 'react';
import { I } from './icons';
import { useCatalog } from './ShopContext';

export function Especificacao() {
  const PRODUCT = useCatalog();
  const [open, setOpen] = useState(false);
  return (
    <section className="border-t">
      <button onClick={() => setOpen((v) => !v)} className="w-full px-3 py-3.5 flex items-center justify-between text-[14px] text-ink">
        <span className="font-medium">Especificação</span>
        <I.Chevron className={`w-3.5 h-3.5 text-ink-faint transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="px-3 pb-4">
          <table className="w-full text-[13px]">
            <tbody>
              {PRODUCT.specs.map((s, i) => (
                <tr key={i} className="align-top">
                  <td className="py-1.5 text-ink-faint w-[42%] pr-3">{s.k}</td>
                  <td className="py-1.5 text-ink">{s.v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function Descricao() {
  const PRODUCT = useCatalog();
  const [open, setOpen] = useState(false);
  return (
    <section className="px-3 py-4 border-t">
      <div className="text-[14px] font-bold">Descrição</div>
      <p className={`text-[13px] text-ink mt-2 whitespace-pre-line leading-relaxed ${open ? '' : 'line-clamp-[6]'}`}>
        {PRODUCT.description}
      </p>
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full text-center text-[14px] text-ink-soft mt-3 flex items-center justify-center gap-1 border-t pt-3"
      >
        {open ? 'Ver Menos' : 'Ver Mais'}
        <I.Chevron className={`w-3.5 h-3.5 transition-transform ${open ? '-rotate-90' : 'rotate-90'}`} />
      </button>
    </section>
  );
}
