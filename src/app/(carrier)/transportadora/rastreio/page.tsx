import { redirect } from 'next/navigation';
import { normalizeCode } from '@/lib/tracking';

// /transportadora/rastreio?codigo=XXX (ou sem código) → página do código ou busca
export default async function Page({ searchParams }: { searchParams: Promise<{ codigo?: string; code?: string }> }) {
  const q = await searchParams;
  const c = normalizeCode(q.codigo ?? q.code ?? '');
  redirect(c ? `/transportadora/rastreio/${encodeURIComponent(c)}` : '/transportadora#rastrear');
}
