const DEV = process.env.NODE_ENV !== 'production';

const common = [
  // fora do Google e dos outros buscadores, na loja e na transportadora. Não criar robots.txt bloqueando tudo:
  // sem poder abrir a página, o buscador não lê este aviso e ainda pode listar o endereço.
  { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet, noimageindex' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(DEV ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]),
];

// O painel só carrega código da própria loja: nenhum script de fora roda onde estão os dados dos clientes.
const adminCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DEV ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self'${DEV ? ' ws:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ['better-sqlite3', 'sharp'],
  // as fotos já saem otimizadas; sem isto o servidor aceitaria processar imagens de qualquer site
  images: { unoptimized: true },
  async headers() {
    return [
      { source: '/:path*', headers: common },
      { source: '/admin/:path*', headers: [{ key: 'Content-Security-Policy', value: adminCsp }, { key: 'Cache-Control', value: 'no-store' }] },
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    ];
  },
};
export default nextConfig;
