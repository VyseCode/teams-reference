import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { removeTeamMember, setMemberRole } from "@/lib/services/teams";
type Ctx = { params: Promise<{ id: string; userId: string }> };
export async function PATCH(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id, userId } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await setMemberRole(s, id, userId, body)); }
  catch (e) { return fail(e); }
}
export async function DELETE(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id, userId } = await ctx.params; return ok(await removeTeamMember(s, id, userId)); }
  catch (e) { return fail(e); }
}
