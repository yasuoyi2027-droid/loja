'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CreditCard, ExternalLink, ImagePlus, Images, Layers, ListChecks, LoaderCircle, MapPin, Package, Plus, QrCode, Tag, Ticket, Trash2, Truck, Type, X } from 'lucide-react';
import { REGIONS, type Catalog, type Region } from '@/data/products';
import { priceOrder } from '@/lib/pricing';
import { api, Btn, Card, Field, Label, Loading, Notice, PageHeader, SaveBar, Switch, cx, inputCls, money, moneyInput, parseMoney, useToast } from '@/components/admin/ui';

// Enquanto edita, os números ficam como texto (para aceitar vírgula); viram número ao salvar.
type VariantDraft = { key: string; sku: string; name: string; image: string; stock: string; active: boolean; isNew?: boolean };
type CouponDraft = { key: string; code: string; value: string; desc: string; type: 'produto' | 'frete' };
type Draft = {
  title: string; description: string; priceFrom: string; pricePix: string; priceOthers: string; images: string[];
  variants: VariantDraft[]; coupons: CouponDraft[]; specs: { key: string; k: string; v: string }[];
  base: string; extraPerUnit: string; regions: Record<Region, string>;
};
let n = 0;
const uid = () => `k${++n}`;

const toDraft = (c: Catalog): Draft => ({
  title: c.title, description: c.description, priceFrom: moneyInput(c.priceFrom), pricePix: moneyInput(c.pricePix), priceOthers: moneyInput(c.priceOthers), images: c.images,
  variants: c.variants.map((v) => ({ ...v, key: uid(), stock: String(v.stock) })),
  coupons: c.coupons.map((x) => ({ ...x, key: uid(), value: moneyInput(x.value) })),
  specs: c.specs.map((s) => ({ ...s, key: uid() })),
  base: moneyInput(c.freight.base), extraPerUnit: moneyInput(c.freight.extraPerUnit),
  regions: Object.fromEntries(REGIONS.map((r) => [r.id, moneyInput(c.freight.regions[r.id])])) as Record<Region, string>,
});
const toCatalog = (d: Draft, slug: string): Catalog => ({
  slug, title: d.title, description: d.description, priceFrom: parseMoney(d.priceFrom), pricePix: parseMoney(d.pricePix), priceOthers: parseMoney(d.priceOthers), images: d.images,
  variants: d.variants.map((v) => ({ sku: v.sku.trim().toUpperCase(), name: v.name.trim(), image: v.image, stock: v.stock.trim() === '' ? NaN : Number(v.stock), active: v.active })),
  coupons: d.coupons.map((c) => ({ code: c.code, value: parseMoney(c.value), desc: c.desc, type: c.type })),
  specs: d.specs.map(({ k, v }) => ({ k, v })),
  freight: { base: parseMoney(d.base), extraPerUnit: parseMoney(d.extraPerUnit), regions: Object.fromEntries(REGIONS.map((r) => [r.id, parseMoney(d.regions[r.id])])) as Record<Region, number> },
});

