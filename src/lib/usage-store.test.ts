import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { classifySearch, completeSearchUsage, parseUsageInput, readUsage, recordUsage, retainUsage, USAGE_MAX_EVENTS } from './usage-store';

afterEach(() => vi.unstubAllEnvs());
describe('private usage storage', () => {
  it('persists only server-provided IPs through updates and retains legacy events', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'waiwai-usage-ip-'));
    vi.stubEnv('USAGE_DATA_DIR', directory);
    vi.stubEnv('ADMIN_PASSWORD', 'test-admin');
    vi.stubEnv('ADMIN_PANEL_ENABLED', 'false');
    try {
      await recordUsage({ kind: 'search', term: '旧记录' });
      const id = await recordUsage({ kind: 'search', term: '新记录' }, '198.51.100.20');
      await completeSearchUsage(id, 0, 0, 1);
      const events = await readUsage();
      expect(events.find(e => e.id === id)).toMatchObject({ ip: '198.51.100.20', status: 'empty' });
      expect(events.find(e => e.kind === 'search' && e.term === '旧记录')).not.toHaveProperty('ip');
      expect(parseUsageInput({ kind: 'search', term: '伪造', ip: '192.0.2.99' })).not.toHaveProperty('ip');
      await recordUsage({ kind: 'view', title: '测试', source: '源', episode: 1 }, 'not-an-ip');
      expect((await readUsage()).find(e => e.kind === 'view')).not.toHaveProperty('ip');
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
  it('distinguishes missing resources from failed upstream searches', () => {
    expect(classifySearch(0, 0, 8)).toBe('empty');
    expect(classifySearch(0, 2, 8)).toBe('incomplete');
    expect(classifySearch(0, 8, 8)).toBe('failed');
    expect(classifySearch(10, 2, 8)).toBe('found');
  });
  it('keeps only permitted fields and rejects invalid playback records', () => {
    expect(parseUsageInput({ kind: 'search', term: ' 青春共体 ', ip: 'secret', userAgent: 'secret' })).toEqual({ kind: 'search', term: '青春共体' });
    expect(parseUsageInput({ kind: 'view', title: '电影', source: '魔都资源', episode: 1, url: 'https://secret' })).toEqual({ kind: 'view', title: '电影', source: '魔都资源', episode: 1 });
    for (const episode of [0, -1, 1.5, '2', 10001]) expect(parseUsageInput({ kind: 'view', title: '电影', episode })).toBeNull();
  });
  it('drops expired and future records and caps retained entries', () => {
    const now = Date.now();
    const current = { kind: 'search' as const, term: '电影', at: now };
    expect(retainUsage([{ ...current, at: now - 31 * 86400_000 }, current, { ...current, at: now + 1000 }], now)).toEqual([current]);
    expect(retainUsage(Array.from({ length: 5010 }, () => current), now)).toHaveLength(USAGE_MAX_EVENTS);
  });
  it('serializes concurrent writes and survives reading persisted data', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'waiwai-usage-'));
    vi.stubEnv('USAGE_DATA_DIR', directory);
    vi.stubEnv('ADMIN_PASSWORD', 'test-admin');
    try {
      await Promise.all(Array.from({ length: 20 }, (_, i) => recordUsage({ kind: 'search', term: `电影${i}` })));
      expect(await readUsage()).toHaveLength(20);
      const saved = JSON.parse(await readFile(path.join(directory, 'usage.json'), 'utf8'));
      expect(saved.map((e: { term: string }) => e.term)).toEqual(Array.from({ length: 20 }, (_, i) => `电影${i}`));
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
  it('updates an empty search without adding a duplicate, preserving its identity and legacy records', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'waiwai-usage-'));
    vi.stubEnv('USAGE_DATA_DIR', directory);
    vi.stubEnv('ADMIN_PASSWORD', 'test-admin');
    vi.stubEnv('ADMIN_PANEL_ENABLED', 'false');
    try {
      await recordUsage({ kind: 'search', term: '旧记录' });
      const id = await recordUsage({ kind: 'search', term: '未收录电影', status: 'pending' });
      await completeSearchUsage(id, 0, 0, 8);
      const events = await readUsage();
      expect(events).toHaveLength(2);
      expect(events.find(e => e.id === id)).toMatchObject({ term: '未收录电影', status: 'empty', resultCount: 0, failedSources: 0, sourceCount: 8 });
      expect(events.some(e => e.kind === 'search' && e.term === '旧记录')).toBe(true);
      vi.stubEnv('ADMIN_PANEL_ENABLED', 'true');
      expect(await recordUsage({ kind: 'search', term: '管理进程不写数据' })).toBeUndefined();
      expect(await readUsage()).toHaveLength(2);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
