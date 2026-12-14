import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { clampLimit } from "@/lib/pagination";
import { listCalendar } from "@/lib/services/meetings";
export async function GET(req: Request) {
  try { const s = await requireUser(); const url = new URL(req.url);
    return ok(await listCalendar(s, { from: url.searchParams.get("from"), to: url.searchParams.get("to"), limit: clampLimit(url.searchParams.get("limit"), 100, 200) })); }
  catch (e) { return fail(e); }
}
