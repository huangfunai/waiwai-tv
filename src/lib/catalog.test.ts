import { describe, expect, it } from 'vitest';
import { catalogSelection, categoryKind, categorySearchLink, visibleCategories } from './catalog';
import { parseCatalogCategories } from './catalog-service';

const categories = [
  { id: '7', parentId: '0', name: '电影' },
  { id: '14', parentId: '7', name: '恐怖片' },
  { id: '15', parentId: '7', name: '剧情片' },
  { id: '24', parentId: '7', name: '记录片' },
  { id: '8', parentId: '0', name: '连续剧' },
  { id: '29', parentId: '8', name: '欧美剧' },
  { id: '6', parentId: '0', name: '伦理片' },
  { id: '61', parentId: '6', name: '特别内容' },
];
describe('catalog categories', () => {
  it('maps categories by name instead of assuming that different sources share IDs', () => {
    expect(catalogSelection(categories, 'movie', '恐怖片').selected?.id).toBe('14');
    expect(catalogSelection([{ id: '10', parentId: '0', name: '恐怖电影' }], 'movie', '恐怖片').selected?.id).toBe('10');
    expect(catalogSelection(categories, 'movie', '科幻片').selected).toBeUndefined();
    expect(catalogSelection(categories, 'movie', 'all').selected?.id).toBe('7');
  });
  it('recognizes parent hierarchies and documentary aliases', () => {
    expect(categoryKind(categories[5], categories)).toBe('series');
    expect(categoryKind(categories[3], categories)).toBe('documentary');
    expect(catalogSelection(categories, 'documentary', 'all').selected?.name).toBe('记录片');
  });
  it('filters adult parents and descendants and handles cycles without looping', () => {
    expect(visibleCategories(categories, true).map(item => item.id)).not.toContain('61');
    expect(visibleCategories(categories, false)).toHaveLength(categories.length);
    expect(visibleCategories([{ id: '1', name: '电影', parentId: '2' }, { id: '2', name: '剧情片', parentId: '1' }], true)).toHaveLength(2);
  });
  it('routes exact genre searches without redirecting film titles that merely contain a genre word', () => {
    expect(categorySearchLink('恐怖片')).toContain('/browse?kind=movie');
    expect(categorySearchLink('恐怖')).toContain('genre=');
    expect(categorySearchLink('恐怖游轮')).toBeUndefined();
    expect(categorySearchLink('电视剧')).toBe('/browse?kind=series');
  });
  it('normalizes CMS categories and rejects invalid or duplicate identifiers', () => {
    expect(parseCatalogCategories({ class: [null, { type_id: 10, type_name: '恐怖片', type_pid: 1 }, { type_id: '10', type_name: '重复' }, { type_id: '../1', type_name: '非法' }] })).toEqual([{ id: '10', name: '恐怖片', parentId: '1' }]);
    expect(() => parseCatalogCategories({ list: [] })).toThrow('分类目录');
  });
});
