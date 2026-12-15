import { LegalPage, Sec } from '@/components/LegalPage';
import { ReturnForm } from '@/components/ReturnForm';

export const metadata = { title: 'Trocas e devoluções' };

export default async function Trocas({ searchParams }: { searchParams: Promise<{ pedido?: string | string[] }> }) {
  const order = String((await searchParams).pedido ?? '').slice(0, 40);
  return (
    <LegalPage title="Trocas e devoluções" updated="15/12/2026">
      <Sec t="Desistiu da compra">
        <p>Você tem <b>7 dias depois de receber</b> para devolver, sem precisar explicar o motivo (art. 49 do Código de Defesa do Consumidor). Devolvemos <b>todo o valor pago, com o frete</b>, e o envio de volta é por nossa conta.</p>
      </Sec>
      <Sec t="Quer trocar o modelo">
        <p>Peça em até 7 dias depois de receber. A troca depende do estoque do modelo escolhido.</p>
      </Sec>
      <Sec t="Chegou com defeito ou quebrado">
        <p>Você tem <b>90 dias</b> para reclamar. Se o problema não for resolvido em 30 dias, você escolhe entre outro produto, o dinheiro de volta ou um abatimento no preço. Se a embalagem chegar danificada, fotografe antes de abrir.</p>
      </Sec>
      <Sec t="Como funciona">
        <ul>
          <li>Preencha o formulário abaixo com o número do pedido e o e-mail da compra.</li>
          <li>Respondemos no seu e-mail com as instruções de envio.</li>
          <li>Guarde a embalagem e mande o produto com os acessórios.</li>
          <li>O dinheiro volta pela mesma forma de pagamento. No cartão, o prazo para aparecer na fatura depende do banco.</li>
        </ul>
      </Sec>
      <Sec t="Abrir solicitação" id="solicitar"><ReturnForm order={order} /></Sec>
    </LegalPage>
  );
}
