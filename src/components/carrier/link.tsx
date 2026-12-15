import Link from 'next/link';
import type { ComponentProps } from 'react';
import { carrierNav } from '@/lib/carrier-host';
import { carrierHref } from '@/lib/carrier-url';

/** Link do site da transportadora: /transportadora… dentro da loja, ou a raiz quando aberto pelo domínio próprio. */
export async function CarrierLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  return <Link href={carrierHref((await carrierNav()).base, href)} {...rest} />;
}
