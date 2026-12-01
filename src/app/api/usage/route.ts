import { guardRequest } from '@/lib/api-guard';
import { allowJsonPost, privateJson } from '@/lib/admin-auth';
import { parseUsageInput, recordUsage } from '@/lib/usage-store';
import { requestClientIp } from '@/lib/client-ip';

export const runtime = 'nodejs';
export async function POST(req: Request) {
  const guarded = guardRequest(req);
  if (guarded) return guarded;
  if (!allowJsonPost(req)) return privateJson({ error: '请求来源无效' }, 403);
  if (Number(req.headers.get('content-length')) > 2048) return privateJson({ error: '请求过大' }, 413);
  let body;
  try { body = await req.json(); } catch { return privateJson({ error: '请求格式错误' }, 400); }
  const event = parseUsageInput(body);
  if (!event || event.kind !== 'view') return privateJson({ error: '观看记录无效' }, 400);
  try { await recordUsage(event, requestClientIp(req)); } catch { return privateJson({ error: '记录暂时不可用' }, 503); }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
