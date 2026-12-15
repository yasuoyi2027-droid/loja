import { redirect } from 'next/navigation';
import { normalizeCode } from '@/lib/tracking';

// O rastreio agora fica no site da transportadora. Links antigos (/rastreio?code=XXX) continuam funcionando.
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const c = normalizeCode((await searchParams).code ?? '');
  redirect(c ? `/transportadora/rastreio/${encodeURIComponent(c)}` : '/transportadora#rastrear');
}
