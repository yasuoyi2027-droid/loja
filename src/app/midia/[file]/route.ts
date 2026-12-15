import { readMedia } from '@/lib/media';

/** Fotos enviadas pelo painel. O nome vem do conteúdo, então o arquivo nunca muda e pode ficar guardado na borda (s-maxage). */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const data = /^[a-f0-9]{32}\.webp$/.test(file) ? await readMedia(file) : null;
  if (!data) return new Response('Não encontrado', { status: 404 });
  return new Response(data, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' } });
}
