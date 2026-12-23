/** Conta para a loja que a tela "Algo deu errado" apareceu. Com `digest`, o erro foi no servidor e já foi avisado por lá. */
export function reportError(error?: Error & { digest?: string }) {
  if (error?.digest) return;
  try {
    void fetch('/api/erro', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: window.location.pathname, message: String(error?.message ?? '').slice(0, 200) }) }).catch(() => {});
  } catch {}
}
