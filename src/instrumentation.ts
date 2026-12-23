export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startJobs } = await import('./lib/jobs');
    startJobs();
  }
}

/** Erro no servidor que ninguém tratou (página ou API que quebrou): avisa o dono no Telegram. */
export async function onRequestError(err: unknown, request: { path: string; method: string }, context: { routePath: string }) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const message = err instanceof Error ? err.message : String(err);
  // cliente que fechou a página no meio e robôs chamando o que não existe
  if (/aborted|ECONNRESET|Failed to find Server Action/i.test(message)) return;
  try {
    const { deliverAlert } = await import('./lib/telegram');
    await deliverAlert({ kind: 'site', key: `srv:${context.routePath}`.slice(0, 80), title: '🔴 Erro no site', lines: [`${request.method} ${request.path.split('?')[0]}`, message] });
  } catch {}
}
