import type { OrderView } from './order-view';

// Última situação conhecida do pedido: passa do checkout para a tela do Pix, e dela para a de obrigado, sem nova consulta.
let last: OrderView | null = null;
export const rememberOrder = (o: OrderView) => { last = o; };
export const lastOrder = (id: string) => (last?.id === id ? last : null);
