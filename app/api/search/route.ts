import { requireUser } from "@/lib/auth";
import { badRequest, fail, ok } from "@/lib/errors";
import { searchAll } from "@/lib/services/search";
export async function GET(req: Request) {
  try { const s = await requireUser(); const url = new URL(req.url); const q = (url.searchParams.get("q") ?? "").trim();
    if (q.length < 2) throw badRequest("Search query needs at least 2 characters");
    return ok(await searchAll(s, q)); }
  catch (e) { return fail(e); }
}
