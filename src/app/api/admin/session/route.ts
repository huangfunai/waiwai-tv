import { ADMIN_COOKIE, adminCookiePath, adminPanelEnabled, adminUnavailable, allowJsonPost, checkAdminPassword, isAdmin, privateJson, signAdminSession } from '@/lib/admin-auth';
import { requestClientIp } from '@/lib/client-ip';
import { checkRateLimit, clearRateLimit } from '@/lib/auth';

export const runtime = 'nodejs';
export async function GET(req: Request) {
  if (!adminPanelEnabled(req)) return adminUnavailable();
  return privateJson({ verified: isAdmin(req) });
}
export async function POST(req: Request) {
  if (!adminPanelEnabled(req)) return adminUnavailable();
  if (!process.env.ADMIN_PASSWORD) return privateJson({ error: '未配置站长密码' }, 503);
  if (!allowJsonPost(req)) return privateJson({ error: '请求格式错误' }, 403);
  const key = `admin:${requestClientIp(req) || 'shared'}`;
  if (!checkRateLimit(key)) return privateJson({ error: '尝试次数过多，请 10 分钟后重试' }, 429);
  let body;
  try { body = await req.json(); } catch { return privateJson({ error: '请求格式错误' }, 400); }
  if (typeof body?.password !== 'string' || body.password.length > 512 || !checkAdminPassword(body.password)) return privateJson({ error: '站长密码错误' }, 401);
  clearRateLimit(key);
  const res = privateJson({ verified: true });
  const secure = new URL(req.url).protocol === 'https:' || req.headers.get('x-forwarded-proto')?.split(',').at(-1)?.trim() === 'https';
  res.cookies.set(ADMIN_COOKIE, signAdminSession(), { httpOnly: true, sameSite: 'strict', secure, maxAge: 8 * 3600, path: adminCookiePath(req) });
  return res;
}
export async function DELETE(req: Request) {
  if (!adminPanelEnabled(req)) return adminUnavailable();
  if (req.headers.get('sec-fetch-site') === 'cross-site') return privateJson({ error: '请求来源无效' }, 403);
  const res = privateJson({ verified: false });
  res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, maxAge: 0, path: adminCookiePath(req) });
  return res;
}
