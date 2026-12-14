import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { deleteMeeting, getMeeting, updateMeeting } from "@/lib/services/meetings";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await getMeeting(s, id)); }
  catch (e) { return fail(e); }
}
export async function PATCH(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await updateMeeting(s, id, body)); }
  catch (e) { return fail(e); }
}
export async function DELETE(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await deleteMeeting(s, id)); }
  catch (e) { return fail(e); }
}
