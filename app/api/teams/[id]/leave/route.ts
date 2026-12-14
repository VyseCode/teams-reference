import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { leaveTeam } from "@/lib/services/teams";
type Ctx = { params: Promise<{ id: string }> };
export async function POST(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await leaveTeam(s, id)); }
  catch (e) { return fail(e); }
}
