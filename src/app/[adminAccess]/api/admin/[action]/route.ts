import { adminAccessAllowed, adminUnavailable } from '@/lib/admin-auth';
import * as session from '@/app/api/admin/session/route';
import * as usage from '@/app/api/admin/usage/route';

export const runtime = 'nodejs';
type Context = { params: Promise<{ adminAccess: string; action: string }> };
async function dispatch(req: Request, context: Context) {
  const { adminAccess, action } = await context.params;
  if (!adminAccessAllowed(adminAccess)) return adminUnavailable();
  if (action === 'usage' && req.method === 'GET') return usage.GET(req);
  if (action === 'session') {
    if (req.method === 'GET') return session.GET(req);
    if (req.method === 'POST') return session.POST(req);
    if (req.method === 'DELETE') return session.DELETE(req);
  }
  return adminUnavailable();
}
export { dispatch as GET, dispatch as POST, dispatch as DELETE };
