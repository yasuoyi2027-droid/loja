import Link from 'next/link';
import { CarrierLink } from './link';
import { carrierNav } from '@/lib/carrier-host';
import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { getConfig } from '@/lib/page-data';
import { carrierContacts } from '@/lib/site';
import { fmtCnpj, fmtPhone } from '@/lib/validators';
import { CarrierLogo } from './brand';

const NAV = [
  { href: '/transportadora#rastrear', label: 'Rastrear' },
  { href: '/transportadora#como-funciona', label: 'Como funciona' },
  { href: '/transportadora#status', label: 'Status' },
  { href: '/transportadora#duvidas', label: 'Dúvidas' },
  { href: '/transportadora#atendimento', label: 'Atendimento' },
];

export function CarrierHeader({ name }: { name: string }) {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-4 sm:gap-6">
        <CarrierLogo name={name} compact />
        <nav className="hidden md:flex items-center gap-1 ml-auto" aria-label="Seções">
          {NAV.slice(1).map((n) => (
            <CarrierLink key={n.href} href={n.href} className="px-3 h-9 flex items-center rounded-lg text-[14px] font-medium text-slate-600 hover:text-rn-navy hover:bg-slate-100">{n.label}</CarrierLink>
          ))}
        </nav>
        <CarrierLink href="/transportadora#rastrear" className="ml-auto md:ml-2 shrink-0 h-9 px-4 rounded-lg bg-rn-navy hover:bg-rn-deep text-white text-[13.5px] font-semibold flex items-center">Rastrear</CarrierLink>
      </div>
    </header>
  );
}

export async function CarrierFooter({ name, store, cnpj, address }: { name: string; store: string; cnpj?: string; address?: string }) {
  const { wa, phone, email } = carrierContacts(await getConfig());
  const { storeUrl } = await carrierNav();
  return (
    <footer className="bg-rn-navy text-white mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-[1.4fr_1fr_1fr] gap-8">
        <div>
          <CarrierLogo name={name} light />
          <p className="text-[13.5px] text-white/65 mt-4 max-w-sm leading-relaxed">
            Acompanhamento das entregas dos pedidos feitos na {store}. Cada movimentação aparece com data, hora e local assim que é registrada.
          </p>
        </div>
        <div>
          <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50">Navegação</div>
          <ul className="mt-3 space-y-2 text-[14px]">
            {NAV.map((n) => <li key={n.href}><CarrierLink href={n.href} className="text-white/80 hover:text-white">{n.label}</CarrierLink></li>)}
          </ul>
        </div>
        <div>
          <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50">Atendimento</div>
          <ul className="mt-3 space-y-2 text-[14px]">
            {phone && <li><a href={`tel:+55${phone}`} className="inline-flex items-center gap-2 text-white/80 hover:text-white"><Phone className="w-4 h-4 shrink-0" /> {fmtPhone(phone)}</a></li>}
            {wa && <li><a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-white/80 hover:text-white"><MessageCircle className="w-4 h-4" /> WhatsApp</a></li>}
            {email && <li><a href={`mailto:${email}`} className="inline-flex items-center gap-2 text-white/80 hover:text-white break-all"><Mail className="w-4 h-4 shrink-0" /> {email}</a></li>}
            {address && <li className="flex items-start gap-2 text-white/80 leading-snug"><MapPin className="w-4 h-4 shrink-0 mt-0.5" /> {address}</li>}
            {storeUrl && <li><Link href={storeUrl} className="text-white/80 hover:text-white">Voltar para a loja {store}</Link></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 text-[12.5px] text-white/50 flex flex-wrap gap-x-6 gap-y-1 justify-between">
          <span>© {new Date().getFullYear()} {name}{cnpj && <> · CNPJ {fmtCnpj(cnpj)}</>}{storeUrl && <> · <Link href={`${storeUrl.replace(/\/$/, '')}/privacidade`} className="underline hover:text-white">Privacidade</Link></>}</span>
          <span>Só aparecem movimentações registradas de fato. Nada avança sozinho.</span>
        </div>
      </div>
    </footer>
  );
}
