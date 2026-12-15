'use client';
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: 'sans-serif', textAlign: 'center', padding: '20vh 24px' }}>
        <h1 style={{ fontSize: 20 }}>Algo deu errado</h1>
        <p>Tente de novo em instantes.</p>
        <button onClick={reset} style={{ background: '#EE4D2D', color: '#fff', border: 0, padding: '12px 20px', borderRadius: 4, fontWeight: 700 }}>Tentar de novo</button>
      </body>
    </html>
  );
}
