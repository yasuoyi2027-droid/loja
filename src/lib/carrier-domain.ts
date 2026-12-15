import { DB } from './db';
import { kvSet } from './sqlite';

/** Confere se o domínio abre esta mesma loja (não basta responder) e grava o resultado. */
export async function checkCarrierDomain(domain: string) {
  const code = crypto.randomUUID();
  await kvSet('dominio-teste', code);
  let found = false;
  try {
    const r = await fetch(`https://${domain}/api/dominio`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    found = r.ok && (await r.json().catch(() => null))?.teste === code;
  } catch { /* sem DNS ou sem certificado ainda */ }
  const { carrier } = await DB.config.get();
  if (carrier.domain === domain && !!carrier.domainOn !== found) await DB.config.patch({ carrier: { domainOn: found } });
  return found;
}
