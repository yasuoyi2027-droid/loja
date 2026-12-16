'use client';
import { useCallback, useEffect, useState } from 'react';
import { Hash, MessageCircleReply, MessageSquareText, Pencil, Plus, ShoppingBag, Star, Store, Trash2, User, X } from 'lucide-react';
import { PhotoInput } from '@/components/admin/PhotoInput';
import { api, Avatar, Btn, Card, EmptyState, Field, Label, Loading, Notice, PageHeader, cx, inputCls, useToast } from '@/components/admin/ui';

type Review = { id: string; user: string; rating: number; variation?: string; date: string; text: string; photos: string[] };
type Data = { rating: number; total: number; sold: string; response: number; sourceName: string; items: Review[] };
type Draft = { id: string; user: string; rating: number; variation: string; date: string; text: string; photos: string };

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const emptyDraft = (): Draft => ({ id: '', user: '', rating: 5, variation: '', date: today(), text: '', photos: '' });
const brDate = (iso: string) => iso.split('-').reverse().join('/');
const photosOf = (d: Draft) => d.photos.split('\n').map((s) => s.trim()).filter(Boolean);
const input = inputCls;
const area = cx(inputCls, 'h-auto py-2.5 leading-relaxed');

export default function AvaliacoesAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState({ rating: '', total: '', sold: '', response: '', sourceName: '' });
  const [summaryDirty, setSummaryDirty] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState('');
  const toast = useToast();
  const [models, setModels] = useState<string[]>([]);
  useEffect(() => { api('/api/admin/catalog').then((j) => { if (j.ok) setModels(j.catalog.variants.map((v: { name: string }) => v.name)); }); }, []);

  const apply = useCallback((d: Data) => {
    setData(d);
    setSummary({ rating: String(d.rating).replace('.', ','), total: String(d.total), sold: d.sold ?? '', response: String(d.response ?? 0), sourceName: d.sourceName ?? '' });
    setSummaryDirty(false);
  }, []);

  const load = useCallback(async () => {
    setError('');
    const j = await api('/api/admin/reviews');
    if (!j.ok) return setError(j.error || 'Não foi possível carregar as avaliações.');
    apply(j.reviews);
  }, [apply]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <Loading error={error} retry={load} />;

  async function send(key: string, body: unknown, okMsg: string) {
    setBusy(key);
    const j = await api('/api/admin/reviews', body);
    setBusy('');
    if (!j.ok) { toast.show(j.error || 'Não foi possível salvar.', 'error'); return false; }
    apply(j.reviews);
    toast.show(okMsg);
    return true;
  }

  async function saveReview() {
    if (!draft) return;
    const photos = photosOf(draft);
    const ok = await send('review', { upsert: { ...draft, photos } }, draft.id ? 'Avaliação atualizada.' : 'Avaliação adicionada.');
    if (ok) setDraft(null);
  }

  function edit(r: Review) {
    setDraft({ id: r.id, user: r.user, rating: r.rating, variation: r.variation ?? '', date: r.date, text: r.text, photos: r.photos.join('\n') });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const patchSummary = (v: Partial<typeof summary>) => { setSummary((s) => ({ ...s, ...v })); setSummaryDirty(true); };

  return (
    <div>
      <PageHeader icon={Star} title="Avaliações" desc="As 4 mais recentes aparecem na página do produto. Todas ficam em “Avaliações do produto”.">
        {!draft && <Btn icon={Plus} onClick={() => setDraft(emptyDraft())}>Nova avaliação</Btn>}
      </PageHeader>

      <Notice tone="warn">
        Publique apenas avaliações reais de quem comprou o produto. Avaliação inventada ou número que você não consegue comprovar é publicidade enganosa (CDC, art. 37).
      </Notice>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start mt-4">
        <div className="space-y-4">
          {draft && (
            <Card title={draft.id ? 'Editar avaliação' : 'Nova avaliação'} icon={MessageSquareText}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field icon={User} label="Nome exibido" value={draft.user} onChange={(v) => setDraft({ ...draft, user: v })} placeholder="Ex.: Mariana S." hint="Use só o primeiro nome ou abrevie, para não expor o cliente." />
                <label className="block">
                  <Label>Nota</Label>
                  <span className="flex items-center gap-1 h-10">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" aria-label={`${n} estrela${n > 1 ? 's' : ''}`} onClick={() => setDraft({ ...draft, rating: n })} className={`text-[26px] leading-none ${n <= draft.rating ? 'text-[#f5c518]' : 'text-gray-300'}`}>★</button>
                    ))}
                    <span className="text-[13px] text-slate-500 ml-2">{draft.rating} de 5</span>
                  </span>
                </label>
                <label className="block">
                  <Label>Modelo comprado</Label>
                  <select value={draft.variation} onChange={(e) => setDraft({ ...draft, variation: e.target.value })} className={input}>
                    <option value="">Não informar</option>
                    {[...new Set([...models, ...(draft.variation ? [draft.variation] : [])])].map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </label>
                <label className="block">
                  <Label>Data da avaliação</Label>
                  <input type="date" max={today()} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className={input} />
                </label>
              </div>
              <label className="block mt-4">
                <Label>Texto</Label>
                <textarea rows={4} maxLength={1000} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} className={area} placeholder="O que o cliente escreveu." />
              </label>
              <div className="mt-4">
                <Label hint="opcional, até 6">Fotos do cliente</Label>
                <div className="flex flex-wrap gap-3">
                  {photosOf(draft).map((src, i) => (
                    <div key={src + i} className="relative">
                      <img src={src} alt={`Foto ${i + 1}`} className="w-[112px] h-[112px] rounded-xl object-cover bg-slate-100 border border-slate-200" />
                      <button type="button" aria-label={`Remover foto ${i + 1}`} onClick={() => setDraft({ ...draft, photos: photosOf(draft).filter((_, j) => j !== i).join('\n') })} className="absolute right-1.5 top-1.5 w-7 h-7 rounded-full bg-white/95 text-slate-600 hover:text-rose-600 shadow flex items-center justify-center"><X className="w-4 h-4" /></button>
                    </div>
                  ))}
                  {photosOf(draft).length < 6 && <PhotoInput big label="Adicionar foto da avaliação" onDone={(src) => setDraft((d) => d && { ...d, photos: [...photosOf(d), src].join('\n') })} onError={(m) => toast.show(m, 'error')} />}
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Btn onClick={saveReview} busy={busy === 'review'}>{draft.id ? 'Salvar alterações' : 'Adicionar avaliação'}</Btn>
                <Btn variant="ghost" onClick={() => setDraft(null)}>Cancelar</Btn>
              </div>
            </Card>
          )}

          <Card title={`Avaliações publicadas (${data.items.length})`} icon={Star} flush>
            {data.items.length === 0 && (
              <EmptyState icon={Star} title="Nenhuma avaliação publicada" desc="A loja esconde a seção de avaliações enquanto a lista estiver vazia." />
            )}
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {data.items.map((r) => (
                <div key={r.id} className="px-5 py-4 flex gap-3">
                  <Avatar name={r.user} />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-[14px]">
                      <span className="font-medium text-slate-900">{r.user}</span>
                      <span className="text-[#f5c518] tracking-tighter">{'★'.repeat(r.rating)}<span className="text-gray-300">{'★'.repeat(5 - r.rating)}</span></span>
                      <span className="text-[12px] text-slate-500">{brDate(r.date)}{r.variation ? ` · ${r.variation}` : ''}</span>
                    </div>
                    <p className="text-[13.5px] text-slate-600 mt-1 leading-snug whitespace-pre-line">{r.text}</p>
                    {r.photos.length > 0 && (
                      <div className="flex gap-1.5 mt-2">
                        {r.photos.map((src, i) => (
                           
                          <img key={i} src={src} alt="" className="w-12 h-12 rounded-lg object-cover bg-slate-100 border border-slate-200" />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <Btn small variant="outline" icon={Pencil} onClick={() => edit(r)}>Editar</Btn>
                    <Btn small variant="danger" icon={Trash2} busy={busy === 'rm-' + r.id} onClick={() => { if (window.confirm(`Remover a avaliação de ${r.user}?`)) send('rm-' + r.id, { remove: r.id }, 'Avaliação removida.'); }}>Remover</Btn>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Card title="Números exibidos" desc="Nota média, total de avaliações e vendidos que aparecem ao lado do produto." icon={Hash}>
          <div className="space-y-4">
            <Field icon={Star} label="Nota média" value={summary.rating} onChange={(v) => patchSummary({ rating: v })} placeholder="4,9" hint="De 1 a 5." />
            <Field icon={MessageSquareText} label="Total de avaliações" type="number" value={summary.total} onChange={(v) => patchSummary({ total: v })} hint="Coloque 0 para esconder nota e total na loja." />
            <Field icon={ShoppingBag} label="Vendidos" value={summary.sold} onChange={(v) => patchSummary({ sold: v })} placeholder="Ex.: 320 ou 10mil+" hint="Deixe em branco para não mostrar." />
            <Field icon={MessageCircleReply} label="Taxa de resposta (%)" type="number" value={summary.response} onChange={(v) => patchSummary({ response: v })} placeholder="94" hint="Aparece no cartão da loja, na página do produto. Coloque 0 para esconder." />
            <Field icon={Store} label="Site de onde vêm" value={summary.sourceName} onChange={(v) => patchSummary({ sourceName: v })} placeholder="Ex.: Shopee" hint="Aparece junto dos números. Deixe em branco só quando eles forem das vendas desta loja." />
            <Btn
              busy={busy === 'summary'}
              disabled={!summaryDirty}
              onClick={() => send('summary', { summary: { rating: summary.rating, total: Number(summary.total || 0), sold: summary.sold, response: Number(summary.response || 0), sourceName: summary.sourceName } }, 'Números atualizados.')}
            >
              Salvar números
            </Btn>
          </div>
        </Card>
      </div>
      {toast.node}
    </div>
  );
}
