import { afterEach, expect, it, vi } from 'vitest';
import { ADMIN_COOKIE, checkAdminPassword, isAdmin, signAdminSession, verifyAdminSession } from './admin-auth';
import { signSession } from './auth';
import { GET } from '@/app/api/admin/usage/route';

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
it('requires a separate administrator credential and rejects forged or expired cookies', () => {
  vi.stubEnv('ADMIN_PASSWORD', 'admin-private');
  vi.stubEnv('PASSWORD', 'viewer-password');
  expect(checkAdminPassword('viewer-password')).toBe(false);
  expect(checkAdminPassword('admin-private')).toBe(true);
  const token = signAdminSession();
  expect(verifyAdminSession(token)).toBe(true);
  expect(verifyAdminSession(signSession().token)).toBe(false);
  expect(verifyAdminSession(token.slice(0, -1) + 'x')).toBe(false);
  expect(isAdmin(new Request('http://localhost', { headers: { cookie: `${ADMIN_COOKIE}=${token}` } }))).toBe(true);
  vi.useFakeTimers(); vi.setSystemTime(Date.now() + 9 * 3600_000);
  expect(verifyAdminSession(token)).toBe(false);
});
it('never returns usage data to anonymous users or a viewer session', async () => {
  vi.stubEnv('ADMIN_PANEL_ENABLED', 'true');
  vi.stubEnv('ADMIN_PASSWORD', 'admin-private');
  for (const cookie of ['', `ltv_session=${signSession().token}`, `${ADMIN_COOKIE}=${signSession().token}`]) {
    const res = await GET(new Request('http://localhost/api/admin/usage', { headers: { cookie } }));
    expect(res.status).toBe(401);
    expect(await res.json()).not.toHaveProperty('events');
    expect(res.headers.get('cache-control')).toContain('no-store');
  }
});
it('returns 404 on the public process even for a valid administrator cookie', async () => {
  vi.stubEnv('ADMIN_PASSWORD', 'admin-private');
  vi.stubEnv('ADMIN_PANEL_ENABLED', 'false');
  const req = new Request('http://localhost/api/admin/usage', { headers: { cookie: `${ADMIN_COOKIE}=${signAdminSession()}` } });
  expect((await GET(req)).status).toBe(404);
  const session = await import('@/app/api/admin/session/route');
  expect((await session.GET(req)).status).toBe(404);
  expect((await session.POST(req)).status).toBe(404);
  expect((await session.DELETE(req)).status).toBe(404);
});
