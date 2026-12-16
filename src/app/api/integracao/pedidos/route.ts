import { NextResponse } from 'next/server';
import { DB } from '@/lib/db';
import { denyIntegration } from '@/lib/integration';
import type { OrderStatus } from '@/lib/tracking';

export const dynamic = 'force-dynamic';

const PT: Record<string, OrderStatus> = { aguardando: 'pix_pending', pago: 'paid', enviado: 'shipped', entregue: 'delivered', cancelado: 'canceled' };
const EN = Object.fromEntries(Object.entries(PT).map(([a, b]) => [b, a]));

/**
 * GET /api/integracao/pedidos?status=pago&desde=2026-12-01T00:00:00Z&limite=100&pagina=1
 * Sem "status", devolve os pedidos pagos (os que precisam ser postados).
 */
export async function GET(req: Request) {
  const deny = await denyIntegration(req);
  if (deny) return deny;
  const q = new URL(req.url).searchParams;
  const status = q.get('status') || 'pago';
  if (status !== 'todos' && !Object.hasOwn(PT, status)) return NextResponse.json({ ok: false, error: `status: use ${Object.keys(PT).join(', ')} ou todos.` }, { status: 400 });
  const since = q.get('desde');
  if (since && isNaN(new Date(since).getTime())) return NextResponse.json({ ok: false, error: 'desde: data inválida.' }, { status: 400 });
  const limit = Math.min(200, Math.max(1, Number(q.get('limite')) || 100));
  const page = Math.max(1, Number(q.get('pagina')) || 1);

  let list = status === 'todos' ? await DB.orders.list() : await DB.orders.byStatus(PT[status]);
  if (since) { const t = new Date(since).getTime(); list = list.filter((o) => new Date(o.createdAt).getTime() >= t); }
  return NextResponse.json({
    ok: true,
    total: list.length,
    pagina: page,
    pedidos: list.slice((page - 1) * limit, page * limit).map((o) => ({
      pedido: o.id,
      codigo: o.trackingCode ?? null,
      situacao: EN[o.status],
      criado_em: o.createdAt,
      pago_em: o.payment.paidAt ?? null,
      destinatario: { nome: o.customer.name, cpf: o.customer.cpf ?? null, telefone: o.customer.phone, email: o.customer.email },
      endereco: { cep: o.address.cep, rua: o.address.street, numero: o.address.number, complemento: o.address.complement ?? null, bairro: o.address.neighborhood, cidade: o.address.city, uf: o.address.state, referencia: o.address.extra ?? null },
      itens: o.items.map((i) => ({ sku: i.sku, modelo: i.variant, quantidade: i.qty, valor_unitario: i.price })),
      valor_produtos: o.subtotal, frete: o.freight, total: o.total,
      entrega: o.delivery ? { opcao: o.delivery.name, ate: o.delivery.until } : null,
      observacao: o.note ?? null,
    })),
  });
}
