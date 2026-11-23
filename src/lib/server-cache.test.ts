import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServerCache } from './server-cache';

afterEach(() => vi.useRealTimers());
describe('bounded server cache', () => {
  it('expires entries and does not extend TTL on reads', () => {
    vi.useFakeTimers();
    const cache = new ServerCache();
    cache.set('a', { item: 1 }, 1000);
    vi.advanceTimersByTime(900);
    expect(cache.get('a')).toEqual({ item: 1 });
    vi.advanceTimersByTime(100);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.bytes).toBe(0);
  });
  it('evicts the least recently used entry rather than clearing every entry', () => {
    const cache = new ServerCache(3);
    for (const key of ['a', 'b', 'c']) cache.set(key, key, 10000);
    expect(cache.get('a')).toBe('a');
    cache.set('d', 'd', 10000);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe('a');
    expect(cache.get('c')).toBe('c');
    expect(cache.size).toBe(3);
  });
  it('honors the payload budget and ignores entries too large to fit', () => {
    const cache = new ServerCache(500, 250);
    cache.set('a', 'x'.repeat(50), 1000);
    cache.set('b', 'x'.repeat(50), 1000);
    cache.set('c', 'x'.repeat(50), 1000);
    expect(cache.bytes).toBeLessThanOrEqual(250);
    expect(cache.size).toBe(2);
    cache.set('huge', 'x'.repeat(1000), 1000);
    expect(cache.get('huge')).toBeUndefined();
    expect(cache.get('c')).toBeDefined();
  });
  it('reclaims expired entries before evicting a live entry and accounts for replacements', () => {
    vi.useFakeTimers();
    const cache = new ServerCache(2);
    cache.set('live', 'live', 10000);
    cache.set('expired', 'old', 1000);
    vi.advanceTimersByTime(1001);
    cache.set('new', 'new', 10000);
    expect(cache.get('live')).toBe('live');
    expect(cache.get('expired')).toBeUndefined();
    cache.set('new', 'n', 10000);
    expect(cache.size).toBe(2);
    cache.set('new', 'n', 0);
    expect(cache.size).toBe(1);
  });
});
