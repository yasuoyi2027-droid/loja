export function PromoBar({ text }: { text: string }) {
  return (
    <div style={{ background: 'linear-gradient(90deg,#000 0%,#1a1a1a 50%,#000 100%)' }} className="w-full overflow-hidden text-white text-[11px] font-bold py-1.5 tracking-wide">
      <div className="marquee">
        <span>{text}</span>
        <span aria-hidden>{text}</span>
      </div>
    </div>
  );
}
