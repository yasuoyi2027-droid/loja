import { DB, type Config } from './db';

/** Endereço público da loja, sem barra no final. Vazio se ainda não foi informado. */
export function siteUrl(cfg: Config = DB.config.get()) {
  const u = (cfg.store.siteUrl || process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(u) ? u : '';
}

/** Nome da campanha em andamento, ou vazio. Some sozinho depois do último dia (horário de Brasília). */
export function campaign(cfg: Config = DB.config.get()) {
  const name = (cfg.store.campaignName || '').trim();
  const ends = cfg.store.campaignEnds;
  if (!name) return '';
  if (ends && new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) > ends) return '';
  return name;
}

/** Contatos para o cliente. O número de exemplo não vira botão. */
export function contacts(cfg: Config = DB.config.get()) {
  const wa = (cfg.store.supportWhatsapp || '').replace(/\D/g, '');
  return { wa: wa.length >= 12 && !/^550+$/.test(wa) ? wa : '', email: cfg.store.supportEmail || '' };
}

/** Contatos da transportadora. Sem telefone próprio, vale o contato da loja. */
export function carrierContacts(cfg: Config = DB.config.get()) {
  const store = contacts(cfg);
  const phone = (cfg.carrier.phone || '').replace(/\D/g, '');
  if (!phone) return { ...store, phone: '' };
  // só celular (11 dígitos) vira botão de WhatsApp
  return { wa: phone.length === 11 ? `55${phone}` : '', phone, email: store.email };
}
