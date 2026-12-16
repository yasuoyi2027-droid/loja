'use client';
import { ShopLink as Link } from '@/components/ShopLink';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCart } from '@/lib/store';
import { useShop } from './ShopContext';
import { I } from './icons';

const menuOf = (storeName: string, carrierName: string) => [
  { href: '/', label: 'Início' },
  { href: '/loja', label: `Loja ${storeName}` },
  { href: '/carrinho', label: 'Meu carrinho' },
  { href: '/transportadora#rastrear', label: 'Rastrear pedido' },
  { href: '/suporte', label: 'Suporte' },
  { href: '/trocas', label: 'Trocas e devoluções' },
  { href: '/transportadora', label: carrierName },
];

/** `overlay`: botões redondos por cima da foto; ao rolar a página vira a barra branca com a busca. */
export function TopBar({ showBack = true, tone = 'white', overlay = false }: { showBack?: boolean; tone?: 'white' | 'brand'; overlay?: boolean }) {
  const onBrand = tone === 'brand';
  const [scrolled, setScrolled] = useState(false);
  const clear = overlay && !scrolled;
  const ic = clear ? 'text-white bg-black/30 rounded-full' : onBrand ? 'text-white' : 'text-brand';
  const { storeName, carrierName } = useShop();
  const r = useRouter();
  const count = useCart((s) => s.items.reduce((n, i) => n + i.qty, 0));
  const [mounted, setMounted] = useState(false);
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!overlay) return;
    const on = () => setScrolled(window.scrollY > 220);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [overlay]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  function back() {
    if (typeof window !== 'undefined' && window.history.length > 1) r.back();
    else r.push('/');
  }

  function search(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    r.push(term ? `/loja?q=${encodeURIComponent(term)}` : '/loja');
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast('Link copiado');
    } catch {
      /* usuário cancelou o compartilhamento */
    }
  }

  return (
    <>
      <div className={`z-30 flex items-center px-2 py-2 ${overlay ? 'fixed top-0 left-0 right-0 max-w-[480px] mx-auto' : 'sticky top-0'} ${clear ? 'gap-2.5' : `gap-1 ${onBrand ? 'bg-brand' : 'bg-white hairline'}`}`}>
        {showBack && (
          <button aria-label="Voltar" onClick={back} className={`${ic} w-9 h-9 flex items-center justify-center shrink-0`}>
            <I.Back className="w-6 h-6" />
          </button>
        )}
        <form onSubmit={search} className={`flex-1 min-w-0 flex items-center rounded-full px-3 h-9 ${clear ? 'invisible' : ''} ${onBrand ? 'bg-white ml-1' : 'bg-[#f5f5f5]'}`}>
          <I.Search className="w-4 h-4 mr-1.5 text-ink-faint shrink-0" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="search"
            enterKeyHint="search"
            aria-label={`Buscar na ${storeName}`}
            placeholder={`Buscar na ${storeName}`}
            className="flex-1 min-w-0 bg-transparent outline-none text-[13px] text-ink placeholder:text-ink-faint"
          />
        </form>
        {!overlay && <Link href="/suporte" aria-label="Suporte no WhatsApp" className={`${ic} w-9 h-9 flex items-center justify-center shrink-0`}>
          <I.Whatsapp className="w-[22px] h-[22px]" />
        </Link>}
        <button aria-label="Compartilhar" onClick={share} className={`${ic} w-9 h-9 flex items-center justify-center shrink-0`}>
          {overlay ? <I.Forward className="w-[22px] h-[22px]" /> : <I.Share className="w-5 h-5" />}
        </button>
        <Link href="/carrinho" aria-label="Carrinho" className={`relative ${ic} w-9 h-9 flex items-center justify-center shrink-0`}>
          <I.Cart className="w-6 h-6" />
          {mounted && count > 0 && (
            <span className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center border-2 ${onBrand ? 'bg-white text-brand border-brand' : 'bg-brand text-white border-white'}`}>
              {count > 99 ? '99+' : count}
            </span>
          )}
        </Link>
        <button aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)} className={`${ic} ${clear ? 'w-9' : 'w-8'} h-9 flex items-center justify-center shrink-0`}>
          <I.Kebab className="w-5 h-5" />
        </button>
      </div>

      {menu && (
        <div className="fixed inset-0 z-40" onClick={() => setMenu(false)}>
          <div className="max-w-[480px] mx-auto relative">
            <nav className="absolute right-2 top-12 w-56 bg-white rounded-lg shadow-xl border border-gray-100 py-1 text-[14px]" onClick={(e) => e.stopPropagation()}>
              {menuOf(storeName, carrierName).map((m) => (
                <Link key={m.href} href={m.href} onClick={() => setMenu(false)} className="block px-4 py-2.5 text-ink active:bg-[#f5f5f5]">
                  {m.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-24 z-50 bg-black/80 text-white text-[13px] px-4 py-2 rounded-full">
          {toast}
        </div>
      )}
    </>
  );
}
