import { cmsRequestHeaders, filterAdultResults, isAdultContent, parseSearchList } from './cms-parser';
import { visibleCategories } from './catalog';
import { fetchUpstream, getCache, setCache } from './fetch-utils';
import { checkUpstreamAllowed } from './ssrf';
import type { CatalogCategory, CatalogPage, SourceConfig } from './types';

const inflight = new Map<string, Promise<unknown>>();
async function cached<T>(key: string, ttl: number | ((value: T) => number), load: () => Promise<T>): Promise<T> {
  const hit = getCache<T>(key);
  if (hit !== undefined) return hit;
  const active = inflight.get(key);
  if (active) return active as Promise<T>;
  const task = load().then(value => { setCache(key, value, typeof ttl === 'function' ? ttl(value) : ttl); return value; })
    .finally(() => { if (inflight.get(key) === task) inflight.delete(key); });
  if (inflight.size < 100) inflight.set(key, task);
  return task;
}

export function parseCatalogCategories(data: unknown): CatalogCategory[] {
  const classes = (data as { class?: unknown })?.class;
  if (!Array.isArray(classes)) throw new Error('该片源未提供可用的分类目录，请切换片源');
  const seen = new Set<string>();
  return classes.slice(0, 500).flatMap(value => {
    if (!value || typeof value !== 'object') return [];
    const item = value as Record<string, unknown>;
    const id = String(item.type_id ?? '');
    const name = typeof item.type_name === 'string' ? item.type_name.trim().slice(0, 100) : '';
    if (!/^\d{1,10}$/.test(id) || !name || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name, parentId: String(item.type_pid ?? '0') }];
  });
}

async function requestSource(source: SourceConfig, action: string, params: Record<string, string> = {}) {
  const verdict = await checkUpstreamAllowed(source.url);
  if (!verdict.ok) throw new Error(verdict.reason);
  const target = new URL(source.url.replace(/\/+$/, ''));
  target.searchParams.set('ac', action);
  for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
  const res = await fetchUpstream(target.href, { headers: cmsRequestHeaders(), timeoutMs: 8000 });
  if (!res.ok) throw new Error(`片源请求失败（HTTP ${res.status}），请切换片源或重试`);
  return res.json();
}

export async function getCatalogCategories(source: SourceConfig, filterAdult: boolean): Promise<CatalogCategory[]> {
  const categories = await cached(`catalog-types:${source.url}`, 10 * 60_000, async () => parseCatalogCategories(await requestSource(source, 'list')));
  if (filterAdult && source.isAdult) return [];
  return visibleCategories(categories, filterAdult);
}

export async function getCatalogPage(source: SourceConfig, category: string, page: number, filterAdult: boolean): Promise<CatalogPage> {
  const categories = await getCatalogCategories(source, filterAdult);
  const selected = categories.find(item => item.id === category);
  if (!selected || (filterAdult && isAdultContent(selected.name))) throw new Error('该分类不可用，请重新选择类型');
  const key = `catalog-page:${JSON.stringify([source, category, page, filterAdult])}`;
  return cached(key, result => result.list.length ? 120_000 : 20_000, async () => {
    const data = await requestSource(source, 'videolist', { t: category, pg: String(page) });
    const list = filterAdultResults(parseSearchList(data, source), filterAdult);
    const pageCount = Math.min(10000, Math.max(1, parseInt(String(data.pagecount ?? '1'), 10) || 1));
    const total = Math.max(0, parseInt(String(data.total ?? list.length), 10) || 0);
    return { list, page, pageCount, total };
  });
}
