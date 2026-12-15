import Link from 'next/link';

export const metadata = { title: 'Página não encontrada', robots: { index: false } };

export default function NotFound() {
  return (
    <main className="min-h-[100svh] bg-white flex flex-col items-center justify-center text-center px-6">
      <div className="text-[64px] font-extrabold text-brand leading-none">404</div>
      <h1 className="text-[20px] font-bold text-ink mt-3">Esta página não existe</h1>
      <p className="text-[14px] text-ink-soft mt-1 max-w-xs">O endereço pode ter mudado ou ter sido digitado errado.</p>
      <div className="mt-6 flex gap-2">
        <Link href="/" className="bg-brand text-white font-bold px-5 py-3 rounded">Ir para a loja</Link>
        <Link href="/suporte" className="border border-brand text-brand font-bold px-5 py-3 rounded">Suporte</Link>
      </div>
    </main>
  );
}
