'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_CATALOG } from '@/data/products';
import { MAX_QTY_PER_LINE } from './pricing';
import { validEmail } from './validators';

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
            return { items: s.items.map((x) => (x.variantSku === i.variantSku ? { ...x, ...i, qty: Math.min(MAX_QTY_PER_LINE, x.qty + i.qty), selected: true } : x)) };
          }
          return { items: [...s.items, i] };
        }),
      removeItem: (sku) => set((s) => ({ items: s.items.filter((x) => x.variantSku !== sku) })),
      setQty: (sku, qty) => set((s) => ({ items: s.items.map((x) => (x.variantSku === sku ? { ...x, qty: Math.min(MAX_QTY_PER_LINE, Math.max(1, qty)) } : x)) })),
      setSelected: (skus, selected) => set((s) => ({ items: s.items.map((x) => (skus.includes(x.variantSku) ? { ...x, selected } : x)) })),
      removeMany: (skus) => set((s) => ({ items: s.items.filter((x) => !skus.includes(x.variantSku)) })),
      clear: () => set({ items: [] }),
    }),
    {
      name: 'achadinhoshow-cart',
      version: 3,
      migrate: (persisted: any) => {
        const items: CartItem[] = Array.isArray(persisted?.items) ? persisted.items : [];
        const merged: Record<string, CartItem> = {};
        for (const raw of items) {
          const it = fixItem(raw);
          if (merged[it.variantSku]) merged[it.variantSku].qty += it.qty;
          else merged[it.variantSku] = it;
        }
        // carrinhos salvos antes do limite de 5 por item são ajustados ao abrir
        return { items: Object.values(merged).map((it) => ({ ...it, qty: Math.min(MAX_QTY_PER_LINE, Math.max(1, it.qty)) })) };
      },
    }
  )
);

export type Address = {
  name: string; phone: string; email: string;
  cep: string; state: string; city: string; neighborhood: string;
  street: string; number: string; complement: string; extra: string;
  noNumber: boolean;
};
export type SavedAddress = Address & { id: string };

export const EMPTY_ADDRESS: Address = {
  name: '', phone: '', email: '', cep: '', state: '', city: '', neighborhood: '',
  street: '', number: '', complement: '', extra: '', noNumber: false,
};
const NO_ADDRESS: SavedAddress = { ...EMPTY_ADDRESS, id: '' };

export function addressComplete(a: Address) {
  return !!(
    a.name?.trim().length >= 3 &&
    (a.phone || '').replace(/\D/g, '').length >= 10 &&
    validEmail(a.email) &&
    (a.cep || '').replace(/\D/g, '').length === 8 &&
    a.state && a.city && a.street && (a.number || a.noNumber)
  );
}

/** Endereços salvos neste aparelho e o CPF de quem compra, pedido no checkout. */
type AddressState = {
  list: SavedAddress[];
  selected: string;
  cpf: string;
  saveAddr: (a: Address, id?: string) => void; // sem id = endereço novo; o salvo já fica escolhido
  pick: (id: string) => void;
  removeAddr: (id: string) => void;
  setCpf: (cpf: string) => void;
};

export const useAddress = create<AddressState>()(
  persist(
    (set) => ({
      list: [],
      selected: '',
      cpf: '',
      saveAddr: (a, id) => set((s) => {
        const item = { ...a, id: id || Math.random().toString(36).slice(2, 10) };
        return { list: s.list.some((x) => x.id === item.id) ? s.list.map((x) => (x.id === item.id ? item : x)) : [...s.list, item], selected: item.id };
      }),
      pick: (id) => set({ selected: id }),
      removeAddr: (id) => set((s) => {
        const list = s.list.filter((x) => x.id !== id);
        return { list, selected: s.selected === id ? list[0]?.id ?? '' : s.selected };
      }),
      setCpf: (cpf) => set({ cpf }),
    }),
    {
      name: 'achadinhoshow-address',
      merge: (persisted: any, current) => {
        const p = persisted ?? {};
        // antes só cabia um endereço, com o CPF dentro dele
        if (p.addr && !p.list) {
          const { cpf = '', ...old } = p.addr;
          const kept = old.street || old.name ? [{ ...EMPTY_ADDRESS, ...old, id: 'a1' }] : [];
          return { ...current, list: kept, selected: kept[0]?.id ?? '', cpf };
        }
        const list: SavedAddress[] = Array.isArray(p.list) ? p.list : [];
        return { ...current, selected: p.selected ?? '', cpf: p.cpf ?? '', list: list.map((a) => ({ ...a, email: a.email || p.email || '' })) };
      },
    }
  )
);
/** Endereço escolhido para a entrega. */
export const currentAddress = (s: AddressState) => s.list.find((a) => a.id === s.selected) ?? s.list[0] ?? NO_ADDRESS;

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
