import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { deleteShift } from "@/lib/services/extras";
type Ctx = { params: Promise<{ id: string }> };
export async function DELETE(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await deleteShift(s, id)); }
  catch (e) { return fail(e); }
}
