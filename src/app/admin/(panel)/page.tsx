import { redirect } from 'next/navigation';
import { isAdmin, securityStatus } from '@/lib/auth';
import { contacts, siteUrl } from '@/lib/site';
import { DB } from '@/lib/db';
import { pixGateways } from '@/lib/gateway';
import { countingSince, funnel } from '@/lib/visits';
import { Dashboard, type DashOrder, type CheckItem } from '@/components/admin/Dashboard';

export const dynamic = 'force-dynamic';

export default async function AdminDashboard() {
  // a trava do layout não basta: o Next pode renderizar só a página, sem passar pelo layout
  if (!(await isAdmin())) redirect('/admin/login');
  const cfg = await DB.config.get();
  const security = await securityStatus();
  const orders: DashOrder[] = (await DB.orders.list()).map((o) => ({
    id: o.id,
    name: o.customer.name || 'Cliente',
    createdAt: o.createdAt,
    paidAt: o.payment.paidAt,
    status: o.status,
    total: o.total,
    method: o.payment.method,
    hasCode: !!o.trackingCode,
    units: o.items.reduce((n, i) => n + i.qty, 0),
  }));

  const checklist: CheckItem[] = [
    { ok: security.ownPassword, label: 'Senha própria do painel', todo: 'Troque a senha padrão por uma só sua.', href: '/admin/seguranca' },
    { ok: security.totp, label: 'Aplicativo autenticador', todo: 'Peça um código do celular além da senha para entrar.', href: '/admin/seguranca' },
    { ok: !!(cfg.store.companyName && cfg.store.cnpj && cfg.store.companyAddress), label: 'Dados da empresa', todo: 'Razão social, CNPJ e endereço são obrigatórios no rodapé da loja.', href: '/admin/loja' },
    ...(cfg.gateway.provider === 'paradise'
      ? [{ ok: pixGateways(cfg).length > 0, label: 'Cobrança pela Paradise', todo: 'Informe a chave secreta.', href: '/admin/gateway' }]
      : cfg.gateway.provider === 'ironpay'
      ? [{ ok: pixGateways(cfg).length > 0, label: 'Cobrança pela IronPay', todo: 'Informe o token da API.', href: '/admin/gateway' }]
      : cfg.gateway.provider === 'fruitfy'
      ? [{ ok: pixGateways(cfg).length > 0, label: 'Cobrança pela Fruitfy', todo: 'Informe o token, o Store-Id e o UUID do produto.', href: '/admin/gateway' }]
      : cfg.gateway.provider === 'atomicfy'
      ? [{ ok: pixGateways(cfg).length > 0, label: 'Cobrança pela AtomicfyPag', todo: 'Informe a chave secreta.', href: '/admin/gateway' }]
      : [
          { ok: !!cfg.gateway.secretKey, label: 'Chaves do gateway', todo: 'Informe as credenciais do provedor de pagamento.', href: '/admin/gateway' },
          { ok: !!cfg.gateway.webhookSecret, label: 'Segredo do webhook', todo: 'Sem ele a confirmação automática de pagamento é recusada.', href: '/admin/gateway' },
        ]),
    { ok: !!(cfg.pixel.metaId || cfg.pixel.tiktokId), label: 'Pixel Meta ou TikTok', todo: 'Sem ID, nenhum evento é enviado aos anúncios.', href: '/admin/pixels' },
    { ok: !!(cfg.email.resendApiKey || process.env.RESEND_API_KEY), label: 'E-mails automáticos', todo: 'Sem a chave do Resend o cliente não recebe confirmação nem rastreio.', href: '/admin/emails' },
    { ok: !!siteUrl(cfg), label: 'Endereço do site', todo: 'Usado no link “Acompanhar entrega” dos e-mails.', href: '/admin/loja' },
    { ok: !!contacts(cfg).wa, label: 'WhatsApp do suporte', todo: 'O botão de WhatsApp da loja fica oculto até você informar o número.', href: '/admin/loja' },
  ];

  const [today, yesterday, f7, f30, f90, since] = await Promise.all([funnel(1), funnel(1, 1), funnel(7), funnel(30), funnel(90), countingSince()]);

  return <Dashboard orders={orders} checklist={checklist} funnels={{ today, yesterday, '7': f7, '30': f30, '90': f90 }} since={since} />;
}
