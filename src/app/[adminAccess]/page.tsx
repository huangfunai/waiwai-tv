import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { adminAccessAllowed } from '@/lib/admin-auth';
import AdminPanel from '@/components/admin-panel';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '私人空间', robots: { index: false, follow: false, nosnippet: true }, referrer: 'no-referrer' };
export default async function RemoteAdminPage({ params }: { params: Promise<{ adminAccess: string }> }) {
  const { adminAccess } = await params;
  if (!adminAccessAllowed(adminAccess)) notFound();
  return <AdminPanel apiBase={`/${adminAccess}/api/admin`} remote />;
}
