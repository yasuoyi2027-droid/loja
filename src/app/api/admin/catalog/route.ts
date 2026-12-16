import { NextResponse } from 'next/server';
import { auditHere, isAdmin } from '@/lib/auth';
import { DB } from '@/lib/db';
import { REGIONS, sumCoupons, type Catalog, type Product, type Region } from '@/data/products';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

class Invalid extends Error {}
const line = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const money = (v: unknown, label: string, min = 0) => {
  const n = Math.round(Number(v) * 100) / 100;
  if (v === '' || v === null || !Number.isFinite(n) || n < min || n > 100_000) throw new Invalid(`${label}: valor inválido.`);
  return n;
};
const image = (v: unknown) => {
  const s = line(v, 500);
  if (!/^(\/(images|midia)\/[\w./-]+|https:\/\/[^\s"'<>]+)$/.test(s) || s.includes('..')) throw new Invalid('Foto inválida. Envie a imagem pelo botão.');
  return s;
};

const specsOf = (list: unknown) => (Array.isArray(list) ? list : []).slice(0, 40).map((s: any) => ({ k: line(s.k, 60), v: line(s.v, 160) })).filter((s) => s.k && s.v);
const longText = (v: unknown) => String(v ?? '').replace(/\r\n/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 5000);
const slugOf = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

/** Os outros produtos. `seen` já traz os códigos dos modelos do espelho: nenhum código se repete na loja. */
function cleanExtras(list: unknown, cur: Catalog, seen: Set<string>): Product[] {
  const slugs = new Set([cur.slug]);
  return (Array.isArray(list) ? list : []).slice(0, 100).map((p: any) => {
    const name = line(p.name, 60), title = line(p.title, 200), sku = line(p.sku, 24).toUpperCase();
    if (!name) throw new Invalid('Informe o nome curto de cada produto.');
    if (title.length < 5) throw new Invalid(`Informe o título de “${name}”.`);
    if (!/^[A-Z0-9][A-Z0-9-]{1,23}$/.test(sku)) throw new Invalid(`Código do produto “${name}” inválido: use letras, números e hífen.`);
    if (seen.has(sku)) throw new Invalid(`O código ${sku} está repetido.`);
    seen.add(sku);
    const price = money(p.price, `Preço de “${name}”`, 0.01);
    const priceFrom = money(p.priceFrom, `Preço “de” de “${name}”`, 0.01);
    if (priceFrom < price) throw new Invalid(`O preço “de” de “${name}” precisa ser igual ou maior que o preço.`);
    const stock = Number(p.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) throw new Invalid(`Estoque de “${name}” inválido.`);
    const images = (Array.isArray(p.images) ? p.images : []).slice(0, 12).map(image);
    if (!images.length) throw new Invalid(`Deixe pelo menos uma foto em “${name}”.`);
    // o endereço da página não muda depois de criado, para não quebrar links já divulgados
    const base = cur.extras.find((x) => x.sku === sku)?.slug || slugOf(name) || sku.toLowerCase();
    let slug = base;
    for (let i = 2; slugs.has(slug); i++) slug = `${base}-${i}`;
    slugs.add(slug);
    return { slug, sku, name, title, description: longText(p.description), price, priceFrom, images, specs: specsOf(p.specs), stock, active: p.active !== false };
  });
}

function clean(b: any, cur: Catalog): Catalog {
  const title = line(b.title, 200);
  if (title.length < 5) throw new Invalid('Informe o título do produto.');
  const priceFrom = money(b.priceFrom, 'Preço “de”', 0.01);
  const priceOthers = money(b.priceOthers, 'Preço no cartão', 0.01);
  const pricePix = money(b.pricePix, 'Preço no Pix', 0.01);
  if (pricePix > priceOthers) throw new Invalid('O preço no Pix não pode ser maior que o do cartão.');
  if (priceOthers > priceFrom) throw new Invalid('O preço “de” precisa ser igual ou maior que o preço no cartão.');
  const images = (Array.isArray(b.images) ? b.images : []).slice(0, 12).map(image);
  if (!images.length) throw new Invalid('Deixe pelo menos uma foto do produto.');

  const seen = new Set<string>();
  const variants = (Array.isArray(b.variants) ? b.variants : []).slice(0, 40).map((v: any) => {
    const sku = line(v.sku, 24).toUpperCase();
    const name = line(v.name, 60);
    if (!/^[A-Z0-9][A-Z0-9-]{1,23}$/.test(sku)) throw new Invalid(`Código do modelo “${name || sku || '?'}” inválido: use letras, números e hífen.`);
    if (seen.has(sku)) throw new Invalid(`O código ${sku} está repetido.`);
    seen.add(sku);
    if (!name) throw new Invalid(`Informe o nome do modelo ${sku}.`);
    const stock = Number(v.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) throw new Invalid(`Estoque do modelo ${name} inválido.`);
    return { sku, name, stock, active: v.active !== false, image: image(v.image) };
  });
  if (!variants.some((v: { active: boolean }) => v.active)) throw new Invalid('Deixe pelo menos um modelo à venda.');

  const coupons = (Array.isArray(b.coupons) ? b.coupons : []).slice(0, 10).map((c: any) => {
    const code = line(c.code, 20).toUpperCase();
    if (!/^[A-Z0-9]{2,20}$/.test(code)) throw new Invalid('Código de cupom inválido: use só letras e números.');
    return { code, value: money(c.value, `Cupom ${code}`, 0.01), desc: line(c.desc, 80), type: c.type === 'frete' ? 'frete' as const : 'produto' as const };
  });
  const specs = specsOf(b.specs);
  const regions = Object.fromEntries(REGIONS.map((r) => [r.id, money(b.freight?.regions?.[r.id] ?? 0, `Acréscimo ${r.label}`)])) as Record<Region, number>;

  const next: Catalog = {
    slug: cur.slug, title, priceFrom, pricePix, priceOthers, images, variants, coupons, specs,
    description: longText(b.description),
    extras: cleanExtras(b.extras ?? cur.extras, cur, seen), // painel aberto antes desta versão não envia a lista
    freight: { base: money(b.freight?.base, 'Frete'), extraPerUnit: money(b.freight?.extraPerUnit ?? 0, 'Acréscimo por unidade'), regions, free: b.freight?.free === undefined ? cur.freight.free : b.freight.free === true },
  };
  const gap = Math.round((priceOthers - pricePix) * 100) / 100;
  const cup = sumCoupons(next, 'produto');
  // cupom anunciado maior que o desconto real seria propaganda enganosa
  if (cup > gap) throw new Invalid(`Os cupons do produto somam R$ ${cup.toFixed(2).replace('.', ',')}, mas a diferença entre cartão e Pix é R$ ${gap.toFixed(2).replace('.', ',')}. Ajuste os cupons ou o preço.`);
  return next;
}

export async function GET() {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  return NextResponse.json({ ok: true, catalog: await DB.catalog.get() });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('não autorizado', 401);
  const b = await req.json().catch(() => null);
  if (!b?.catalog) return bad('requisição inválida');
  try {
    const prev = await DB.catalog.get();
    const next = clean(b.catalog, prev);
    const saved = await DB.catalog.save(next, b.stockSeen && typeof b.stockSeen === 'object' ? b.stockSeen : {});
    const diff = (['priceFrom', 'pricePix', 'priceOthers'] as const).filter((k) => prev[k] !== saved[k]).map((k) => `${{ priceFrom: 'de', pricePix: 'Pix', priceOthers: 'cartão' }[k]} ${prev[k]} → ${saved[k]}`);
    await auditHere('catalog', diff.join(', '));
    return NextResponse.json({ ok: true, catalog: saved });
  } catch (e) {
    if (e instanceof Invalid) return bad(e.message);
    throw e;
  }
}
