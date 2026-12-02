'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { SearchStatus, UsageEvent } from '@/lib/usage-store';

const formatDate = (at: number) => new Date(at).toLocaleString('zh-CN', { hour12: false });
const searchLabels: Record<SearchStatus, string> = { pending: '搜索中 / 结果未记录', found: '有结果', empty: '暂无资源', incomplete: '无结果，部分片源失败', failed: '片源全部失败，待重试' };

export default function AdminPanel({ apiBase = '/api/admin', remote = false }: { apiBase?: string; remote?: boolean }) {
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [events, setEvents] = useState<UsageEvent[]>([]);
  const [tab, setTab] = useState<'search' | 'view' | 'empty'>('search');
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(50);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/usage`, { cache: 'no-store', signal });
      if (res.status === 401) { setAuthorized(false); setEvents([]); return; }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '读取失败');
      setAuthorized(true);
      setEvents(data.events);
    } catch (err) {
      if (!signal?.aborted) setError(err instanceof Error ? err.message : '网络连接失败');
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [apiBase]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '登录失败');
      setPassword('');
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : '登录失败'); }
    finally { setLoading(false); }
  };

  const logout = async () => {
    try {
      const res = await fetch(`${apiBase}/session`, { method: 'DELETE' });
      if (!res.ok) throw new Error('退出失败，请重试');
      setAuthorized(false); setEvents([]); setError('');
    } catch { setError('退出失败，请检查网络后重试'); }
  };

  const counts = useMemo(() => {
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    return { search: events.filter(e => e.kind === 'search').length, view: events.filter(e => e.kind === 'view').length, today: events.filter(e => e.at >= midnight.getTime()).length, empty: events.filter(e => e.kind === 'search' && e.status === 'empty').length };
  }, [events]);
  const filtered = useMemo(() => events.filter(event => (tab === 'empty' ? event.kind === 'search' && event.status === 'empty' : event.kind === tab) && `${event.kind === 'search' ? event.term : `${event.title} ${event.source}`} ${event.ip ?? ''}`.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase())), [events, tab, filter]);

  return (
    <main className="min-h-screen max-w-5xl mx-auto px-5 py-8 sm:py-14">
      <div className="flex items-center gap-3 mb-10">
        <Image src="/brand-mark.svg" width={44} height={44} alt="歪歪TV" />
        <div><p className="text-content font-semibold text-lg">歪歪TV</p><p className="text-xs text-muted">站长的私人书签</p></div>
        <Link href={remote ? '/' : 'http://localhost:8899/'} className="ml-auto btn-ghost btn-sm">返回网站</Link>
      </div>

      <div className="flex flex-wrap items-start gap-4 mb-7">
        <div className="flex-1"><h1 className="text-3xl font-semibold text-content tracking-tight">站长统计</h1><p className="text-sm text-muted mt-3 leading-relaxed">{remote ? '私人入口 · 独立密码保护' : '本机管理 · 独立密码保护'}</p></div>
        {authorized && <div className="flex gap-2"><button className="btn-ghost btn-sm" disabled={loading} onClick={() => void refresh()}>刷新</button><button className="btn-ghost btn-sm" onClick={() => void logout()}>退出</button></div>}
      </div>
      {error && <p role="alert" className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-content mb-5">{error}</p>}

      {!authorized ? (
        <form onSubmit={login} className="max-w-md rounded-3xl border border-line bg-surface p-7 sm:p-9 space-y-5">
          <div><h2 className="font-medium text-content">仅供站长访问</h2><p className="text-sm text-muted mt-2 leading-relaxed">请输入独立的站长密码。网站观看密码不能查看统计。</p></div>
          <div><label htmlFor="admin-password" className="block text-sm text-content mb-2">站长密码</label><input id="admin-password" type="password" autoComplete="current-password" required maxLength={512} value={password} onChange={e => setPassword(e.target.value)} className="w-full rounded-xl border border-line bg-canvas px-4 py-3 text-content focus:outline-none focus:ring-2 focus:ring-accent" /></div>
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? '正在连接…' : '进入统计'}</button>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5 mb-7">
            {[['搜索次数', counts.search], ['起播次数', counts.view], ['无结果搜索', counts.empty], ['今日操作', counts.today]].map(([label, count]) => <div key={label} className="rounded-2xl border border-line bg-surface px-4 py-5 sm:p-6"><p className="text-xs sm:text-sm text-muted">{label}</p><p className="text-2xl sm:text-3xl font-semibold text-content mt-3 tabular-nums">{count}</p></div>)}
          </div>
          <section className="rounded-3xl border border-line bg-surface overflow-hidden" aria-label="使用记录">
            <div className="flex flex-wrap gap-3 items-center px-5 py-4 border-b border-line">
              <div className="flex flex-wrap gap-2" aria-label="记录类型">{(['search', 'view', 'empty'] as const).map(kind => <button key={kind} aria-pressed={tab === kind} onClick={() => { setTab(kind); setLimit(50); }} className={tab === kind ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>{kind === 'search' ? '最近搜索' : kind === 'view' ? '最近观看' : '无结果'}</button>)}</div>
              <input aria-label="筛选记录" type="search" placeholder="筛选关键词、影片、片源或 IP" value={filter} onChange={e => { setFilter(e.target.value); setLimit(50); }} className="w-full sm:w-60 sm:ml-auto rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-content focus:outline-none focus:ring-2 focus:ring-accent" />
            </div>
            {filtered.length === 0 ? <p className="text-muted text-sm text-center px-5 py-16">{filter ? '没有匹配的记录' : '还没有记录，更新后的新操作会显示在这里。'}</p> : <ul className="divide-y divide-line">{filtered.slice(0, limit).map((event, index) => <li key={event.id || `${event.at}:${index}`} className="px-5 py-4 flex flex-wrap items-center gap-2 sm:gap-5"><div className="flex-1 min-w-0"><p className="text-sm font-medium text-content break-words">{event.kind === 'search' ? event.term : event.title}</p>{event.kind === 'view' ? <p className="text-xs text-muted mt-1.5 break-words">第 {event.episode} 集 · {event.source}</p> : <p className="text-xs text-muted mt-1.5">{event.status ? searchLabels[event.status] : '旧记录，结果未知'}{event.resultCount !== undefined && ` · ${event.resultCount} 条结果`}{event.failedSources ? ` · ${event.failedSources}/${event.sourceCount} 个片源失败` : ''}</p>}<p className="text-xs text-muted mt-1.5 break-all font-mono">IP：{event.ip || '未记录'}</p></div><time dateTime={new Date(event.at).toISOString()} className="text-xs text-faint tabular-nums">{formatDate(event.at)}</time></li>)}</ul>}
            {filtered.length > limit && <div className="p-4 text-center"><button className="btn-ghost btn-sm" onClick={() => setLimit(n => n + 50)}>加载更多（还有 {filtered.length - limit} 条）</button></div>}
          </section>
          <p className="mt-4 text-xs text-muted leading-relaxed">“暂无资源”表示本次选中的片源均搜索成功，但没有匹配结果；部分或全部片源失败会单独标记，不放入“无结果”清单。可据此收集补片线索，片名拼写和片源选择也会影响结果。</p>
          <p className="mt-5 text-xs text-faint leading-relaxed">IP 为网络出口地址，可能由多人共用或随网络变化，不能据此确定具体个人。旧记录没有 IP；最多保留 30 天或最近 5000 条；观看按每次打开页面后实际起播的剧集计数，暂停和缓冲不会重复计数。统计内容仅在站长登录后提供，请勿分享私人入口或站长密码。</p>
        </>
      )}
    </main>
  );
}
