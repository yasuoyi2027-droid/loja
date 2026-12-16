// Catálogo inicial. Depois da primeira edição em /admin/produtos vale o que está salvo no banco.
// Este arquivo não depende de servidor: os tipos e ajudantes são usados também no navegador.
import { DEFAULT_EXTRAS } from './extras';

export type Variant = { sku: string; name: string; image: string; stock: number; active: boolean };
export type Coupon = { code: string; value: number; desc: string; type: 'produto' | 'frete' };
export type Region = 'N' | 'NE' | 'CO' | 'SE' | 'S';
export type Freight = {
  base: number; // frete cheio para 1 unidade
  extraPerUnit: number; // soma por unidade a partir da segunda
  regions: Record<Region, number>; // acréscimo por região do cliente
  free: boolean; // cupom de frete cobre o valor inteiro: o cliente paga R$ 0,00
};
/** Produto com página própria, fora o espelho. Um modelo só, com o mesmo preço no Pix e no cartão. */
export type Product = {
  slug: string;
  sku: string;
  name: string; // nome curto: carrinho, pedido e e-mails
  title: string;
  description: string;
  price: number;
  priceFrom: number; // preço "de"; igual ao preço = sem desconto na loja
  images: string[]; // a primeira é a capa
  specs: { k: string; v: string }[];
  stock: number;
  active: boolean;
};
export type Catalog = {
  slug: string;
  title: string;
  description: string;
  priceFrom: number; // preço "de"
  pricePix: number; // com cupom, no Pix
  priceOthers: number; // cartão
  images: string[];
  specs: { k: string; v: string }[];
  variants: Variant[];
  coupons: Coupon[];
  freight: Freight;
  extras: Product[]; // os outros produtos da loja
};

export const REGIONS: { id: Region; label: string; ufs: string[] }[] = [
  { id: 'SE', label: 'Sudeste', ufs: ['SP', 'RJ', 'MG', 'ES'] },
  { id: 'S', label: 'Sul', ufs: ['PR', 'SC', 'RS'] },
  { id: 'CO', label: 'Centro-Oeste', ufs: ['DF', 'GO', 'MT', 'MS'] },
  { id: 'NE', label: 'Nordeste', ufs: ['BA', 'SE', 'AL', 'PE', 'PB', 'RN', 'CE', 'PI', 'MA'] },
  { id: 'N', label: 'Norte', ufs: ['AM', 'PA', 'AC', 'RO', 'RR', 'AP', 'TO'] },
];
export const UFS = REGIONS.flatMap((r) => r.ufs);
export const regionOf = (uf?: string): Region | null => REGIONS.find((r) => r.ufs.includes((uf || '').toUpperCase()))?.id ?? null;

/** Fotos que saíram da loja (cortavam o espelho ou mostravam modelo que não é vendido). */
export const RETIRED_IMAGES = ['/images/produto/g3.webp', '/images/produto/g4.webp', '/images/produto/g5.webp'];

export const DEFAULT_CATALOG: Catalog = {
  slug: 'espelho-corpo-inteiro-170x70',
  title: 'Espelho AchadinhoShow Base Reta Corpo Inteiro 170x70 Com Suporte de Chão Moldura Alumínio Quarto Sala Decoração',
  priceFrom: 709.09,
  pricePix: 451.16,
  priceOthers: 499.9,
  images: ['/images/produto/hero.webp', '/images/produto/g2.webp'], // a foto de cada modelo entra na galeria sozinha
  description: `Espelho Corpo Inteiro 170x70 — Design Exclusivo com Sofisticação para Seu Ambiente

Transforme seu espaço com o Espelho Corpo Inteiro de 170cm, uma peça única que combina design contemporâneo, acabamento premium em alumínio e reflexo cristalino sem distorção. Ideal para quartos, salas, closets e corredores.

• Dimensões: 170 x 70 cm
• Moldura em alumínio anti-oxidação
• Base reta com suporte de chão incluso
• Pode ser usado em pé ou fixado na parede
• Vidro reflexivo de alta qualidade
• Embalagem reforçada com proteção extra

Garantia de 90 dias contra defeitos de fabricação.`,
  variants: [
    { sku: 'ARCOS-D', name: 'ARCOS DOURADO', stock: 412, active: true, image: '/images/produto/v-arcos-dourado.webp' },
    { sku: 'URBAN-D', name: 'URBAN DOURADO', stock: 380, active: true, image: '/images/produto/v-urban-dourado.webp' },
    { sku: 'ARCOS-P', name: 'ARCOS PRETO', stock: 290, active: true, image: '/images/produto/v-arcos-preto.webp' },
    { sku: 'URBAN-P', name: 'URBAN PRETO', stock: 245, active: true, image: '/images/produto/v-urban-preto.webp' },
    { sku: 'OVAL-D', name: 'OVAL DOURADO', stock: 519, active: true, image: '/images/produto/v-oval-dourado.webp' },
  ],
  specs: [
    { k: 'Marca', v: 'AchadinhoShow' },
    { k: 'Dimensões', v: '170 x 70 cm' },
    { k: 'Material da moldura', v: 'Alumínio anti-oxidação' },
    { k: 'Tipo de base', v: 'Base reta com suporte de chão' },
    { k: 'Instalação', v: 'De pé ou fixado na parede' },
    { k: 'Formato', v: 'Arco / Retangular / Oval (conforme modelo)' },
    { k: 'Cor', v: 'Dourado / Preto (conforme modelo)' },
    { k: 'Peso aproximado', v: '9,5 kg' },
    { k: 'Conteúdo da embalagem', v: '1 espelho + kit de fixação + suporte' },
    { k: 'Garantia', v: '90 dias contra defeitos de fabricação' },
    { k: 'Origem', v: 'Nacional' },
  ],
  coupons: [
    { code: 'DESCONTO25', value: 25, desc: 'Cupom da loja · válido no Pix', type: 'produto' },
    { code: 'EXTRA20', value: 20, desc: 'Cupom extra · válido no Pix', type: 'produto' },
    { code: 'FRETE40', value: 40, desc: 'Cupom de frete · todo o Brasil', type: 'frete' },
  ],
  freight: { base: 125.06, extraPerUnit: 0, regions: { SE: 0, S: 0, CO: 0, NE: 0, N: 0 }, free: true },
  extras: DEFAULT_EXTRAS,
};

