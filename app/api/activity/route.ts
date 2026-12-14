import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { clampLimit } from "@/lib/pagination";
import { listActivity, unreadCount } from "@/lib/services/activity";
export async function GET(req: Request) {
  try { const s = await requireUser(); const url = new URL(req.url);
    const items = await listActivity(s, { teamId: url.searchParams.get("teamId"), limit: clampLimit(url.searchParams.get("limit"), 50, 100) });
    const unread = await unreadCount(s);
    return ok({ items, unread }); }
  catch (e) { return fail(e); }
}
