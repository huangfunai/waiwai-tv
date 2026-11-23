import { isAdultContent } from './cms-parser';
import type { CatalogCategory } from './types';

export const CATALOG_KINDS = [
  { key: 'movie', label: '电影' }, { key: 'series', label: '电视剧' },
  { key: 'anime', label: '动漫' }, { key: 'show', label: '综艺' }, { key: 'documentary', label: '纪录片' },
] as const;
export type CatalogKind = typeof CATALOG_KINDS[number]['key'];
export const GENRE_SHORTCUTS = ['恐怖片', '喜剧片', '动作片', '科幻片', '爱情片', '悬疑片'] as const;

export function normalizeCategory(name: string): string {
  return name.trim().replace(/记录/g, '纪录').replace(/(?:电影|片)$/, '');
}

export function categorySearchLink(query: string): string | undefined {
  const normalized = normalizeCategory(query);
  const genre = [...GENRE_SHORTCUTS, '剧情片', '战争片', '惊悚片', '犯罪片', '奇幻片', '灾难片'].find(name => normalizeCategory(name) === normalized);
  if (genre) return `/browse?kind=movie&genre=${encodeURIComponent(genre)}`;
  const kind = CATALOG_KINDS.find(item => item.label === query || (query === '连续剧' && item.key === 'series'));
  return kind ? `/browse?kind=${kind.key}` : undefined;
}

function ancestry(category: CatalogCategory, categories: CatalogCategory[]): CatalogCategory[] {
  const result = [category];
  const seen = new Set([category.id]);
  let current = category;
  while (result.length < 20) {
    const parent = categories.find(item => item.id === current.parentId);
    if (!parent || seen.has(parent.id)) break;
    result.push(parent); seen.add(parent.id); current = parent;
  }
  return result;
}

export function visibleCategories(categories: CatalogCategory[], filterAdult: boolean): CatalogCategory[] {
  return filterAdult ? categories.filter(category => !ancestry(category, categories).some(item => isAdultContent(item.name))) : categories;
}

export function categoryKind(category: CatalogCategory, categories: CatalogCategory[]): CatalogKind | undefined {
  if (/纪录|记录/.test(category.name)) return 'documentary';
  const root = ancestry(category, categories).at(-1)!;
  const name = root.name;
  if (/^(电影|影片)$/.test(name)) return 'movie';
  if (/电视剧|连续剧|剧集/.test(name)) return 'series';
  if (/动漫|动画/.test(name)) return 'anime';
  if (/综艺/.test(name)) return 'show';
  if (/剧/.test(category.name)) return 'series';
  if (/动漫|动画/.test(category.name)) return 'anime';
  if (/综艺/.test(category.name)) return 'show';
  if (/电影|片$/.test(category.name)) return 'movie';
  return undefined;
}

export function catalogSelection(categories: CatalogCategory[], kind: CatalogKind, genre: string) {
  const options = categories.filter(category => categoryKind(category, categories) === kind);
  const rootPatterns: Record<CatalogKind, RegExp> = { movie: /^(电影|影片)$/, series: /^(电视剧|连续剧|剧集)$/, anime: /^(动漫|动画)$/, show: /^综艺$/, documentary: /^(纪录片|记录片)$/ };
  const root = options.find(item => rootPatterns[kind].test(item.name));
  const selected = !genre || genre === 'all' ? root ?? options[0] : options.find(item => normalizeCategory(item.name) === normalizeCategory(genre));
  return { options: options.filter(item => item.id !== root?.id), root, selected };
}
