'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_CATALOG } from '@/data/products';
import { validCpf, validEmail } from './validators';

export const FALLBACK_IMG = '/images/produto/hero.webp';

// corrige itens salvos em versões antigas (caminho de imagem que não existe mais)
function fixItem(i: CartItem): CartItem {
  const v = DEFAULT_CATALOG.variants.find((x) => x.sku === i.variantSku || x.name === i.variantName);
  return { ...i, image: v?.image ?? FALLBACK_IMG, variantSku: v?.sku ?? i.variantSku };
}

export type CartItem = {
  slug: string;
  title: string;
  image: string;
  variantSku: string;
  variantName: string;
  pricePix: number;
  priceOthers: number;
  priceFrom: number;
  qty: number;
  selected?: boolean; // desmarcado no carrinho = não vai para o checkout
};

type CartState = {
  items: CartItem[];
  addItem: (i: CartItem) => void;
  removeItem: (sku: string) => void;
  setQty: (sku: string, qty: number) => void;
  setSelected: (skus: string[], selected: boolean) => void;
  removeMany: (skus: string[]) => void;
  clear: () => void;
};

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (i) =>
        set((s) => {
          const ex = s.items.find((x) => x.variantSku === i.variantSku);
          if (ex) {
            return { items: s.items.map((x) => (x.variantSku === i.variantSku ? { ...x, ...i, qty: Math.min(10, x.qty + i.qty), selected: true } : x)) };
          }
          return { items: [...s.items, i] };
        }),
      removeItem: (sku) => set((s) => ({ items: s.items.filter((x) => x.variantSku !== sku) })),
      setQty: (sku, qty) => set((s) => ({ items: s.items.map((x) => (x.variantSku === sku ? { ...x, qty: Math.min(10, Math.max(1, qty)) } : x)) })),
      setSelected: (skus, selected) => set((s) => ({ items: s.items.map((x) => (skus.includes(x.variantSku) ? { ...x, selected } : x)) })),
      removeMany: (skus) => set((s) => ({ items: s.items.filter((x) => !skus.includes(x.variantSku)) })),
      clear: () => set({ items: [] }),
    }),
    {
      name: 'achadinhoshow-cart',
      version: 2,
      migrate: (persisted: any) => {
        const items: CartItem[] = Array.isArray(persisted?.items) ? persisted.items : [];
        const merged: Record<string, CartItem> = {};
        for (const raw of items) {
          const it = fixItem(raw);
          if (merged[it.variantSku]) merged[it.variantSku].qty += it.qty;
          else merged[it.variantSku] = it;
        }
        return { items: Object.values(merged) };
      },
    }
  )
);

export type Address = {
  name: string; phone: string; email: string; cpf: string;
  cep: string; state: string; city: string; neighborhood: string;
  street: string; number: string; complement: string; extra: string;
  noNumber: boolean;
};

export const EMPTY_ADDRESS: Address = {
  name: '', phone: '', email: '', cpf: '', cep: '', state: '', city: '', neighborhood: '',
  street: '', number: '', complement: '', extra: '', noNumber: false,
};

export function addressComplete(a: Address) {
  return !!(
    a.name?.trim().length >= 3 &&
    (a.phone || '').replace(/\D/g, '').length >= 10 &&
    validEmail(a.email) &&
    validCpf(a.cpf) &&
    (a.cep || '').replace(/\D/g, '').length === 8 &&
    a.state && a.city && a.street && (a.number || a.noNumber)
  );
}

type AddressState = {
  addr: Address;
  setAddr: (a: Address) => void;
  clearAddr: () => void;
};

export const useAddress = create<AddressState>()(
  persist(
    (set) => ({
      addr: EMPTY_ADDRESS,
      setAddr: (a) => set({ addr: a }),
      clearAddr: () => set({ addr: EMPTY_ADDRESS }),
    }),
    {
      name: 'achadinhoshow-address',
      merge: (persisted: any, current) => ({ ...current, addr: { ...EMPTY_ADDRESS, ...(persisted?.addr ?? {}) } }),
    }
  )
);

type UiState = {
  variantSheetOpen: boolean;
  sku: string;
  setSku: (sku: string) => void;
  openVariantSheet: (sku?: unknown) => void;
  closeVariantSheet: () => void;
};

export const useUi = create<UiState>((set) => ({
  variantSheetOpen: false,
  sku: 'URBAN-D',
  setSku: (sku) => set({ sku }),
  // aceita ser usado direto em onClick (o evento é ignorado)
  openVariantSheet: (sku) => set(typeof sku === 'string' ? { variantSheetOpen: true, sku } : { variantSheetOpen: true }),
  closeVariantSheet: () => set({ variantSheetOpen: false }),
}));
