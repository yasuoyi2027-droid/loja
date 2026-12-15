export const brl = (n: number) => 'R$' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** 6100 → "6,1mil" · 12000 → "12mil" · 320 → "320" */
export function fmtCount(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n < 1000) return String(Math.round(n));
  const k = n / 1000;
  return (k >= 10 || Number.isInteger(k) ? String(Math.round(k)) : k.toFixed(1).replace('.', ',')) + 'mil';
}

export const fmtRating = (n: number) => n.toFixed(1).replace('.', ',');

export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
};