/** Modelos à venda (variações ativas), para vitrines e busca. */
export const activeVariants = (c: Catalog) => c.variants.filter((v) => v.active);
export const modelsOf = (c: Catalog) =>
  activeVariants(c).map((v) => ({
    sku: v.sku,
    name: v.name,
    title: `Espelho ${v.name} Corpo Inteiro 170x70 com Suporte de Chão`,
    image: v.image,
    price: c.pricePix,
    priceFrom: c.priceFrom,
    soldOut: v.stock <= 0,
    href: `/produto/${c.slug}?v=${v.sku}`,
  }));
export const activeExtras = (c: Catalog) => c.extras.filter((p) => p.active);

/** Um produto da loja visto como catálogo: a página, a galeria e a compra funcionam igual às do espelho. */
export const productView = (c: Catalog, p: Product): Catalog => ({
  ...c, slug: p.slug, title: p.title, description: p.description, specs: p.specs, images: p.images,
  priceFrom: p.priceFrom, pricePix: p.price, priceOthers: p.price,
  variants: [{ sku: p.sku, name: p.name, image: p.images[0], stock: p.stock, active: p.active }],
  coupons: c.coupons.filter((x) => x.type === 'frete'), // os de produto explicam o desconto do espelho
});

/** Tudo o que se vende, pelo código: modelos do espelho e os outros produtos. Fora de venda não entra. */
export function findItem(c: Catalog, sku: string) {
  const v = c.variants.find((x) => x.sku === sku && x.active);
  if (v) return { sku, name: v.name, title: c.title, image: v.image, stock: v.stock, pricePix: c.pricePix, priceOthers: c.priceOthers, priceFrom: c.priceFrom, note: priceNote(c) };
  const p = activeExtras(c).find((x) => x.sku === sku);
  return p ? { sku, name: p.name, title: p.title, image: p.images[0], stock: p.stock, pricePix: p.price, priceOthers: p.price, priceFrom: p.priceFrom, note: 'à vista' } : null;
}

/** Cartões da vitrine. `mirror` marca o espelho, dono das avaliações. */
export const cardsOf = (c: Catalog) => [
  ...modelsOf(c).map((m) => ({ ...m, note: priceNote(c), mirror: true })),
  ...extraCards(c),
];
export const extraCards = (c: Catalog) =>
  activeExtras(c).map((p) => ({ sku: p.sku, name: p.name, title: p.title, image: p.images[0], price: p.price, priceFrom: p.priceFrom, soldOut: p.stock <= 0, href: `/produto/${p.slug}`, note: 'à vista', mirror: false }));
/** O Pix sai mais barato que o cartão? */
export const pixCheaper = (c: Catalog) => c.pricePix < c.priceOthers;
/** Legenda do preço, conforme o que está cadastrado: só fala em cupom se existir cupom. */
export const priceNote = (c: Catalog) => (!pixCheaper(c) ? 'à vista' : c.coupons.some((x) => x.type === 'produto') ? 'no Pix com cupom' : 'no Pix');

export const sumCoupons = (c: Catalog, type: Coupon['type']) => Math.round(c.coupons.filter((x) => x.type === type).reduce((n, x) => n + x.value, 0) * 100) / 100;
