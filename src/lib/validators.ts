// Validações usadas no navegador e no servidor.
export const onlyDigits = (v: unknown) => String(v ?? '').replace(/\D/g, '');

export function validCpf(v: unknown): boolean {
  const d = onlyDigits(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (len: number) => {
    let s = 0;
    for (let i = 0; i < len; i++) s += Number(d[i]) * (len + 1 - i);
    return ((s * 10) % 11) % 10;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/** CNPJ numérico e o novo alfanumérico (12 letras/números + 2 dígitos verificadores). */
export const cleanCnpj = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14);
export function validCnpj(v: unknown): boolean {
  const c = cleanCnpj(v);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(c) || /^(.)\1{13}$/.test(c)) return false;
  const dv = (len: number) => {
    let s = 0;
    for (let i = 0; i < len; i++) s += (c.charCodeAt(i) - 48) * (((len - 1 - i) % 8) + 2);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}
export const fmtCnpj = (v: string) => cleanCnpj(v).replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
/** (11) 98765-4321, com ou sem o 55 na frente. */
export const fmtPhone = (v: unknown) => {
  const d = onlyDigits(v);
  const n = d.length >= 12 && d.startsWith('55') ? d.slice(2) : d;
  return n.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
};
export function validCardNumber(v: unknown): boolean {
  const d = onlyDigits(v);
  if (d.length < 13 || d.length > 19 || /^(\d)\1+$/.test(d)) return false;
  let s = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    s += n;
  }
  return s % 10 === 0;
}
/** Confere os dados digitados do cartão. Devolve a mensagem de erro ou ''. */
export function cardProblem(c: { number?: unknown; holder?: unknown; month?: unknown; year?: unknown; cvv?: unknown }): string {
  if (!validCardNumber(c.number)) return 'Número do cartão inválido. Confira os dígitos.';
  if (String(c.holder ?? '').trim().length < 3) return 'Digite o nome como está no cartão.';
  const m = Number(c.month), y = Number(c.year), now = new Date();
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(y) || y < 2000 || y > now.getFullYear() + 25) return 'Validade do cartão inválida. Use mês e ano.';
  if (y * 12 + m < now.getFullYear() * 12 + now.getMonth() + 1) return 'Este cartão está vencido.';
  if (!/^\d{3,4}$/.test(String(c.cvv ?? ''))) return 'Código de segurança (CVV) inválido.';
  return '';
}
export const validEmail = (e: unknown) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e ?? '').trim());
