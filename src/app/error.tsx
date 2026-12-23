'use client';
import { useEffect } from 'react';
import { reportError } from '@/lib/report-error';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <main className="min-h-[70svh] bg-white flex flex-col items-center justify-center text-center px-6">
      <h1 className="text-[20px] font-bold text-ink">Algo deu errado</h1>
      <p className="text-[14px] text-ink-soft mt-1 max-w-xs">Não foi possível abrir esta página agora. Tente de novo em instantes.</p>
      <div className="mt-6 flex gap-2">
        <button onClick={reset} className="bg-brand text-white font-bold px-5 py-3 rounded">Tentar de novo</button>
        <a href="/" className="border border-brand text-brand font-bold px-5 py-3 rounded">Ir para a loja</a>
      </div>
    </main>
  );
}
