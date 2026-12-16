/** De onde vêm a nota, o total e os vendidos, quando são de um anúncio em outro site. */
export function RatingSource({ name, url, className = '' }: { name: string; url: string; className?: string }) {
  if (!name) return null;
  const text = <>Nota e vendas do anúncio <b className="font-medium">{name}</b></>;
  return (
    <div className={`text-[12px] leading-4 text-[#757575] ${className}`}>
      {url ? <>{text} · <a href={url} target="_blank" rel="noopener noreferrer" className="text-brand whitespace-nowrap">ver anúncio</a></> : text}
    </div>
  );
}
