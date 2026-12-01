import { afterEach, expect, it, vi } from 'vitest';
import { normalizeClientIp, requestClientIp } from './client-ip';

afterEach(() => vi.unstubAllEnvs());
const request = (value: string) => new Request('http://localhost', { headers: { 'x-forwarded-for': value, 'x-real-ip': '192.0.2.99' } });

it('does not trust forwarded headers without the explicit ngrok deployment setting', () => {
  vi.stubEnv('USAGE_TRUST_PROXY', '');
  expect(requestClientIp(request('192.0.2.1'))).toBeUndefined();
});
it('uses the address appended by ngrok, ignoring client-supplied prefixes', () => {
  vi.stubEnv('USAGE_TRUST_PROXY', 'ngrok');
  expect(requestClientIp(request('192.0.2.99, 198.51.100.20'))).toBe('198.51.100.20');
  expect(requestClientIp(request('garbage, 2001:db8::a'))).toBe('2001:db8::a');
  expect(requestClientIp(request('192.0.2.99, invalid'))).toBeUndefined();
  expect(requestClientIp(new Request('http://localhost'))).toBeUndefined();
});
it('normalizes mapped IPv4 and rejects ports, zones, URLs and malformed values', () => {
  expect(normalizeClientIp(' ::ffff:192.0.2.1 ')).toBe('192.0.2.1');
  expect(normalizeClientIp('2001:DB8::1')).toBe('2001:db8::1');
  for (const value of ['1.2.3.999', '192.0.2.1:80', 'fe80::1%eth0', 'https://192.0.2.1', '<script>', '', null]) expect(normalizeClientIp(value)).toBeUndefined();
});
