/** Preço com o "R$" menor que o número, no tamanho `size` (px). */
export function Price({ value, size, note, className = 'text-brand' }: { value: number; size: number; note?: string; className?: string }) {
  const num = value.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const small = Math.max(10, Math.round(size * 0.62));
  return (
    <span className={`whitespace-nowrap leading-none ${className}`}>
      <span style={{ fontSize: small }}>R$</span>
      <span className="font-medium" style={{ fontSize: size }}>{num}</span>
      {note && <span style={{ fontSize: Math.max(10, Math.round(size * 0.54)) }}> {note}</span>}
    </span>
  );
}
