'use client';
import { useState } from 'react';

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="space-y-2">
      {items.map((f, i) => (
        <div key={f.q} className="bg-white border border-gray-200 rounded-lg">
          <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="w-full text-left px-3 py-3 flex items-center justify-between gap-3 text-sm font-medium text-ink">
            {f.q}
            <span className="text-ink-faint text-lg leading-none shrink-0">{open === i ? '−' : '+'}</span>
          </button>
          {open === i && <div className="px-3 pb-3 text-[13px] text-ink-soft leading-relaxed">{f.a}</div>}
        </div>
      ))}
    </div>
  );
}
