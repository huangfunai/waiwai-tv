'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Header } from '@/components/header';
import { SiteFooter } from '@/components/site-footer';
import { DetailModal } from '@/components/detail-modal';
import { AggregatedCard, aggregateResults } from '@/components/video-card';
import { EmptyState, LoadingState } from '@/components/states';
import { useAuth } from '@/components/auth';
import { CATALOG_KINDS, catalogSelection, type CatalogKind } from '@/lib/catalog';
import { api } from '@/lib/client-api';
import { isInDisabledSubscription, resolveSource, useAppStore } from '@/lib/store';
import type { SearchResultItem } from '@/lib/types';
import { cn, validateSourceUrl } from '@/lib/utils';

export default function BrowsePage() { return <Suspense><BrowseContent /></Suspense>; }

function BrowseContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { verified, checked, openLogin } = useAuth();
  const customAPIs = useAppStore(s => s.customAPIs);
  const envSources = useAppStore(s => s.envSources);
  const selectedKeys = useAppStore(s => s.selectedKeys);
  const subscriptions = useAppStore(s => s.subscriptions);
  const filterAdult = useAppStore(s => s.yellowFilter);
  const [detail, setDetail] = useState<SearchResultItem | null>(null);
  const kind: CatalogKind = CATALOG_KINDS.find(item => item.key === params.get('kind'))?.key ?? 'movie';
  const genre = (params.get('genre') || 'all').slice(0, 100);
  const page = Math.min(10000, Math.max(1, parseInt(params.get('page') || '1', 10) || 1));

  const sources = useMemo(() => {
    const seen = new Set<string>();
    return selectedKeys.map(key => resolveSource({ customAPIs, envSources }, key)).filter(source => {
      if (!source || seen.has(source.key) || !validateSourceUrl(source.url) || (filterAdult && source.isAdult) || isInDisabledSubscription({ subscriptions }, source.key)) return false;
      seen.add(source.key); return true;
    });
  }, [selectedKeys, customAPIs, envSources, filterAdult, subscriptions]);
  const source = sources.find(item => item?.key === params.get('source')) ?? sources[0];
  const categoriesQuery = useQuery({
    queryKey: ['catalog-categories', source, filterAdult],
    queryFn: ({ signal }) => api.catalogCategories(source!, filterAdult, signal),
    enabled: verified && Boolean(source), staleTime: 600_000,
  });
  const selection = useMemo(() => catalogSelection(categoriesQuery.data?.categories ?? [], kind, genre), [categoriesQuery.data, kind, genre]);
  const videosQuery = useQuery({
    queryKey: ['catalog-page', source, selection.selected?.id, page, filterAdult],
    queryFn: ({ signal }) => api.catalogPage(source!, selection.selected!.id, page, filterAdult, signal),
    enabled: verified && Boolean(source && selection.selected), staleTime: 120_000,
  });
  const groups = useMemo(() => aggregateResults(videosQuery.data?.list ?? []), [videosQuery.data]);
  const update = (values: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(values)) next.set(key, value);
    if (!('page' in values)) next.delete('page');
    router.push(`/browse?${next}`, { scroll: false });
  };
  const kindLabel = CATALOG_KINDS.find(item => item.key === kind)!.label;
  const loading = categoriesQuery.isFetching || videosQuery.isFetching;
  const error = categoriesQuery.error || videosQuery.error;

  return (
    <div className="min-h-screen flex flex-col">
      <Header showSearch />
      <main className="flex-1 max-w-6xl w-full mx-auto px-5 py-8 sm:py-10">
        <div className="mb-7"><p className="yy-eyebrow mb-3">FIND YOUR MOOD</p><h1 className="text-3xl font-semibold tracking-tight text-content">今天，想看哪一种？</h1><p className="text-sm text-muted mt-3">按类型找片，挑一部合心情的。支持切换片源，继续发现更多。</p></div>
        <section aria-label="影片筛选" className="rounded-3xl border border-line bg-surface p-4 sm:p-6 mb-7 space-y-5">
          <div className="flex flex-wrap items-center gap-2" aria-label="内容类型">{CATALOG_KINDS.map(item => <button key={item.key} type="button" aria-pressed={kind === item.key} className={kind === item.key ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => update({ kind: item.key, genre: 'all' })}>{item.label}</button>)}</div>
          <div className="flex flex-wrap gap-3 items-center border-t border-line pt-4"><label htmlFor="browse-source" className="text-sm text-muted">片源</label><select id="browse-source" className="input max-w-full min-w-40" value={source?.key ?? ''} onChange={event => update({ source: event.target.value })} disabled={!sources.length}>{sources.length === 0 && <option value="">请先选择片源</option>}{sources.map(item => item && <option key={item.key} value={item.key}>{item.name}</option>)}</select><span className="text-xs text-faint">各片源分类和片库略有不同</span></div>
          {categoriesQuery.data && <div className="flex flex-wrap gap-2 border-t border-line pt-4" aria-label="影片类型">
            {selection.root && <button type="button" aria-pressed={selection.selected?.id === selection.root.id} className={cn('chip text-xs', selection.selected?.id === selection.root.id ? 'bg-accent text-on-accent' : 'bg-chip text-muted')} onClick={() => update({ genre: 'all' })}>全部{kindLabel}</button>}
            {selection.options.map(item => <button type="button" key={item.id} aria-pressed={selection.selected?.id === item.id} className={cn('chip text-xs', selection.selected?.id === item.id ? 'bg-accent text-on-accent' : 'bg-chip text-muted')} onClick={() => update({ genre: item.name })}>{item.name}</button>)}
            {selection.options.length === 0 && !selection.root && <p className="text-sm text-muted">此片源没有提供{kindLabel}分类，请切换片源或内容类型。</p>}
          </div>}
        </section>

        {!verified ? <EmptyState title={checked ? '登录后按分类找片' : '正在准备片源'} description="使用网站观看密码登录后，即可浏览片库。" action={checked ? <button className="btn-primary btn-sm" onClick={openLogin}>登录观看</button> : undefined} /> : !source ? <EmptyState title="还没有可用片源" description="请在右上角设置中添加或勾选点播源。" /> : error ? <EmptyState title="暂时无法加载这个片源" description={error.message} action={<button className="btn-ghost btn-sm" onClick={() => void (categoriesQuery.error ? categoriesQuery.refetch() : videosQuery.refetch())}>重新加载</button>} /> : categoriesQuery.isPending ? <LoadingState label="正在读取分类…" /> : !selection.selected ? <EmptyState title={genre !== 'all' ? `该片源未提供“${genre}”分类` : '此类型暂无分类'} description="试试上方其他类型，或切换一个片源。" /> : <section aria-label="分类影片" aria-busy={loading}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4"><h2 className="text-base text-content font-medium">{selection.selected.name}<span className="text-xs text-faint font-normal ml-3">{source.name}{videosQuery.data && ` · 第 ${page} / ${videosQuery.data.pageCount} 页`}</span></h2><span className="text-xs text-muted">{loading ? '正在加载…' : `本页 ${groups.length} 部`}</span></div>
          {videosQuery.isPending ? <LoadingState label="正在寻找影片…" /> : groups.length > 0 ? <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start">{groups.map(group => <AggregatedCard key={group.key} group={group} sources={source ? [source] : []} onOpen={setDetail} />)}</div> : <EmptyState title="这一页没有可显示的影片" description="可以切换类型、片源，或浏览其他页。" />}
          {videosQuery.data && <nav aria-label="分类翻页" className="flex justify-center items-center gap-3 mt-7"><button className="btn-ghost btn-sm" disabled={page <= 1 || loading} onClick={() => update({ page: String(page - 1) })}>上一页</button><span className="text-xs text-muted tabular-nums">{page} / {videosQuery.data.pageCount}</span><button className="btn-ghost btn-sm" disabled={page >= videosQuery.data.pageCount || loading} onClick={() => update({ page: String(page + 1) })}>下一页</button></nav>}
        </section>}
      </main>
      <SiteFooter /><DetailModal item={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
