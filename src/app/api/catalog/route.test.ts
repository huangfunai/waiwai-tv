import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';
import { signSession } from '@/lib/auth';
import type { SourceConfig } from '@/lib/types';

beforeEach(() => vi.stubEnv('PASSWORD', 'catalog-viewer'));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const classes = [{ type_id: 1, type_name: '电影' }, { type_id: 10, type_pid: 1, type_name: '恐怖片' }, { type_id: 99, type_name: '伦理片' }, { type_id: 100, type_pid: 99, type_name: '特别内容' }];
function req(source: SourceConfig, category?: string, page = '1', authenticated = true) {
  const params = new URLSearchParams({ source: JSON.stringify(source), page });
  if (category !== undefined) params.set('category', category);
  return new Request(`http://localhost/api/catalog?${params}`, { headers: authenticated ? { cookie: `ltv_session=${signSession().token}` } : {} });
}
function mockCMS() {
  const mock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    return new Response(JSON.stringify(url.searchParams.get('ac') === 'list' ? { class: classes } : { pagecount: 2, total: 40, list: [{ vod_id: url.searchParams.get('pg') === '2' ? 2 : 1, vod_name: '分类测试电影', type_name: '恐怖片', vod_pic: 'https://example.com/poster.jpg' }] }));
  });
  vi.stubGlobal('fetch', mock); return mock;
}
const source = (name: string): SourceConfig => ({ key: 'test', name: '测试片源', url: `https://93.184.216.34/catalog-${name}` });
describe('catalog API', () => {
  it('loads cached categories, hides blocked descendants, and fetches the selected category and page', async () => {
    const upstream = mockCMS(); const selected = source('browse');
    const categories = await GET(req(selected));
    expect((await categories.json()).categories.map((item: { id: string }) => item.id)).toEqual(['1', '10']);
    const first = await GET(req(selected, '10'));
    expect(await first.json()).toMatchObject({ page: 1, pageCount: 2, total: 40, list: [{ vodId: '1', typeName: '恐怖片', sourceKey: 'test' }] });
    const repeated = await GET(req(selected, '10'));
    expect((await repeated.json()).list[0].vodId).toBe('1');
    expect(upstream).toHaveBeenCalledTimes(2);
    const second = await GET(req(selected, '10', '2'));
    expect((await second.json()).list[0].vodId).toBe('2');
    expect(new URL(String(upstream.mock.calls.at(-1)![0])).searchParams.get('t')).toBe('10');
  });
  it('rejects private upstreams, blocked categories, and invalid pagination', async () => {
    const upstream = mockCMS();
    expect((await GET(req({ ...source('private'), url: 'http://127.0.0.1/private' }))).status).toBe(502);
    expect(upstream).not.toHaveBeenCalled();
    expect((await GET(req(source('adult'), '100'))).status).toBe(502);
    expect((await GET(req(source('invalid'), '../1'))).status).toBe(400);
    expect((await GET(req(source('invalid'), '10', '0'))).status).toBe(400);
  });
  it('requires authentication even when categories have been cached', async () => {
    mockCMS(); const selected = source('auth');
    expect((await GET(req(selected))).status).toBe(200);
    expect((await GET(req(selected, undefined, '1', false))).status).toBe(401);
  });
});
