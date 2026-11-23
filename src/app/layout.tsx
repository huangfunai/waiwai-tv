import type { Metadata, Viewport } from 'next';
import './globals.css';
import './brand.css';
import { Providers } from '@/components/providers';

export const metadata: Metadata = {
  title: {
    default: '歪歪TV · 好故事，慢慢看',
    template: '%s · 歪歪TV',
  },
  description:
    '歪歪TV，你的私人放映厅。搜索电影、电视剧和动漫，在柔和简洁的界面里找到下一部好故事。',
  manifest: '/manifest.webmanifest',
  // 图标与门户站（LibreTV-portal）同一套：同一张 artwork 导出的多尺寸 + 根目录 favicon.ico 兜底。
  // 只声明单张 512 时，抓取端只能拿大图缩放，小尺寸下易糊、看起来「没填满」。
  icons: {
    icon: [
      { url: '/brand-mark.svg?v=yy2', type: 'image/svg+xml' },
      { url: '/favicon.ico?v=yy2', sizes: '48x48' },
      { url: '/icons/icon-96.png?v=yy2', sizes: '96x96', type: 'image/png' },
      { url: '/icons/icon-192.png?v=yy2', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png?v=yy2', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png?v=yy2', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#151419',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        {/* 首屏前同步主题，避免亮暗闪烁 */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('libretv-theme')||'dark';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})()",
          }}
        />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
