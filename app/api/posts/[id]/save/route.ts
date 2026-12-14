import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { toggleSavePost } from "@/lib/services/posts";
type Ctx = { params: Promise<{ id: string }> };
export async function POST(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await toggleSavePost(s, id)); }
  catch (e) { return fail(e); }
}
