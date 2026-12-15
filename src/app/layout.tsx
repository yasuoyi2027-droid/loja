import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = { title: 'AchadinhoShow' };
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
