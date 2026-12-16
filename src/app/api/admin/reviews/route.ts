import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { isAdmin } from '@/lib/auth';
import { DB, type Review } from '@/lib/db';
import { tx } from '@/lib/sqlite';

export const dynamic = 'force-dynamic';

const bad = (error: string) => NextResponse.json({ ok: false, error }, { status: 400 });
const str = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  return NextResponse.json({ ok: true, reviews: await DB.reviews.get() });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return bad('Requisição inválida.');
  return tx(() => save(body)); // ler e gravar juntos: duas abas abertas não apagam a edição uma da outra
}

async function save(body: any) {
  const data = await DB.reviews.get();

  if (body.summary) {
    const rating = Number(String(body.summary.rating).replace(',', '.'));
    const total = Number(body.summary.total);
    if (!(rating >= 1 && rating <= 5)) return bad('A nota média precisa estar entre 1 e 5.');
    if (!Number.isInteger(total) || total < 0 || total > 10_000_000) return bad('Total de avaliações inválido.');
    const response = Number(body.summary.response ?? data.response);
    if (!Number.isInteger(response) || response < 0 || response > 100) return bad('A taxa de resposta vai de 0 a 100.');
    data.response = response;
    data.rating = Math.round(rating * 10) / 10;
    data.total = total;
    data.sold = str(body.summary.sold, 12);
    if (body.summary.sourceName !== undefined) data.sourceName = str(body.summary.sourceName, 30);
  } else if (body.upsert) {
    const u = body.upsert;
    const rating = Number(u.rating);
    const user = str(u.user, 40);
    const text = String(u.text ?? '').split(/\r?\n/).map((l) => str(l, 1000)).filter(Boolean).join('\n').slice(0, 1000);
    const date = str(u.date, 10);
    if (!user) return bad('Informe o nome de quem avaliou.');
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad('A nota vai de 1 a 5 estrelas.');
    if (text.length < 3) return bad('Escreva o texto da avaliação.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return bad('Data inválida.');
    if (Date.parse(date) > Date.now() + 24 * 3600 * 1000) return bad('A data não pode ser no futuro.');
    const photos = (Array.isArray(u.photos) ? u.photos : [])
      .map((p: unknown) => str(p, 500))
      .filter(Boolean);
    if (photos.length > 6) return bad('No máximo 6 fotos por avaliação.');
    if (photos.some((p: string) => !/^(\/(?!\/)|https:\/\/)/.test(p))) return bad('Cada foto precisa ser um endereço https:// ou um caminho começando com /.');
    const review: Review = { id: str(u.id, 40) || crypto.randomBytes(6).toString('hex'), user, rating, variation: str(u.variation, 40), date, text, photos };
    const idx = data.items.findIndex((r) => r.id === review.id);
    if (idx >= 0) data.items[idx] = { ...review, ...(data.items[idx].source ? { source: data.items[idx].source } : {}) };
    else data.items.push(review);
    data.items.sort((a, b) => b.date.localeCompare(a.date));
  } else if (body.remove) {
    const before = data.items.length;
    data.items = data.items.filter((r) => r.id !== String(body.remove));
    if (data.items.length === before) return bad('Avaliação não encontrada.');
  } else {
    return bad('Nada para salvar.');
  }

  await DB.reviews.set(data);
  return NextResponse.json({ ok: true, reviews: data });
}
