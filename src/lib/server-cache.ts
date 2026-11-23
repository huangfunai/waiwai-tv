/** Small process-local LRU cache. Budgets cover serialized payload estimates, not total JS heap. */
export class ServerCache {
  private entries = new Map<string, { value: unknown; expiresAt: number; bytes: number }>();
  private usedBytes = 0;

  constructor(private maxEntries = 500, private maxBytes = 24 * 1024 * 1024) {}

  get size(): number { return this.entries.size; }
  get bytes(): number { return this.usedBytes; }

  private remove(key: string): void {
    const previous = this.entries.get(key);
    if (previous) this.usedBytes -= previous.bytes;
    this.entries.delete(key);
  }

  get<T>(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) { this.remove(key); return undefined; }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value as T;
  }

  set(key: string, value: unknown, ttlMs: number): void {
    this.remove(key);
    if (!(ttlMs > 0) || !Number.isFinite(ttlMs)) return;
    let encoded: string | undefined;
    try { encoded = JSON.stringify(value); } catch { return; }
    if (encoded === undefined) return;
    const bytes = Buffer.byteLength(encoded, 'utf8') + Buffer.byteLength(key, 'utf8') + 64;
    if (bytes > this.maxBytes || this.maxEntries < 1) return;
    // Remove expired entries before evicting reusable ones; runs only under pressure.
    if (this.entries.size >= this.maxEntries || this.usedBytes + bytes > this.maxBytes) {
      const now = Date.now();
      for (const [name, entry] of this.entries) if (now >= entry.expiresAt) this.remove(name);
    }
    while (this.entries.size >= this.maxEntries || this.usedBytes + bytes > this.maxBytes) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.remove(oldest);
    }
    this.entries.set(key, { value, expiresAt: Date.now() + ttlMs, bytes });
    this.usedBytes += bytes;
  }
}
