import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { adminPanelEnabled } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';
export function generateMetadata(): Metadata {
  return { title: adminPanelEnabled() ? '站长统计' : '页面不存在', robots: { index: false, follow: false } };
}
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!adminPanelEnabled()) notFound();
  return children;
}
