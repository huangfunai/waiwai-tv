'use client';

import Link from 'next/link';
import { useAuth } from '@/components/auth';

export function SiteFooter() {
  const { version } = useAuth();
  return (
    <footer className="yy-footer">
      <div className="yy-footer-inner">
        <p title={version ? `版本 ${version}` : undefined}>歪歪TV <span className="mx-2 opacity-40">/</span> 好故事，慢慢看。</p>
        <nav aria-label="页脚导航" className="yy-footer-links">
          <Link href="/about">关于歪歪</Link>
          <a href="/custom-source.zip" download>定制源码</a>
          <a href="https://github.com/LibreSpark/LibreTV" target="_blank" rel="noopener noreferrer">基于 LibreTV · AGPL-3.0</a>
        </nav>
      </div>
    </footer>
  );
}