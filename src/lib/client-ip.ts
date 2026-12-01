import { isIP } from 'node:net';

export function normalizeClientIp(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 64) return;
  const ip = value.trim().toLowerCase();
  if (!isIP(ip) || ip.includes('%')) return;
  return ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4 ? ip.slice(7) : ip;
}

/** ngrok appends the observed client to XFF. Only enable with a loopback-only upstream. */
export function requestClientIp(request: Request): string | undefined {
  if (process.env.USAGE_TRUST_PROXY !== 'ngrok') return;
  const forwarded = request.headers.get('x-forwarded-for');
  if (!forwarded || forwarded.length > 4096) return;
  return normalizeClientIp(forwarded.slice(forwarded.lastIndexOf(',') + 1));
}
