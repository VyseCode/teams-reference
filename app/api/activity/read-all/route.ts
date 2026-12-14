import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { markAllRead } from "@/lib/services/activity";
export async function POST() {
  try { const s = await requireUser(); return ok(await markAllRead(s)); }
  catch (e) { return fail(e); }
}
