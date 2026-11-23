import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '歪歪TV · 好故事，慢慢看',
    short_name: '歪歪TV',
    description: '你的私人放映厅，好故事值得慢慢看。',
    start_url: '/',
    display: 'standalone',
    background_color: '#151419',
    theme_color: '#151419',
    icons: [
      {
        src: '/icons/icon-192.png?v=yy2',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png?v=yy2',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
