import { ShopLink as Link } from './ShopLink';

/** Pedido não encontrado ou sem conexão. */
export function OrderProblem({ state, retry }: { state: string; retry: () => void }) {
  return (
    <main className="p-6 text-center min-h-[70vh] flex flex-col items-center justify-center">
      <div className="font-bold text-ink">{state === 'notfound' ? 'Pedido não encontrado' : 'Não foi possível carregar o pedido'}</div>
      <p className="text-sm text-ink-soft mt-1">{state === 'notfound' ? 'Confira o link ou fale com o suporte.' : 'Verifique sua conexão e tente de novo.'}</p>
      <div className="mt-5 flex gap-2">
        {state === 'error' && <button onClick={retry} className="bg-brand text-white font-bold px-5 py-2.5 rounded">Tentar novamente</button>}
        <Link href="/suporte" className="border border-brand text-brand font-bold px-5 py-2.5 rounded">Suporte</Link>
      </div>
    </main>
  );
}

export function Waiting({ text }: { text: string }) {
  return (
    <main role="status" className="min-h-[100svh] bg-white flex flex-col items-center justify-center text-center">
      <span className="w-10 h-10 rounded-full border-[3px] border-gray-200 border-t-brand animate-spin" />
      <div className="mt-4 text-ink font-semibold">{text}</div>
    </main>
  );
}
