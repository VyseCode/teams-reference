import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { deletePost, updatePost } from "@/lib/services/posts";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await updatePost(s, id, body)); }
  catch (e) { return fail(e); }
}
export async function DELETE(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await deletePost(s, id)); }
  catch (e) { return fail(e); }
}
