import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { deleteFile } from "@/lib/services/files";
type Ctx = { params: Promise<{ id: string }> };
export async function DELETE(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await deleteFile(s, id)); }
  catch (e) { return fail(e); }
}
