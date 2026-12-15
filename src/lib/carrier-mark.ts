/** "Transportadora RN" → sigla "RN". Serve para qualquer nome salvo no painel. */
export function carrierMark(name: string) {
  const short = name.replace(/transportadora|transportes|log[ií]stica|express/gi, '').trim() || name.trim();
  const words = short.split(/\s+/).filter(Boolean);
  const mark = words.length >= 2 ? words.map((w) => w[0]).join('') : short;
  return mark.replace(/[^A-Za-zÀ-ú0-9]/g, '').slice(0, 3).toUpperCase() || 'TR';
}
