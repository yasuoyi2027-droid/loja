import { fruitfyNotice } from '@/lib/payment-notice';

export const maxDuration = 60;

// Aviso da Fruitfy, cadastrado no painel dela (Integrações > Webhooks). O conteúdo não é confiável:
// a loja acha o pedido pelo UUID da cobrança e confirma consultando a própria Fruitfy.
export const POST = fruitfyNotice;
