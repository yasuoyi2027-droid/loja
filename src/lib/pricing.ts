// Regra de preço única — usada pelo checkout (navegador) e pelo servidor.
// O servidor SEMPRE recalcula com esta função; o total enviado pelo navegador é ignorado.
import { findItem, regionOf, sumCoupons, type Catalog } from '@/data/products';

export type PayMethod = 'pix' | 'card';
export const MAX_QTY_PER_LINE = 10;

const r2 = (n: number) => Math.round(n * 100) / 100;

export type PricedLine = { sku: string; title: string; name: string; image: string; qty: number; unit: number };

export type PricedOrder = {
  lines: PricedLine[];
  units: number;
  gross: number;            // preço "de" x quantidade
  productDiscount: number;  // de -> preço em outros métodos
  coupons: number;          // cupons (só no Pix)
  pixDiscount: number;      // desconto extra do Pix
  itemsTotal: number;       // o que o cliente paga pelos itens
  freightFull: number;
  freightCoupon: number;
  freight: number;          // frete cobrado
  total: number;            // itens + frete
  saved: number;            // economia total
};

/** Frete cheio, cupom e valor cobrado para a quantidade e o estado do cliente. */
export function freightFor(c: Catalog, units: number, uf?: string) {
  const region = regionOf(uf);
  const full = r2(c.freight.base + c.freight.extraPerUnit * Math.max(0, units - 1) + (region ? c.freight.regions[region] : 0));
  const coupon = c.freight.free ? full : Math.min(full, sumCoupons(c, 'frete'));
  return { full, coupon, final: r2(full - coupon) };
}

/**
 * Sem método escolhido, calcula como "outros métodos" (o maior valor).
 * `extra` é o acréscimo da opção de entrega escolhida.
 * Retorna null se algum item for inválido ou não estiver mais à venda.
 */
export function priceOrder(c: Catalog, input: { sku: string; qty: number }[], method: PayMethod | '', uf?: string, extra = 0): PricedOrder | null {
  if (!Array.isArray(input) || input.length === 0) return null;
  const lines: PricedLine[] = [];
  let gross = 0, othersTotal = 0, pixTotal = 0;
  for (const l of input) {
    const v = findItem(c, l?.sku);
    const qty = Number(l?.qty);
    if (!v || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_LINE) return null;
    if (lines.some((x) => x.sku === v.sku)) return null;
    lines.push({ sku: v.sku, title: v.title, name: v.name, image: v.image, qty, unit: method === 'pix' ? v.pricePix : v.priceOthers });
    gross = r2(gross + v.priceFrom * qty);
    othersTotal = r2(othersTotal + v.priceOthers * qty);
    pixTotal = r2(pixTotal + v.pricePix * qty);
  }
  const units = lines.reduce((n, l) => n + l.qty, 0);

  const itemsTotal = method === 'pix' ? pixTotal : othersTotal;
  const pixGap = method === 'pix' ? r2(othersTotal - pixTotal) : 0;
  const coupons = Math.min(sumCoupons(c, 'produto'), pixGap);
  const std = freightFor(c, units, uf);
  const f = { full: r2(std.full + extra), coupon: std.coupon, final: r2(std.final + extra) };
  const total = r2(itemsTotal + f.final);
  return {
    lines, units, gross, productDiscount: r2(gross - othersTotal), coupons, pixDiscount: r2(pixGap - coupons), itemsTotal,
    freightFull: f.full, freightCoupon: f.coupon, freight: f.final, total,
    saved: r2(gross + f.full - total),
  };
}

export const brl = (n: number) => 'R$' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
