import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'AchadinhoShow',
  // loja só para clientes convidados: nenhuma página deve aparecer em buscadores (também vai no cabeçalho, em next.config.mjs)
  robots: { index: false, follow: false, noarchive: true, nosnippet: true, noimageindex: true },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#EE4D2D',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
