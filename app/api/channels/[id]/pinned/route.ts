import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { getPinnedPosts } from "@/lib/services/posts";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await getPinnedPosts(s, id)); }
  catch (e) { return fail(e); }
}
