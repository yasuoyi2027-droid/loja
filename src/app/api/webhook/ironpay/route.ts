import { paymentNotice } from '@/lib/payment-notice';

export const maxDuration = 60;

// Aviso da IronPay, no endereço que vai em cada cobrança.
export const POST = (req: Request) => paymentNotice(new URL(req.url).searchParams.get('pedido') || '');
