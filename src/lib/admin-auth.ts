import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

export const ADMIN_COOKIE = 'waiwai_admin_session';
export function adminAccessAllowed(segment: string): boolean {
  const configured = process.env.ADMIN_ACCESS_PATH;
  return Boolean(process.env.ADMIN_PASSWORD && configured && /^manage-[a-f0-9]{32}$/.test(configured) && segment === configured);
}
export function adminPanelEnabled(req?: Request): boolean {
  if (process.env.ADMIN_PANEL_ENABLED === 'true') return true;
  if (!req) return false;
  const parts = new URL(req.url).pathname.split('/');
  return adminAccessAllowed(parts[1]) && parts[2] === 'api' && parts[3] === 'admin';
}
export function adminCookiePath(req: Request): string {
  const segment = new URL(req.url).pathname.split('/')[1];
  return adminAccessAllowed(segment) ? `/${segment}/api/admin` : '/api/admin';
}
export function adminUnavailable() { return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } }); }
const TTL = 8 * 60 * 60 * 1000;
const digest = (value: string) => crypto.createHash('sha256').update(value).digest();
const signature = (payload: string) => crypto.createHmac('sha256', process.env.ADMIN_PASSWORD || '').update(`waiwai-admin:${payload}`).digest('hex');

export function checkAdminPassword(input: string): boolean {
  const password = process.env.ADMIN_PASSWORD;
  return Boolean(password) && crypto.timingSafeEqual(digest(input), digest(password!));
}

export function signAdminSession(): string {
  const expires = String(Date.now() + TTL);
  return `${expires}.${signature(expires)}`;
}

export function verifyAdminSession(token: string): boolean {
  if (!process.env.ADMIN_PASSWORD) return false;
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(token);
  if (!match || Number(match[1]) <= Date.now() || Number(match[1]) > Date.now() + TTL) return false;
  return crypto.timingSafeEqual(Buffer.from(match[2]), Buffer.from(signature(match[1])));
}

export function isAdmin(req: Request): boolean {
  const token = req.headers.get('cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith(`${ADMIN_COOKIE}=`))?.slice(ADMIN_COOKIE.length + 1);
  return token ? verifyAdminSession(token) : false;
}

export function privateJson(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie', 'X-Robots-Tag': 'noindex, nofollow' } });
}

export function allowJsonPost(req: Request): boolean {
  return req.headers.get('sec-fetch-site') !== 'cross-site' && (req.headers.get('content-type') || '').startsWith('application/json');
}
