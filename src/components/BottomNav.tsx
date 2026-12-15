'use client';
import { ShopLink as Link } from '@/components/ShopLink';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCart } from '@/lib/store';
import { I } from './icons';

const TABS = [
  { href: '/', label: 'Início', Icon: I.Home },
  { href: '/loja', label: 'Loja', Icon: I.Store },
  { href: '/transportadora', label: 'Rastreio', Icon: I.Box },
  { href: '/suporte', label: 'Suporte', Icon: I.Chat },
  { href: '/carrinho', label: 'Carrinho', Icon: I.Cart },
];

export function BottomNav() {
  const path = usePathname();
  const count = useCart((s) => s.items.reduce((n, i) => n + i.qty, 0));
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <nav aria-label="Navegação principal" className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t">
      <div className="max-w-[480px] mx-auto grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ href, label, Icon }) => {
          const active = path === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[10px] ${active ? 'text-brand font-semibold' : 'text-ink-soft'}`}
            >
              <span className="relative">
                <Icon className="w-[22px] h-[22px]" />
                {href === '/carrinho' && mounted && count > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-brand text-white text-[9px] font-bold flex items-center justify-center">
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </span>
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
