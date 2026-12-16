'use client';
import { useRef, useState } from 'react';
import { ImagePlus, LoaderCircle } from 'lucide-react';
import { cx } from './ui';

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

export function PhotoInput({ src, label, big, onDone, onError }: { src?: string; label: string; big?: boolean; onDone: (url: string) => void; onError: (m: string) => void }) {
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
