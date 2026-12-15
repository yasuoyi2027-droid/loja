import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '@/lib/sqlite';

/** Fotos enviadas pelo painel. */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^[a-f0-9]{32}\.webp$/.test(file)) return new Response('Não encontrado', { status: 404 });
  const p = path.join(DATA_DIR, 'midia', file);
  if (!fs.existsSync(p)) return new Response('Não encontrado', { status: 404 });
  return new Response(new Uint8Array(fs.readFileSync(p)), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
