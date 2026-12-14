import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { deleteTab } from "@/lib/services/extras";
type Ctx = { params: Promise<{ id: string }> };
export async function DELETE(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await deleteTab(s, id)); }
  catch (e) { return fail(e); }
}
