import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { deleteMessage, editMessage } from "@/lib/services/chats";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await editMessage(s, id, body)); }
  catch (e) { return fail(e); }
}
export async function DELETE(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await deleteMessage(s, id)); }
  catch (e) { return fail(e); }
}
