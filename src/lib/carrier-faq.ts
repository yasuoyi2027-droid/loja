/** Dúvidas frequentes do site da transportadora e do SAC. */
export const carrierFaq = (days: number): { q: string; a: string }[] => [
  { q: 'Onde encontro o código de rastreio?', a: 'Ele vai por e-mail assim que o pagamento é confirmado e também aparece na página de confirmação da compra. Começa com RN e tem 12 caracteres (RN + 10 números).' },
  { q: 'Qual é o prazo de entrega?', a: `A data de entrega foi informada na compra e aparece na página de rastreio da encomenda. Hoje o prazo é de até ${days} ${days === 1 ? 'dia' : 'dias'}.` },
  { q: 'O rastreio não atualizou. É normal?', a: 'Sim. O rastreio muda quando a encomenda passa por uma nova etapa, e entre um centro de distribuição e outro ela pode ficar alguns dias sem novidade.' },
  { q: 'Posso rastrear pelo número do pedido?', a: 'Pode. Digite no campo de rastreio o número do pedido que você recebeu na compra (começa com AS).' },
  { q: 'Não vou estar em casa no dia da entrega. E agora?', a: 'Fale com o atendimento informando o código de rastreio para combinar a entrega.' },
  { q: 'Minha encomenda passou do prazo.', a: 'Fale com o atendimento com o código de rastreio em mãos. Verificamos a situação e damos retorno.' },
];
