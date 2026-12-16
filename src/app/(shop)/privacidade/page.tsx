import { LegalPage, Sec } from '@/components/LegalPage';
import { PixelOptOut } from '@/components/PixelOptOut';
import { getConfig } from '@/lib/page-data';
import { fmtCnpj } from '@/lib/validators';

export const metadata = { title: 'Política de privacidade' };

export default async function Privacidade() {
  const { store, carrier } = await getConfig();
  const who = store.companyName || store.name;
  return (
    <LegalPage title="Política de privacidade" updated="15/12/2026">
      <Sec t="Quem cuida dos seus dados">
        <p>
          <b>{who}</b>{store.cnpj && <>, CNPJ {fmtCnpj(store.cnpj)}</>}{store.companyAddress && <>, {store.companyAddress}</>}, é responsável pelos dados pessoais tratados neste site,
          conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).
        </p>
      </Sec>
      <Sec t="O que coletamos e para quê">
        <ul>
          <li><b>Nome, telefone, e-mail, CPF e endereço:</b> para registrar o pedido, cobrar, emitir documento fiscal, entregar e avisar sobre o andamento.</li>
          <li><b>Dados do pedido:</b> itens, valores, forma de pagamento e mensagem deixada para a loja.</li>
          <li><b>Pedidos de troca e devolução:</b> o motivo informado, para resolver a solicitação.</li>
          <li><b>Endereço IP:</b> usado por pouco tempo para impedir abuso do site.</li>
          <li><b>Navegação:</b> páginas vistas e etapas da compra, quando os pixels de anúncio estão ligados.</li>
          <li><b>Contagem de visitas:</b> um número sorteado no seu aparelho, para sabermos quantas pessoas visitaram a loja e até que etapa da compra foram. É apagado em 120 dias e para de valer se você desligar a medição abaixo.</li>
        </ul>
        <p>O carrinho e o endereço que você digita ficam guardados no seu próprio aparelho até você finalizar o pedido.</p>
      </Sec>
      <Sec t="Com quem compartilhamos">
        <ul>
          <li><b>Empresa de pagamento,</b> para processar o Pix ou o cartão.</li>
          <li><b>{carrier.name}</b> e parceiros de entrega, com nome, endereço e telefone.</li>
          <li><b>Serviço de envio de e-mails,</b> para as mensagens do pedido.</li>
          <li><b>Meta e TikTok,</b> quando os pixels estão ligados, para medir o resultado dos anúncios. Quando você paga um pedido, podemos avisar o Meta do valor e dos itens, com o IP, o navegador e os seus dados de contato e cidade transformados em código.</li>
          <li><b>UTMify,</b> painel onde a loja acompanha as vendas e de qual anúncio elas vieram. Recebe nome, e-mail, telefone, itens e valor do pedido. O CPF e o endereço não são enviados.</li>
          <li><b>Autoridades,</b> quando a lei obrigar.</li>
        </ul>
        <p>Alguns desses serviços guardam dados fora do Brasil. Não vendemos seus dados.</p>
      </Sec>
      <Sec t="Pixels de anúncio" id="pixels">
        <p>Os pixels usam cookies para saber se uma compra veio de um anúncio. Você pode desligar neste aparelho, inclusive o aviso de compra ao Meta nos próximos pedidos, sem perder nenhuma função da loja. Desligado, a loja também não guarda nem informa à UTMify de qual anúncio você veio.</p>
        <PixelOptOut />
      </Sec>
      <Sec t="Por quanto tempo guardamos">
        <p>Os dados do pedido ficam guardados pelo prazo exigido pelas leis fiscais e de defesa do consumidor. Depois disso são apagados ou deixam de identificar você.</p>
      </Sec>
      <Sec t="Seus direitos">
        <p>Você pode pedir para confirmar, acessar, corrigir, levar ou apagar seus dados, e para retirar um consentimento. O que a lei manda guardar, como o registro da venda, não pode ser apagado antes do prazo.</p>
        {store.supportEmail && <p>Fale com a gente em <a href={`mailto:${store.supportEmail}`}>{store.supportEmail}</a>. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>}
      </Sec>
    </LegalPage>
  );
}
