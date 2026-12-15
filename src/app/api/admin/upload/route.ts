import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { isAdmin } from '@/lib/auth';
import { DATA_DIR } from '@/lib/sqlite';

const MAX = 12 * 1024 * 1024;

/** Recebe uma foto, confere que é imagem de verdade, reduz e grava em WebP (o arquivo original nunca é servido). */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 });
  if (Number(req.headers.get('content-length') || 0) > MAX + 100_000) return NextResponse.json({ ok: false, error: 'A foto passa de 12 MB.' }, { status: 413 });
  const file = (await req.formData().catch(() => null))?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ ok: false, error: 'Escolha uma foto.' }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ ok: false, error: 'A foto passa de 12 MB.' }, { status: 413 });
  const input = Buffer.from(await file.arrayBuffer());
  try {
    const meta = await sharp(input, { limitInputPixels: 60_000_000 }).metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format || '')) throw new Error('formato');
    const out = await sharp(input, { limitInputPixels: 60_000_000 }).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    const name = crypto.createHash('sha256').update(out).digest('hex').slice(0, 32) + '.webp';
    const dir = path.join(DATA_DIR, 'midia');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(dir, name), out);
    return NextResponse.json({ ok: true, url: `/midia/${name}` });
  } catch {
    return NextResponse.json({ ok: false, error: 'Não foi possível ler a foto. Use JPG, PNG ou WebP.' }, { status: 400 });
  }
}
