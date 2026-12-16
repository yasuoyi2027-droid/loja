/** Texto da avaliação. Linhas como "Qualidade: excelente" ficam com o nome em cinza. */
export function ReviewText({ text }: { text: string }) {
  return text.split('\n').filter(Boolean).map((line, i) => {
    const [, label, rest] = line.match(/^(Qualidade|Luz|Cor): (.+)$/) ?? [];
    return <span key={i} className="block break-words">{label ? <><span className="text-[#9e9e9e]">{label}:</span> {rest}</> : line}</span>;
  });
}
