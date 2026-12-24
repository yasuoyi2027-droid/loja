'use client';
import { createContext, useContext } from 'react';
import type { Catalog } from '@/data/products';
import type { DeliveryOption } from '@/lib/delivery';

export type ShopInfo = {
  catalog: Catalog; // estoque limitado a 10 por modelo: o número real não sai do servidor
  campaign: string; // nome da campanha em andamento, ou vazio
  coupon: string; // cupom da campanha, já aplicado para todos, ou vazio
  storeName: string;
  carrierName: string;
  maxDays: number;
  delivery: DeliveryOption[]; // só as opções ligadas
  freeShipping: boolean;
  cardOn: boolean;
  carrierUrl: string; // domínio próprio da transportadora, ou vazio
};

const Ctx = createContext<ShopInfo | null>(null);

export function ShopProvider({ value, children }: { value: ShopInfo; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
/** Dentro da página de um produto que não é o espelho, galeria, ficha e compra usam os dados dele. */
export function ProductScope({ catalog, children }: { catalog: Partial<Catalog> | null; children: React.ReactNode }) {
  const shop = useShop();
  return catalog ? <Ctx.Provider value={{ ...shop, catalog: { ...shop.catalog, ...catalog } }}>{children}</Ctx.Provider> : children;
}
export function useShop() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useShop fora do ShopProvider');
  return v;
}
export const useCatalog = () => useShop().catalog;
