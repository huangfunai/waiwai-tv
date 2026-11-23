import type { Metadata } from 'next';
export const metadata: Metadata = { title: '分类找片', description: '按恐怖、喜剧、动作等类型浏览影片，切换片源，发现合心情的好故事。' };
export default function BrowseLayout({ children }: { children: React.ReactNode }) { return children; }
