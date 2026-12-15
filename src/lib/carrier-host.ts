import { headers } from 'next/headers';
import { cleanDomain } from './carrier-url';
import { getConfig } from './page-data';
import { siteUrl } from './site';

export const requestHost = (h: Headers) => cleanDomain((h.get('x-forwarded-host') || h.get('host') || '').split(',')[0]);

/** Links do site da transportadora conforme o domínio em que ele foi aberto. */
export async function carrierNav() {
  const cfg = await getConfig();
  const own = !!cfg.carrier.domain && requestHost(await headers()) === cfg.carrier.domain;
  return { base: own ? '' : null, storeUrl: own ? siteUrl(cfg) : '/' };
}
