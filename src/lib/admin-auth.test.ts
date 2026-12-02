import { afterEach, expect, it, vi } from 'vitest';
import { ADMIN_COOKIE, checkAdminPassword, isAdmin, signAdminSession, verifyAdminSession } from './admin-auth';
import { signSession } from './auth';
import { GET } from '@/app/api/admin/usage/route';
import * as remote from '@/app/[adminAccess]/api/admin/[action]/route';

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
it('serves a private remote path with separate login, scoped secure cookies and no viewer access', async () => {
  const segment = `manage-${'a'.repeat(32)}`;
  vi.stubEnv('ADMIN_PANEL_ENABLED', 'false');
  vi.stubEnv('ADMIN_ACCESS_PATH', segment);
  vi.stubEnv('ADMIN_PASSWORD', 'remote-test-admin');
  vi.stubEnv('PASSWORD', 'remote-test-viewer');
  vi.stubEnv('USAGE_DATA_DIR', '');
  const context = (action: string, adminAccess = segment) => ({ params: Promise.resolve({ adminAccess, action }) });
  const url = `https://site.test/${segment}/api/admin`;
  expect((await remote.GET(new Request(`${url}/usage`), context('usage'))).status).toBe(401);
  expect((await remote.GET(new Request(`${url}/usage`, { headers: { cookie: `ltv_session=${signSession().token}` } }), context('usage'))).status).toBe(401);
  expect((await remote.GET(new Request('https://site.test/guess/api/admin/usage'), context('usage', 'guess'))).status).toBe(404);
  const login = (password: string) => new Request(`${url}/session`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
  expect((await remote.POST(login('remote-test-viewer'), context('session'))).status).toBe(401);
  const res = await remote.POST(login('remote-test-admin'), context('session'));
  expect(res.status).toBe(200);
  expect(res.headers.get('set-cookie')).toContain(`Path=/${segment}/api/admin`);
  expect(res.headers.get('set-cookie')).toMatch(/HttpOnly/i);
  expect(res.headers.get('set-cookie')).toMatch(/Secure/i);
  const cookie = res.headers.get('set-cookie')!.split(';')[0];
  const usage = await remote.GET(new Request(`${url}/usage`, { headers: { cookie } }), context('usage'));
  expect(usage.status).toBe(200);
  expect(usage.headers.get('cache-control')).toContain('no-store');
  expect(await usage.json()).toHaveProperty('events');
  const logout = await remote.DELETE(new Request(`${url}/session`, { method: 'DELETE' }), context('session'));
  expect(logout.headers.get('set-cookie')).toContain('Max-Age=0');
  expect(logout.headers.get('set-cookie')).toContain(`Path=/${segment}/api/admin`);
  expect((await GET(new Request('https://site.test/api/admin/usage', { headers: { cookie } }))).status).toBe(404);
});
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
