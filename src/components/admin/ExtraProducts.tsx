'use client';
import { useState } from 'react';
import { ArrowLeft, ChevronDown, ExternalLink, Package, Plus, Tag, Trash2, X } from 'lucide-react';
import type { Product } from '@/data/products';
import { PhotoInput } from './PhotoInput';
import { Btn, Card, Field, Label, Switch, cx, inputCls, moneyInput, parseMoney } from './ui';

// Enquanto edita, os números ficam como texto (para aceitar vírgula) e a ficha é uma linha por característica.
export type ExtraDraft = Omit<Product, 'price' | 'priceFrom' | 'stock' | 'specs'> & { key: string; price: string; priceFrom: string; stock: string; specs: string; isNew?: boolean };

let n = 0;
export const toExtraDraft = (p: Product): ExtraDraft => ({ ...p, key: `p${++n}`, price: moneyInput(p.price), priceFrom: p.priceFrom > p.price ? moneyInput(p.priceFrom) : '', stock: String(p.stock), specs: p.specs.map((s) => `${s.k}: ${s.v}`).join('\n') });
export const toExtra = ({ key: _key, isNew: _new, ...d }: ExtraDraft): Product => ({
  ...d, sku: d.sku.trim().toUpperCase(), name: d.name.trim(), price: parseMoney(d.price),
  priceFrom: parseMoney(d.priceFrom.trim() ? d.priceFrom : d.price), // em branco = sem desconto
  stock: d.stock.trim() === '' ? NaN : Number(d.stock),
  specs: d.specs.split('\n').map((l) => { const i = l.indexOf(':'); return { k: l.slice(0, Math.max(0, i)).trim(), v: l.slice(i + 1).trim() }; }).filter((s) => s.k && s.v),
});

type Change = ExtraDraft[] | ((cur: ExtraDraft[]) => ExtraDraft[]);

