// Formato comum das cobranças, igual para todos os gateways. Valores em centavos.
export type TxState = 'paid' | 'pending' | 'failed' | 'refunded';
export type Tx = { hash: string; state: TxState; amount: number; pixCode: string; expires?: string };

/**
 * rejected: o gateway respondeu e recusou (nada foi cobrado).
 * auth: chave recusada.
 * unknown: sem resposta confiável; no cartão, a cobrança pode ter acontecido.
 */
export class GatewayError extends Error {
  constructor(public kind: 'rejected' | 'auth' | 'unknown', message: string) { super(message); }
}

export const cents = (n: number) => Math.round(n * 100);

export function stateOf(v: unknown): TxState {
  const s = String(v ?? '').toLowerCase();
  if (['paid', 'approved'].includes(s)) return 'paid';
  if (['refunded', 'chargeback', 'chargedback', 'charged_back'].includes(s)) return 'refunded';
  if (['canceled', 'cancelled', 'refused', 'declined', 'failed', 'expired', 'rejected'].includes(s)) return 'failed';
  return 'pending';
}
