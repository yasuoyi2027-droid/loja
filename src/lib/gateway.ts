// Escolhe o gateway: o do painel para cobrar, e o que gerou a cobrança para consultar.
import type { Config, Order } from './db';
import * as ironpay from './ironpay';
import * as paradise from './paradise';
import { kvGet, kvSet } from './sqlite';

export type GatewayId = NonNullable<Order['payment']['gateway']>;
export const GATEWAY_LABEL: Record<GatewayId, string> = { ironpay: 'IronPay', paradise: 'Paradise' };

/** Gateways que podem gerar o Pix, na ordem: o escolhido no painel e, se a reserva estiver ligada, o outro que tiver chave. */
export function pixGateways(cfg: Config): GatewayId[] {
  const { provider, backup } = cfg.gateway;
  if (provider !== 'ironpay' && provider !== 'paradise') return [];
  const other = provider === 'ironpay' ? 'paradise' : 'ironpay';
  return [provider, ...(backup ? [other] as const : [])].filter((g) => canCheck(cfg, g));
}

/** A chave do gateway que gerou a cobrança ainda está salva? Trocar de gateway não impede de conferir os pedidos antigos. */
export const canCheck = (cfg: Config, g: GatewayId = 'ironpay') => !!(g === 'paradise' ? cfg.gateway.paradiseKey : cfg.gateway.secretKey);

export const createPix = (g: GatewayId, o: Order, postbackUrl: string) =>
  (g === 'paradise' ? paradise : ironpay).createTx(o, postbackUrl);
export const getTx = (g: GatewayId = 'ironpay', hash: string) => (g === 'paradise' ? paradise : ironpay).getTx(hash);

export type GatewayStatus = { at: string; ok: boolean; error?: string };
const KEY = (g: GatewayId) => `gateway-${g}`;
export const gatewayStatus = (g: GatewayId) => kvGet<GatewayStatus>(KEY(g));
export const noteGateway = (g: GatewayId, error?: string) => kvSet(KEY(g), { at: new Date().toISOString(), ok: !error, error } satisfies GatewayStatus).catch(() => {});

/** Quem falhou nos últimos minutos vai para o fim da fila: o cliente não espera por um gateway fora do ar. Depois volta sozinho. */
export async function healthyFirst(list: GatewayId[]) {
  if (list.length < 2) return list;
  const down = await Promise.all(list.map(async (g) => { const s = await gatewayStatus(g).catch(() => undefined); return !!s && !s.ok && Date.now() - +new Date(s.at) < 3 * 60_000; }));
  return [...list.filter((_, i) => !down[i]), ...list.filter((_, i) => down[i])];
}
