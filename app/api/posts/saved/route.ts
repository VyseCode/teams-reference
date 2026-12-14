import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { listSavedPosts } from "@/lib/services/posts";
export async function GET() {
  try { const s = await requireUser(); return ok(await listSavedPosts(s)); }
  catch (e) { return fail(e); }
}
