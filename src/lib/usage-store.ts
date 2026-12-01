import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { normalizeClientIp } from './client-ip';

export type SearchStatus = 'pending' | 'found' | 'empty' | 'incomplete' | 'failed';
export type UsageInput =
  | { kind: 'search'; term: string; status?: SearchStatus; resultCount?: number; failedSources?: number; sourceCount?: number }
  | { kind: 'view'; title: string; source: string; episode: number };
export type UsageEvent = UsageInput & { at: number; id?: string; ip?: string };
export const USAGE_RETENTION_DAYS = 30;
export const USAGE_MAX_EVENTS = 5000;

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '';
}

/** Client payloads cannot supply IPs. Never retain full request headers or URLs. */
export function parseUsageInput(value: unknown): UsageInput | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  if (input.kind === 'search') {
    const term = text(input.term, 100);
    if (!term) return null;
    const event: UsageInput = { kind: 'search', term };
    if (['pending', 'found', 'empty', 'incomplete', 'failed'].includes(String(input.status))) event.status = input.status as SearchStatus;
    for (const key of ['resultCount', 'failedSources', 'sourceCount'] as const) {
      const count = input[key];
      if (typeof count === 'number' && Number.isInteger(count) && count >= 0 && count <= 100000) event[key] = count;
    }
    return event;
  }
  if (input.kind === 'view') {
    const title = text(input.title, 160);
    const source = text(input.source, 80) || '直连视频';
    const episode = input.episode;
    if (!title || typeof episode !== 'number' || !Number.isInteger(episode) || episode < 1 || episode > 10000) return null;
    return { kind: 'view', title, source, episode };
  }
  return null;
}

export function retainUsage(events: UsageEvent[], now = Date.now()): UsageEvent[] {
  const cutoff = now - USAGE_RETENTION_DAYS * 86400_000;
  return events.filter(event => Number.isFinite(event.at) && event.at >= cutoff && event.at <= now)
    .slice(-USAGE_MAX_EVENTS);
}

// A single queue across Next route bundles prevents overlapping read/modify/write operations.
const shared = globalThis as typeof globalThis & { waiwaiUsageQueue?: Promise<unknown> };
function serial<T>(task: () => Promise<T>): Promise<T> {
  const next = (shared.waiwaiUsageQueue ?? Promise.resolve()).then(task, task);
  shared.waiwaiUsageQueue = next.catch(() => undefined);
  return next;
}

async function load(file: string): Promise<UsageEvent[]> {
  let content: string;
  try { content = await readFile(file, 'utf8'); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const data: unknown = JSON.parse(content);
  if (!Array.isArray(data)) throw new Error('Invalid usage storage');
  return data.flatMap(value => {
    const input = parseUsageInput(value);
    const id = typeof value?.id === 'string' && /^[a-f0-9-]{36}$/.test(value.id) ? value.id : undefined;
    const ip = normalizeClientIp(value?.ip);
    return input && typeof value.at === 'number' ? [{ ...input, at: value.at, ...(id ? { id } : {}), ...(ip ? { ip } : {}) }] : [];
  });
}

async function save(file: string, events: UsageEvent[]): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(events), { encoding: 'utf8', mode: 0o600 });
  await rename(temporary, file);
}

export async function recordUsage(input: UsageInput, clientIp?: string): Promise<string | undefined> {
  const directory = process.env.USAGE_DATA_DIR;
  if (!directory || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PANEL_ENABLED === 'true') return;
  const clean = parseUsageInput(input);
  const ip = normalizeClientIp(clientIp);
  if (!clean) return;
  return serial(async () => {
    const file = path.join(directory, 'usage.json');
    const id = randomUUID();
    const events = retainUsage([...(await load(file)), { ...clean, at: Date.now(), id, ...(ip ? { ip } : {}) }]);
    await save(file, events);
    return id;
  });
}

export function classifySearch(resultCount: number, failedSources: number, sourceCount: number): SearchStatus {
  if (resultCount > 0) return 'found';
  if (failedSources >= sourceCount) return 'failed';
  return failedSources > 0 ? 'incomplete' : 'empty';
}

/** Update the original attempt, including empty results and cache hits; never add a second search. */
export async function completeSearchUsage(id: string | undefined, resultCount: number, failedSources: number, sourceCount: number): Promise<void> {
  const directory = process.env.USAGE_DATA_DIR;
  if (!id || !directory || process.env.ADMIN_PANEL_ENABLED === 'true') return;
  await serial(async () => {
    const file = path.join(directory, 'usage.json');
    const events = retainUsage(await load(file));
    const event = events.find(item => item.id === id);
    if (!event || event.kind !== 'search') return;
    Object.assign(event, { status: classifySearch(resultCount, failedSources, sourceCount), resultCount, failedSources, sourceCount });
    await save(file, events);
  });
}

export async function readUsage(): Promise<UsageEvent[]> {
  const directory = process.env.USAGE_DATA_DIR;
  if (!directory) return [];
  return serial(async () => {
    const file = path.join(directory, 'usage.json');
    // Admin is a separate, read-only process. Only the public writer prunes the file.
    return retainUsage(await load(file)).slice().reverse();
  });
}
