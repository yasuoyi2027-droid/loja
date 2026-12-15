# AchadinhoShow

Loja mobile-first em Next.js 16 + Tailwind, com painel, banco SQLite, estoque, trocas, pixels (Meta/TikTok),
e-mails via Resend e site da Transportadora RN com rastreio integrado.

## Rodar

```bash
npm install
cp .env.example .env.local
npm run dev
```

- Loja: http://localhost:3000
- Painel: http://localhost:3000/admin. No seu computador, sem `ADMIN_PASSWORD`, a senha é `admin123`.
  No servidor essa senha não existe: o painel só abre com `ADMIN_PASSWORD` de 10 caracteres ou mais.

## Estrutura

- `src/app/(shop)/`: páginas da loja, incluindo `/trocas`, `/termos` e `/privacidade`
- `src/app/(carrier)/`: site da transportadora
- `src/app/admin/`: painel
- `src/app/api/`: rotas de API. Toda rota em `api/admin` confere `await isAdmin()`.
- `src/lib/db.ts` e `src/lib/sqlite.ts`: banco. `src/lib/pricing.ts`: regra única de preço e frete
- `src/lib/auth.ts`: senha, autenticador, sessões e registro de atividade
- `src/lib/jobs.ts`: a cada 5 minutos cancela pedidos vencidos, envia lembretes e faz a cópia diária
- `src/data/products.ts`: catálogo inicial. Depois da primeira edição no painel vale o que está no banco

## Banco e cópias

Tudo fica em `.data/` (ou na pasta de `DATA_DIR`): `loja.db`, fotos enviadas (`midia/`) e cópias (`backups/`).
Os arquivos JSON antigos são importados na primeira abertura e guardados em `.data/legado/`.

Restaurar uma cópia: pare o servidor, apague `loja.db-wal` e `loja.db-shm`, troque `loja.db` pelo arquivo da cópia e ligue de novo.
As fotos não entram na cópia do banco: guarde a pasta `midia/` também.

## Perdi o celular ou a senha

1. Sem o celular: na entrada, toque em "Estou sem o celular" e use um código de recuperação.
2. Sem os códigos ou sem a senha: no servidor, com a loja parada, rode o comando abaixo. Ele desliga o autenticador
   e volta a valer a senha de `ADMIN_PASSWORD`. Pedidos e configurações não mudam.

```bash
node -e "const D=require('better-sqlite3');const d=new D((process.env.DATA_DIR||'.data')+'/loja.db');d.prepare(\"DELETE FROM kv WHERE k='security'\").run();d.prepare('DELETE FROM sessions').run()"
```

## Pixels — eventos

Padrão (configurável em /admin/pixels):

- `PageView`, `ViewContent`, `AddToCart`, `InitiateCheckout` — automáticos
- `AddPaymentInfo` — quando o pedido é feito
- `Purchase` — quando o pagamento é confirmado (webhook ou confirmação manual no admin), com o valor real do pedido

Toggle opcional **Purchase no Pix gerado** (desligado por padrão). Ligar em /admin/pixels.

## Pagamento (IronPay)

Configuração em /admin/gateway: token, código do produto e código da oferta. Sem os três, o pedido entra como
"Aguardando pagamento" e não há cobrança automática.

- Pix: criado no checkout (`src/lib/ironpay.ts`), com QR Code em `/obrigado`. Vale 24 h; depois o cliente gera outro na mesma página.
- Cartão: à vista. Os dados passam pelo servidor até a IronPay e não são gravados nem registrados em log.
- Confirmação: a IronPay chama `/api/webhook/ironpay?pedido=...` (só com o site em https). O aviso não é assinado,
  então a loja ignora o conteúdo e consulta a cobrança na IronPay. Sem aviso, a conferência roda a cada 5 minutos.
- `IRONPAY_BASE_URL` troca o endereço da API (útil para testar com um servidor falso).

Outros provedores confirmam o pagamento por `POST /api/webhook/pix`, com o cabeçalho `x-signature: <segredo>` e o corpo
`{ "orderId": "AS...", "paid": true }`. O segredo é obrigatório.

## Transportadora

O site da transportadora fica em `/transportadora` (layout e identidade próprios, em `src/app/(carrier)/`),
separado da loja. A página de cada encomenda é `/transportadora/rastreio/{código}`.

- Todo pedido novo recebe um código de rastreio na hora (`makeTrackingCode` em `src/lib/db.ts`):
  `RN` + 9 dígitos + 1 dígito verificador, ex.: `RN4827193055`. O formato é próprio, diferente do dos Correios.
- O código aparece na página de obrigado e nos e-mails de pagamento confirmado e de envio.
- Links antigos (`/rastreio?code=...`) redirecionam para o site da transportadora. O número do pedido também consulta.

Duas formas de ligar o seu sistema, as duas em `/admin/transportadora`:

1. **O seu sistema chama a loja** (chave gerada no painel, `Authorization: Bearer <chave>`):
   - `GET /api/integracao/pedidos?status=pago&desde=&limite=&pagina=` devolve os pedidos com código, destinatário, endereço e itens
   - `POST /api/integracao/movimentacoes` com `{ codigo, status, local, data, situacao }` registra a movimentação; `situacao` (`enviado` ou `entregue`) muda o pedido
2. **A loja chama o seu sistema:** `GET {baseUrl}/track/{código}` → `{ status, events: [{date, status, location?}] }`

Sem integração, a consulta (`src/lib/track.ts`, também em `/api/rastreio/[code]`) lê os eventos do próprio pedido
(recebido, pago, enviado, entregue e os lançados em /admin/rastreio) — NÃO gera eventos falsos ao longo do tempo.

## Publicar

Precisa de um servidor que fique ligado e com disco permanente (VPS, Railway ou Render com volume, Fly.io).
Vercel e similares não servem: apagam o arquivo do banco.

```bash
npm ci && npm run build && npm start
```

Coloque um proxy com HTTPS na frente (Nginx, Caddy ou o do próprio provedor), repassando o IP do visitante em `X-Real-IP` ou `X-Forwarded-For`.
Rode uma instância só: o banco é um arquivo local.
