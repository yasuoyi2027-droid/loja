// Escolhe o gateway: o do painel para cobrar, e o que gerou a cobrança para consultar.
import type { Config, Order } from './db';
import * as ironpay from './ironpay';
import * as paradise from './paradise';

export type GatewayId = NonNullable<Order['payment']['gateway']>;
export const GATEWAY_LABEL: Record<GatewayId, string> = { ironpay: 'IronPay', paradise: 'Paradise' };

/** Gateway que cobra os pedidos novos, ou nada se falta a chave dele. */
export function activeGateway(cfg: Config): GatewayId | undefined {
  if (cfg.gateway.provider === 'paradise') return cfg.gateway.paradiseKey ? 'paradise' : undefined;
  return ironpay.ironpayReady(cfg) ? 'ironpay' : undefined;
}

/** A chave do gateway que gerou a cobrança ainda está salva? Trocar de gateway não impede de conferir os pedidos antigos. */
export const canCheck = (cfg: Config, g: GatewayId = 'ironpay') => !!(g === 'paradise' ? cfg.gateway.paradiseKey : cfg.gateway.secretKey);

export const createPix = (g: GatewayId, o: Order, postbackUrl: string) =>
  (g === 'paradise' ? paradise : ironpay).createTx(o, postbackUrl);
export const getTx = (g: GatewayId = 'ironpay', hash: string) => (g === 'paradise' ? paradise : ironpay).getTx(hash);
