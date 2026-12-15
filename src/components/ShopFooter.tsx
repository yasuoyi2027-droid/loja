import { ShopLink as Link } from '@/components/ShopLink';
import { getConfig } from '@/lib/page-data';
import { contacts } from '@/lib/site';
import { fmtCnpj, fmtPhone } from '@/lib/validators';

const LINKS = [
  { href: '/suporte', l: 'Suporte' },
  { href: '/transportadora#rastrear', l: 'Rastrear pedido' },
  { href: '/trocas', l: 'Trocas e devoluções' },
  { href: '/termos', l: 'Termos de uso' },
  { href: '/privacidade', l: 'Privacidade' },
];

/** Rodapé da loja com os dados da empresa (obrigatórios em loja online: Decreto 7.962/2013). */
export async function ShopFooter() {
  const cfg = await getConfig();
  const { store } = cfg;
  const { wa } = contacts(cfg);
  return (
    <footer className="text-center text-[11px] text-ink-faint px-4 pt-6 pb-5 space-y-2.5">
      <nav className="flex flex-wrap justify-center gap-x-3.5 gap-y-1.5" aria-label="Informações">
        {LINKS.map((x) => <Link key={x.href} href={x.href} className="text-ink-soft underline">{x.l}</Link>)}
      </nav>
      <div className="leading-relaxed">
        © {new Date().getFullYear()} {store.companyName || store.name}
        {store.cnpj && <> · CNPJ {fmtCnpj(store.cnpj)}</>}
        {store.companyAddress && <div>{store.companyAddress}</div>}
        {wa && <div><a href={`tel:+${wa}`}>{fmtPhone(wa)}</a></div>}
        {store.supportEmail && <div>{store.supportEmail}</div>}
      </div>
    </footer>
  );
}
