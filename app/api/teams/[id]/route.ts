import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { getTeam, updateTeam } from "@/lib/services/teams";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await getTeam(s, id)); }
  catch (e) { return fail(e); }
}
export async function PATCH(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await updateTeam(s, id, body)); }
  catch (e) { return fail(e); }
}
