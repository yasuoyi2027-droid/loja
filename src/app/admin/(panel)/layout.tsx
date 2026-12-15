import '@fontsource-variable/inter';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { isAdmin } from '@/lib/auth';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata: Metadata = { title: 'Admin — AchadinhoShow', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

// Todas as telas do painel exigem sessão válida, verificada no servidor.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect('/admin/login');
  return <AdminShell>{children}</AdminShell>;
}