export default function ProdutosPage() {
  const [saved, setSaved] = useState<Catalog | null>(null);
  const [d, setD] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const apply = useCallback((c: Catalog) => { setSaved(c); setD(toDraft(c)); setDirty(false); }, []);
  const load = useCallback(async () => {
    setError('');
    const j = await api('/api/admin/catalog');
    if (!j.ok) return setError(j.error || 'Não foi possível carregar o produto.');
    apply(j.catalog);
  }, [apply]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  if (!d || !saved) return <Loading error={error} retry={load} />;
  const set = (v: Partial<Draft>) => { setD((x) => ({ ...x!, ...v })); setDirty(true); };
  const setVariant = (key: string, v: Partial<VariantDraft>) => set({ variants: d.variants.map((x) => (x.key === key ? { ...x, ...v } : x)) });
  const setCoupon = (key: string, v: Partial<CouponDraft>) => set({ coupons: d.coupons.map((x) => (x.key === key ? { ...x, ...v } : x)) });
  const setSpec = (key: string, v: { k?: string; v?: string }) => set({ specs: d.specs.map((x) => (x.key === key ? { ...x, ...v } : x)) });

  async function onSave() {
    const c = toCatalog(d!, saved!.slug);
    const bad = [c.priceFrom, c.pricePix, c.priceOthers, c.freight.base, c.freight.extraPerUnit, ...Object.values(c.freight.regions), ...c.coupons.map((x) => x.value)].some((x) => !Number.isFinite(x));
    if (bad) return toast.show('Há um valor em branco ou inválido nos preços, cupons ou frete.', 'error');
    setSaving(true);
    const j = await api('/api/admin/catalog', { catalog: c, stockSeen: Object.fromEntries(saved!.variants.map((v) => [v.sku, v.stock])) });
    setSaving(false);
    if (!j.ok) return toast.show(j.error || 'Não foi possível salvar.', 'error');
    apply(j.catalog);
    toast.show('Produto salvo. A loja já está com os valores novos.');
  }

  // simulação com os mesmos cálculos do checkout
  const live = toCatalog(d, saved.slug);
  const first = live.variants.find((v) => v.active);
  const sim = first ? REGIONS.map((r) => ({ r, pix: priceOrder(live, [{ sku: first.sku, qty: 1 }], 'pix', r.ufs[0]), pix2: priceOrder(live, [{ sku: first.sku, qty: 2 }], 'pix', r.ufs[0]), card: priceOrder(live, [{ sku: first.sku, qty: 1 }], 'card', r.ufs[0]) })) : [];
  const totalStock = live.variants.filter((v) => v.active).reduce((s, v) => s + (v.stock || 0), 0);
  const low = live.variants.filter((v) => v.active && v.stock <= 5);
  const show = (x?: { total: number } | null) => (x && Number.isFinite(x.total) ? money(x.total) : '—');

  return (
    <div>
      <PageHeader icon={Package} title="Produto" desc={`${totalStock} unidades à venda em ${live.variants.filter((v) => v.active).length} modelos. O estoque baixa sozinho a cada pedido.`}>
        <Btn variant="outline" icon={ExternalLink} href={`/produto/${saved.slug}`} target="_blank">Ver na loja</Btn>
      </PageHeader>
      {low.length > 0 && <div className="mb-4"><Notice tone="warn" title="Estoque acabando">{low.map((v) => `${v.name}: ${v.stock || 0}`).join(' · ')}</Notice></div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title="Preços" desc="O servidor recalcula todo pedido com estes valores." icon={Tag}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field icon={Tag} label="Preço “de”" value={d.priceFrom} onChange={(v) => set({ priceFrom: v })} inputMode="decimal" hint="Riscado na loja." />
            <Field icon={CreditCard} label="Cartão" value={d.priceOthers} onChange={(v) => set({ priceOthers: v })} inputMode="decimal" />
            <Field icon={QrCode} label="Pix" value={d.pricePix} onChange={(v) => set({ pricePix: v })} inputMode="decimal" hint="Já com os cupons." />
          </div>
          <p className="text-[12.5px] text-slate-500 mt-3 leading-snug">O preço “de” precisa ter sido cobrado de verdade antes. Preço inflado só para parecer desconto é publicidade enganosa.</p>
        </Card>

        <Card title="Cupons" desc="Entram sozinhos no pedido. Os de produto explicam o desconto do Pix." icon={Ticket} action={<Btn small variant="outline" icon={Plus} onClick={() => set({ coupons: [...d.coupons, { key: uid(), code: '', value: '', desc: '', type: 'produto' }] })}>Cupom</Btn>}>
          <div className="space-y-3">
            {d.coupons.length === 0 && <p className="text-[13.5px] text-slate-500">Nenhum cupom. A loja esconde a seção.</p>}
            {d.coupons.map((c) => (
              <div key={c.key} className="border border-slate-200 rounded-xl p-3 grid grid-cols-[1fr_92px_36px] gap-2">
                <input aria-label="Código do cupom" value={c.code} onChange={(e) => setCoupon(c.key, { code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} placeholder="CODIGO" className={cx(inputCls, 'font-mono text-[13px]')} />
                <input aria-label="Valor do cupom em reais" inputMode="decimal" value={c.value} onChange={(e) => setCoupon(c.key, { value: e.target.value })} placeholder="0,00" className={inputCls} />
                <button type="button" aria-label={`Remover cupom ${c.code}`} onClick={() => set({ coupons: d.coupons.filter((x) => x.key !== c.key) })} className="h-10 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                <input aria-label="Descrição do cupom" value={c.desc} onChange={(e) => setCoupon(c.key, { desc: e.target.value })} placeholder="Descrição" className={cx(inputCls, 'h-9')} />
                <select aria-label="Tipo do cupom" value={c.type} onChange={(e) => setCoupon(c.key, { type: e.target.value as 'produto' | 'frete' })} className={cx(inputCls, 'h-9 col-span-2')}><option value="produto">Produto</option><option value="frete">Frete</option></select>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Modelos e estoque" desc="Desligue um modelo para tirar da loja sem apagar. Estoque zero aparece como esgotado." icon={Layers}
          action={<Btn small variant="outline" icon={Plus} onClick={() => set({ variants: [...d.variants, { key: uid(), sku: '', name: '', image: d.images[0] ?? '', stock: '0', active: true, isNew: true }] })}>Modelo</Btn>}>
          <div className="space-y-2.5">
            {d.variants.map((v) => (
              <div key={v.key} className={cx('border border-slate-200 rounded-xl p-3 flex flex-wrap sm:flex-nowrap items-center gap-3', !v.active && 'bg-slate-50')}>
                <PhotoInput src={v.image} label={`Foto do modelo ${v.name || 'novo'}`} onDone={(image) => setVariant(v.key, { image })} onError={(m) => toast.show(m, 'error')} />
                <label className="flex-1 min-w-[150px]"><span className="block text-[12px] text-slate-500 mb-1">Nome</span><input value={v.name} onChange={(e) => setVariant(v.key, { name: e.target.value })} className={cx(inputCls, 'h-9')} maxLength={60} /></label>
                <label className="w-[120px]"><span className="block text-[12px] text-slate-500 mb-1">Código</span><input value={v.sku} disabled={!v.isNew} onChange={(e) => setVariant(v.key, { sku: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} className={cx(inputCls, 'h-9 font-mono text-[13px]')} maxLength={24} /></label>
                <label className="w-[96px]"><span className="block text-[12px] text-slate-500 mb-1">Estoque</span><input type="number" min={0} value={v.stock} onChange={(e) => setVariant(v.key, { stock: e.target.value })} className={cx(inputCls, 'h-9', Number(v.stock) <= 5 && 'border-amber-400')} /></label>
                <div className="flex items-center gap-2 sm:pt-5"><Switch checked={v.active} onChange={(active) => setVariant(v.key, { active })} label={`Vender ${v.name}`} />
                  <button type="button" aria-label={`Remover modelo ${v.name}`} onClick={() => { if (v.isNew || window.confirm(`Remover o modelo ${v.name}? Os pedidos antigos continuam como estão. Para só esconder da loja, desligue.`)) set({ variants: d.variants.filter((x) => x.key !== v.key) }); }} className="w-9 h-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button></div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start mt-4">
        <Card title="Frete" desc="Valor de 1 unidade, com acréscimos opcionais." icon={Truck}>
          <div className="grid grid-cols-2 gap-4">
            <Field icon={Truck} label="Frete base (R$)" value={d.base} onChange={(v) => set({ base: v })} inputMode="decimal" hint="Antes do cupom de frete." />
            <Field icon={Plus} label="Por unidade a mais (R$)" value={d.extraPerUnit} onChange={(v) => set({ extraPerUnit: v })} inputMode="decimal" hint="A partir da 2ª." />
          </div>
          <div className="mt-4"><Label hint="soma ao frete base">Acréscimo por região</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {REGIONS.map((r) => (
                <label key={r.id}><span className="block text-[12px] text-slate-500 mb-1">{r.label}</span><input inputMode="decimal" value={d.regions[r.id]} onChange={(e) => set({ regions: { ...d.regions, [r.id]: e.target.value } })} className={cx(inputCls, 'h-9')} /></label>
              ))}
            </div>
          </div>
        </Card>

        <Card title="Quanto o cliente paga" desc="Simulação com os valores desta tela, frete incluído." icon={MapPin} flush>
          <div className="overflow-x-auto border-t border-slate-100"><table className="w-full text-[13.5px] tabular-nums">
            <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate-500 bg-slate-50"><th className="px-5 py-2.5 font-semibold">Região</th><th className="px-2 py-2.5 font-semibold text-right">Pix</th><th className="px-2 py-2.5 font-semibold text-right">Pix, 2 un.</th><th className="px-5 py-2.5 font-semibold text-right">Cartão</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{sim.map((x) => <tr key={x.r.id}><td className="px-5 py-2.5 text-slate-900">{x.r.label}</td><td className="px-2 text-right">{show(x.pix)}</td><td className="px-2 text-right">{show(x.pix2)}</td><td className="px-5 text-right">{show(x.card)}</td></tr>)}</tbody>
          </table></div>
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Fotos do produto" desc="A primeira é a capa. JPG, PNG ou WebP de até 12 MB." icon={Images}>
          <div className="flex flex-wrap gap-3">
            {d.images.map((src, i) => {
              const move = (to: number) => { const a = [...d.images]; [a[i], a[to]] = [a[to], a[i]]; set({ images: a }); };
              return (
                <div key={src + i} className="w-[112px]">
                  <div className="relative">
                    { }
                    <img src={src} alt={`Foto ${i + 1}`} className="w-[112px] h-[112px] rounded-xl object-cover bg-slate-100 border border-slate-200" />
                    {i === 0 && <span className="absolute left-1.5 bottom-1.5 text-[11px] font-semibold bg-slate-900 text-white rounded px-1.5 py-0.5">Capa</span>}
                    <button type="button" aria-label={`Remover foto ${i + 1}`} onClick={() => set({ images: d.images.filter((_, j) => j !== i) })} className="absolute right-1.5 top-1.5 w-7 h-7 rounded-full bg-white/95 text-slate-600 hover:text-rose-600 shadow flex items-center justify-center"><X className="w-4 h-4" /></button>
                  </div>
                  <div className="flex justify-between mt-1">
                    <button type="button" aria-label="Mover para a esquerda" disabled={i === 0} onClick={() => move(i - 1)} className="w-9 h-8 rounded-lg hover:bg-slate-100 disabled:opacity-25 flex items-center justify-center"><ArrowLeft className="w-4 h-4" /></button>
                    <button type="button" aria-label="Mover para a direita" disabled={i === d.images.length - 1} onClick={() => move(i + 1)} className="w-9 h-8 rounded-lg hover:bg-slate-100 disabled:opacity-25 flex items-center justify-center"><ArrowRight className="w-4 h-4" /></button>
                  </div>
                </div>
              );
            })}
            {d.images.length < 12 && <PhotoInput big label="Adicionar foto" onDone={(src) => setD((x) => { setDirty(true); return { ...x!, images: [...x!.images, src] }; })} onError={(m) => toast.show(m, 'error')} />}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start mt-4">
        <Card title="Título e descrição" icon={Type}>
          <div className="space-y-4">
            <label className="block"><Label hint={`${d.title.length}/200`}>Título</Label><textarea rows={3} maxLength={200} value={d.title} onChange={(e) => set({ title: e.target.value })} className={cx(inputCls, 'h-auto py-2.5 leading-relaxed')} /></label>
            <label className="block"><Label>Descrição</Label><textarea rows={14} maxLength={5000} value={d.description} onChange={(e) => set({ description: e.target.value })} className={cx(inputCls, 'h-auto py-2.5 leading-relaxed')} /></label>
          </div>
        </Card>
        <Card title="Especificações" icon={ListChecks} action={<Btn small variant="outline" icon={Plus} onClick={() => set({ specs: [...d.specs, { key: uid(), k: '', v: '' }] })}>Linha</Btn>}>
          <div className="space-y-2">
            {d.specs.map((s) => (
              <div key={s.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_36px] gap-2">
                <input aria-label="Característica" value={s.k} onChange={(e) => setSpec(s.key, { k: e.target.value })} className={cx(inputCls, 'h-9')} />
                <input aria-label={`Valor de ${s.k}`} value={s.v} onChange={(e) => setSpec(s.key, { v: e.target.value })} className={cx(inputCls, 'h-9')} />
                <button type="button" aria-label={`Remover ${s.k}`} onClick={() => set({ specs: d.specs.filter((x) => x.key !== s.key) })} className="h-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <SaveBar dirty={dirty} saving={saving} onSave={onSave} onDiscard={() => apply(saved)} />
      {toast.node}
    </div>
  );
}

/** A Vercel recusa envios acima de 4,5 MB: foto grande é reduzida aqui no navegador antes de subir. */
async function fitUpload(file: File): Promise<Blob> {
  if (file.size <= 3_500_000) return file;
  const img = await createImageBitmap(file);
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
  return out ? new File([out], 'foto.jpg', { type: 'image/jpeg' }) : file;
}

function PhotoInput({ src, label, big, onDone, onError }: { src?: string; label: string; big?: boolean; onDone: (url: string) => void; onError: (m: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function send(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', await fitUpload(file));
      const res = await fetch('/api/admin/upload', { method: 'POST', body });
      if (res.status === 401) { window.location.href = '/admin/login'; return; }
      const j = await res.json();
      if (j.ok) onDone(j.url); else onError(j.error || 'Não foi possível enviar a foto.');
    } catch { onError('Não foi possível enviar a foto.'); }
    setBusy(false);
    if (ref.current) ref.current.value = '';
  }
  return (
    <>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={label} onChange={(e) => send(e.target.files?.[0])} />
      <button type="button" onClick={() => ref.current?.click()} disabled={busy} title={label} aria-label={label}
        className={cx('relative shrink-0 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-500 hover:border-brand hover:text-brand group', big ? 'w-[112px] h-[112px] border-dashed border-slate-300' : 'w-12 h-14')}>
        {src && !big && (
           
          <img src={src} alt="" className="absolute inset-0 w-full h-full object-cover group-hover:opacity-40" />
        )}
        {busy ? <LoaderCircle className="relative w-5 h-5 animate-spin" /> : big ? <span className="text-center text-[12.5px] font-medium"><ImagePlus className="w-6 h-6 mx-auto mb-1" />Adicionar</span> : <ImagePlus className={cx('relative w-5 h-5', src && 'opacity-0 group-hover:opacity-100')} />}
      </button>
    </>
  );
}
