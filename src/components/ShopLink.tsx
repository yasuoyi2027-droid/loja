'use client';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { carrierHref } from '@/lib/carrier-url';
import { useShop } from './ShopContext';

/** Link da loja. Os que apontam para a transportadora usam o domínio próprio dela, quando ligado. */
export function ShopLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const { carrierUrl } = useShop();
  return <Link href={carrierHref(carrierUrl || null, href)} {...rest} />;
}
