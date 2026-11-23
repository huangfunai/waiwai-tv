import { ADMIN_COOKIE, adminPanelEnabled, adminUnavailable, allowJsonPost, checkAdminPassword, isAdmin, privateJson, signAdminSession } from '@/lib/admin-auth';
import { checkRateLimit, clearRateLimit } from '@/lib/auth';

export const runtime = 'nodejs';
export async function GET(req: Request) {
  if (!adminPanelEnabled()) return adminUnavailable();
  return privateJson({ verified: isAdmin(req) });
}
export async function POST(req: Request) {
  if (!adminPanelEnabled()) return adminUnavailable();
  if (!process.env.ADMIN_PASSWORD) return privateJson({ error: '未配置站长密码' }, 503);
  if (!allowJsonPost(req)) return privateJson({ error: '请求格式错误' }, 403);
  const key = `admin:${req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'}`;
  if (!checkRateLimit(key)) return privateJson({ error: '尝试次数过多，请 10 分钟后重试' }, 429);
  let body;
  try { body = await req.json(); } catch { return privateJson({ error: '请求格式错误' }, 400); }
  if (typeof body?.password !== 'string' || body.password.length > 512 || !checkAdminPassword(body.password)) return privateJson({ error: '站长密码错误' }, 401);
  clearRateLimit(key);
  const res = privateJson({ verified: true });
  const secure = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https';
  res.cookies.set(ADMIN_COOKIE, signAdminSession(), { httpOnly: true, sameSite: 'strict', secure, maxAge: 8 * 3600, path: '/api/admin' });
  return res;
}
export async function DELETE(req: Request) {
  if (!adminPanelEnabled()) return adminUnavailable();
  if (req.headers.get('sec-fetch-site') === 'cross-site') return privateJson({ error: '请求来源无效' }, 403);
  const res = privateJson({ verified: false });
  res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, maxAge: 0, path: '/api/admin' });
  return res;
}
