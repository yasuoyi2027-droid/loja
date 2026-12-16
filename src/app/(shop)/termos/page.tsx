import Link from 'next/link';
import { LegalPage, Sec } from '@/components/LegalPage';
import { getCatalog, getConfig } from '@/lib/page-data';
import { fmtCnpj } from '@/lib/validators';

export const metadata = { title: 'Termos de uso' };

export default async function Termos() {
  const { store, carrier } = await getConfig();
  const cupom = (await getCatalog()).coupons.length > 0;
  return (
    <LegalPage title="Termos de uso e compra" updated="15/12/2026">
      <Sec t="Quem vende">
        <p><b>{store.companyName || store.name}</b>{store.cnpj && <>, CNPJ {fmtCnpj(store.cnpj)}</>}{store.companyAddress && <>, {store.companyAddress}</>}.{store.supportEmail && <> Contato: <a href={`mailto:${store.supportEmail}`}>{store.supportEmail}</a>.</>}</p>
      </Sec>
      <Sec t={cupom ? 'Preços e cupons' : 'Preços'}>
        <p>Os preços estão em reais. O valor final, com produto, frete e desconto, aparece no checkout antes de você confirmar.{cupom && ' Os cupons do produto valem para pagamento no Pix; o de frete vale para qualquer forma de pagamento.'}</p>
      </Sec>
      <Sec t="Pagamento">
        <p>O pedido só é preparado depois da confirmação do pagamento.{store.expireDays > 0 && <> Pedido não pago em {store.expireDays} {store.expireDays === 1 ? 'dia' : 'dias'} é cancelado automaticamente, sem nenhum custo.</>}</p>
      </Sec>
      <Sec t="Estoque">
        <p>As unidades ficam separadas quando o pedido é feito. Se algo impedir o envio, avisamos e devolvemos todo o valor pago.</p>
      </Sec>
      <Sec t="Entrega">
        <p>O envio é feito pela {carrier.name}, e a data de entrega aparece no checkout, antes de você confirmar, e no rastreio. O código de rastreio é gerado junto com o pedido. Confira o endereço antes de confirmar: um dado errado pode atrasar ou impedir a entrega.</p>
      </Sec>
      <Sec t="Troca, devolução e garantia">
        <p>Você tem 7 dias depois de receber para desistir da compra e 90 dias para reclamar de defeito. Veja como pedir em <Link href="/trocas">Trocas e devoluções</Link>.</p>
      </Sec>
      <Sec t="Privacidade">
        <p>O uso dos seus dados está explicado na <Link href="/privacidade">Política de privacidade</Link>.</p>
      </Sec>
      <Sec t="Lei aplicável">
        <p>Valem as leis brasileiras, em especial o Código de Defesa do Consumidor. Você pode resolver qualquer disputa no foro da sua cidade.</p>
      </Sec>
    </LegalPage>
  );
}
