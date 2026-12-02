import { adminPanelEnabled, adminUnavailable, isAdmin, privateJson } from '@/lib/admin-auth';
import { readUsage, USAGE_MAX_EVENTS, USAGE_RETENTION_DAYS } from '@/lib/usage-store';

export const runtime = 'nodejs';
export async function GET(req: Request) {
  if (!adminPanelEnabled(req)) return adminUnavailable();
  if (!isAdmin(req)) return privateJson({ error: '请先使用站长密码登录' }, 401);
  try {
    return privateJson({ events: await readUsage(), retentionDays: USAGE_RETENTION_DAYS, maxEvents: USAGE_MAX_EVENTS });
  } catch {
    return privateJson({ error: '统计数据暂时无法读取，请稍后重试' }, 500);
  }
}
