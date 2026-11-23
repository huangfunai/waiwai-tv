import { NextResponse } from 'next/server';
import { guardRequest } from '@/lib/api-guard';
import { getCatalogCategories, getCatalogPage } from '@/lib/catalog-service';
import type { SourceConfig } from '@/lib/types';

export const runtime = 'nodejs';
export async function GET(req: Request) {
  const guarded = guardRequest(req);
  if (guarded) return guarded;
  const params = new URL(req.url).searchParams;
  let source: SourceConfig;
  try {
    const raw = params.get('source') || '';
    if (raw.length > 4096) throw new Error();
    source = JSON.parse(raw);
    if (!source || typeof source.key !== 'string' || source.key.length > 128 || typeof source.name !== 'string' || source.name.length > 200 || typeof source.url !== 'string' || source.url.length > 2048 || !/^https?:\/\//.test(source.url)) throw new Error();
  } catch { return NextResponse.json({ error: '点播源配置无效' }, { status: 400 }); }
  const category = params.get('category');
  const rawPage = params.get('page') || '1';
  if ((category !== null && !/^\d{1,10}$/.test(category)) || !/^\d{1,5}$/.test(rawPage) || Number(rawPage) < 1 || Number(rawPage) > 10000) return NextResponse.json({ error: '分类或页码无效' }, { status: 400 });
  const filterAdult = params.get('filterAdult') !== 'false';
  try {
    const data = category ? await getCatalogPage(source, category, Number(rawPage), filterAdult) : { categories: await getCatalogCategories(source, filterAdult) };
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : '分类加载失败，请切换片源' }, { status: 502 });
  }
}
