import type { OrderView } from './order-view';

// Pedido que acabou de ser feito: passa do checkout para a tela do Pix sem nova consulta.
let last: OrderView | null = null;
export const rememberOrder = (o: OrderView) => { last = o; };
export const lastOrder = (id: string) => (last?.id === id ? last : null);
