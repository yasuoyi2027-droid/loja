// Endereços do site da transportadora. Ele fica em /transportadora dentro da loja e, quando o lojista liga um domínio
// próprio, responde na raiz desse domínio (a troca de endereço é feita em src/proxy.ts).
import type { Config } from './db';

/** Domínio limpo: aceita o endereço colado inteiro. */
export const cleanDomain = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#:].*$/, '').replace(/^www\./, '').replace(/\.$/, '');
export const validDomain = (d: string) => d.length <= 253 && /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(d);

/** Endereço do domínio próprio, só depois de conferido no painel. Vazio = usar /transportadora na loja. */
export const carrierUrl = (cfg: Config) => (cfg.carrier.domain && cfg.carrier.domainOn ? `https://${cfg.carrier.domain}` : '');

/** Troca /transportadora… pelo endereço equivalente em `base`. Com base null, o link fica como está. */
export function carrierHref(base: string | null, href: string) {
  if (base === null || !/^\/transportadora(?=$|[/#?])/.test(href)) return href;
  const rest = href.slice('/transportadora'.length);
  return base + (rest.startsWith('/') ? rest : '/' + rest);
}
