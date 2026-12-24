import type { Config } from './db';

/** Endereço público da loja, sem barra no final. Vazio se ainda não foi informado. */
export function siteUrl(cfg: Config) {
  const u = (cfg.store.siteUrl || process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(u) ? u : '';
}

/** Nome da campanha em andamento, ou vazio. Some sozinho depois do último dia (horário de Brasília). */
export function campaign(cfg: Config) {
  const name = (cfg.store.promoName || '').trim();
  const ends = cfg.store.campaignEnds;
  if (!name) return '';
  if (ends && new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) > ends) return '';
  return name;
}

/** Cupom da campanha, que já vale para todo mundo enquanto ela durar. */
export const campaignCoupon = (cfg: Config) => (campaign(cfg) ? (cfg.store.promoCoupon || '').trim() : '');

/** Contatos para o cliente. O número de exemplo não vira botão. */
export function contacts(cfg: Config) {
  const wa = (cfg.store.supportWhatsapp || '').replace(/\D/g, '');
  return { wa: wa.length >= 12 && !/^550+$/.test(wa) ? wa : '', email: cfg.store.supportEmail || '' };
}

/** Contatos da transportadora. O que não estiver preenchido vem do contato da loja. */
export function carrierContacts(cfg: Config) {
  const store = contacts(cfg);
  const email = cfg.carrier.sacEmail || store.email;
  const phone = (cfg.carrier.phone || '').replace(/\D/g, '');
  if (!phone) return { ...store, email, phone: '' };
  // só celular (11 dígitos) vira botão de WhatsApp
  return { wa: phone.length === 11 ? `55${phone}` : '', phone, email };
}
