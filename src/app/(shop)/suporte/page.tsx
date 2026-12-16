import { ShopLink as Link } from '@/components/ShopLink';
import { TopBar } from '@/components/TopBar';
import { BottomNav } from '@/components/BottomNav';
import { Faq } from '@/components/Faq';
import { I } from '@/components/icons';
import { ShopFooter } from '@/components/ShopFooter';
import { pixCheaper } from '@/data/products';
import { promiseDays } from '@/lib/delivery';
import { getCatalog, getConfig } from '@/lib/page-data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Suporte' };

export default async function SuportePage() {
  const cfg = await getConfig();
  const cat = await getCatalog();
  const cupom = cat.coupons.length > 0;
  const days = promiseDays(cfg.delivery.options);
  const cardOn = cfg.gateway.cardOn;
  const wa = (cfg.store.supportWhatsapp || '').replace(/\D/g, '');
  const hasWa = wa.length >= 12 && !/^550+$/.test(wa); // número de exemplo não vira botão
  const email = cfg.store.supportEmail;

  const FAQ = [
    { q: 'Qual o prazo de entrega?', a: `A data de entrega aparece no checkout, antes de você confirmar a compra, e na página de rastreio. Hoje o prazo é de até ${days} ${days === 1 ? 'dia' : 'dias'}.` },
    { q: 'Como rastrear meu pedido?', a: `Abra “Rastrear pedido”: você vai para o site da ${cfg.carrier.name}. Digite o código de rastreio (começa com RN) ou o número do seu pedido (começa com AS).` },
    { q: 'Quando recebo o código de rastreio?', a: 'Na hora. O código é gerado junto com o pedido: aparece na página de confirmação da compra e vai nos e-mails de pagamento confirmado e de envio.' },
    { q: 'Quais as formas de pagamento?', a: !cardOn ? 'Pix. O cartão de crédito está indisponível no momento.' : pixCheaper(cat) ? `Pix (${cupom ? 'com os cupons e desconto' : 'com desconto'}) ou cartão de crédito, pelo preço normal.` : 'Pix ou cartão de crédito, pelo mesmo preço.' },
    ...(cupom ? [{ q: 'Como uso o cupom?', a: 'Não precisa digitar nada: os cupons entram sozinhos no pagamento por Pix, e o cupom de frete vale para qualquer forma de pagamento.' }] : []),
    { q: 'Posso trocar o modelo depois de comprar?', a: 'Se o pedido ainda não foi postado, fale com o suporte informando o número do pedido.' },
    { q: 'Posso desistir da compra?', a: 'Sim. Em compras pela internet você tem 7 dias após o recebimento para desistir (art. 49 do Código de Defesa do Consumidor). Peça em Trocas e devoluções, com o número do pedido e o seu e-mail.' },
    { q: 'O produto tem garantia?', a: 'Sim, a garantia legal de 90 dias contra defeitos (Código de Defesa do Consumidor). Chegou com avaria? Fotografe a embalagem e o produto e abra uma solicitação em Trocas e devoluções.' },
  ];

  return (
    <>
      <TopBar />
      <main className="bg-[#f5f5f5] min-h-[100svh] pb-24">
        <section className="bg-white px-4 py-5">
          <h1 className="text-[19px] font-extrabold text-ink">Como podemos ajudar?</h1>
          <p className="text-[13px] text-ink-soft mt-1">Tenha o número do pedido em mãos para agilizar.</p>
          <div className={`mt-4 grid gap-2 ${hasWa && email ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {hasWa && (
              <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="bg-[#25D366] text-white font-bold py-2.5 rounded-lg text-sm flex items-center justify-center gap-2">
                <I.Whatsapp className="w-4 h-4" /> WhatsApp
              </a>
            )}
            {email && (
              <a href={`mailto:${email}`} className="border border-brand text-brand font-bold py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 bg-white">
                <I.Chat className="w-4 h-4" /> E-mail
              </a>
            )}
          </div>
          {email && <p className="text-[12px] text-ink-faint mt-2 text-center break-all">{email}</p>}
        </section>

        <section className="px-3 pt-3 grid grid-cols-2 gap-2">
          <Link href="/transportadora#rastrear" className="bg-white rounded-lg p-3 flex items-center gap-2.5 text-sm font-semibold text-ink">
            <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center"><I.Box className="w-5 h-5" /></span> Rastrear pedido
          </Link>
          <Link href="/transportadora" className="bg-white rounded-lg p-3 flex items-center gap-2.5 text-sm font-semibold text-ink">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><I.Truck className="w-5 h-5" /></span> Entrega
          </Link>
          <Link href="/trocas" className="col-span-2 bg-white rounded-lg p-3 flex items-center gap-2.5 text-sm font-semibold text-ink">
            <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"><I.Shield className="w-5 h-5" /></span> Trocas e devoluções
          </Link>
        </section>

        <section className="px-3 pt-4">
          <h2 className="text-sm font-bold text-ink mb-2">Perguntas frequentes</h2>
          <Faq items={FAQ} />
        </section>
        <ShopFooter />
      </main>
      <BottomNav />
    </>
  );
}