/** Produtos da loja além do espelho: preço, estoque, fotos e textos. */
export function ExtraProducts({ list, onChange, onError }: { list: ExtraDraft[]; onChange: (v: Change) => void; onError: (m: string) => void }) {
  const [open, setOpen] = useState('');
  const set = (key: string, v: Partial<ExtraDraft>) => onChange((cur) => cur.map((x) => (x.key === key ? { ...x, ...v } : x)));
  const add = () => {
    const key = `p${++n}`;
    onChange((cur) => [...cur, { key, slug: '', sku: '', name: '', title: '', description: '', price: '', priceFrom: '', stock: '0', images: [], specs: '', active: true, isNew: true }]);
    setOpen(key);
  };
  return (
    <Card title="Outros produtos" desc="Cada um tem página própria e aparece na loja. Toque para editar." icon={Package} action={<Btn small variant="outline" icon={Plus} onClick={add}>Produto</Btn>}>
      <div className="space-y-2.5">
        {list.length === 0 && <p className="text-[13.5px] text-slate-500">Nenhum produto além do espelho.</p>}
        {list.map((p) => (
          <div key={p.key} className={cx('border border-slate-200 rounded-xl', !p.active && 'bg-slate-50')}>
            <div className="flex items-center gap-3 p-3">
              <button type="button" aria-expanded={open === p.key} onClick={() => setOpen(open === p.key ? '' : p.key)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                <span className="w-12 h-12 rounded-lg bg-slate-100 overflow-hidden shrink-0">{p.images[0] && <img src={p.images[0]} alt="" className="w-full h-full object-cover" />}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-medium text-slate-900 truncate">{p.name || 'Produto novo'}</span>
                  <span className="block text-[12.5px] text-slate-500 truncate">R$ {p.price || '0,00'} · {p.stock || 0} em estoque{!p.active && ' · fora da loja'}</span>
                </span>
                <ChevronDown className={cx('w-4 h-4 text-slate-400 shrink-0 transition-transform', open === p.key && 'rotate-180')} />
              </button>
              <Switch checked={p.active} onChange={(active) => set(p.key, { active })} label={`Vender ${p.name || 'produto novo'}`} />
            </div>
            {open === p.key && (
              <div className="border-t border-slate-100 p-3 space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <Field icon={Tag} label="Preço (R$)" value={p.price} onChange={(price) => set(p.key, { price })} inputMode="decimal" />
                  <Field icon={Tag} label="Preço “de”" value={p.priceFrom} onChange={(priceFrom) => set(p.key, { priceFrom })} inputMode="decimal" hint="Opcional. Só se já foi cobrado." />
                  <Field icon={Package} label="Estoque" type="number" value={p.stock} onChange={(stock) => set(p.key, { stock })} />
                  <label className="block"><Label>Código</Label><input value={p.sku} disabled={!p.isNew} onChange={(e) => set(p.key, { sku: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} placeholder="EX.: MESA-01" maxLength={24} className={cx(inputCls, 'font-mono text-[13px]')} /></label>
                </div>
                <label className="block"><Label hint="carrinho e pedido">Nome curto</Label><input value={p.name} maxLength={60} onChange={(e) => set(p.key, { name: e.target.value })} className={inputCls} /></label>
                <label className="block"><Label hint={`${p.title.length}/200`}>Título</Label><textarea rows={2} maxLength={200} value={p.title} onChange={(e) => set(p.key, { title: e.target.value })} className={cx(inputCls, 'h-auto py-2.5 leading-relaxed')} /></label>
                <div><Label hint="a primeira é a capa">Fotos</Label>
                  <div className="flex flex-wrap gap-3">
                    {p.images.map((src, i) => (
                      <div key={src + i} className="relative w-[112px] h-[112px]">
                        <img src={src} alt={`Foto ${i + 1}`} className="w-full h-full rounded-xl object-cover bg-slate-100 border border-slate-200" />
                        <button type="button" aria-label={`Remover foto ${i + 1}`} onClick={() => set(p.key, { images: p.images.filter((_, j) => j !== i) })} className="absolute right-1.5 top-1.5 w-7 h-7 rounded-full bg-white/95 text-slate-600 hover:text-rose-600 shadow flex items-center justify-center"><X className="w-4 h-4" /></button>
                        {i > 0 && <button type="button" aria-label={`Mover foto ${i + 1} para a esquerda`} onClick={() => { const a = [...p.images]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; set(p.key, { images: a }); }} className="absolute left-1.5 bottom-1.5 w-7 h-7 rounded-full bg-white/95 text-slate-600 shadow flex items-center justify-center"><ArrowLeft className="w-4 h-4" /></button>}
                      </div>
                    ))}
                    {p.images.length < 12 && <PhotoInput big label="Adicionar foto" onDone={(src) => onChange((cur) => cur.map((x) => (x.key === p.key ? { ...x, images: [...x.images, src] } : x)))} onError={onError} />}
                  </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <label className="block"><Label>Descrição</Label><textarea rows={7} maxLength={5000} value={p.description} onChange={(e) => set(p.key, { description: e.target.value })} className={cx(inputCls, 'h-auto py-2.5 leading-relaxed')} /></label>
                  <label className="block"><Label hint="uma por linha">Especificações</Label><textarea rows={7} value={p.specs} onChange={(e) => set(p.key, { specs: e.target.value })} placeholder={'Altura: 80 cm\nLargura: 60 cm'} className={cx(inputCls, 'h-auto py-2.5 leading-relaxed')} /></label>
                </div>
                <div className="flex items-center justify-between">
                  {p.slug ? <a href={`/produto/${p.slug}`} target="_blank" rel="noreferrer" className="text-[13px] text-slate-600 inline-flex items-center gap-1.5 hover:text-slate-900"><ExternalLink className="w-4 h-4" /> Ver na loja</a> : <span />}
                  <button type="button" onClick={() => { if (p.isNew || window.confirm(`Remover ${p.name}? Os pedidos antigos continuam como estão. Para só esconder da loja, desligue.`)) onChange((cur) => cur.filter((x) => x.key !== p.key)); }} className="text-[13px] text-rose-600 inline-flex items-center gap-1.5"><Trash2 className="w-4 h-4" /> Remover</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
