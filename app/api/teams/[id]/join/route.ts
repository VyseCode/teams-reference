import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { joinTeam } from "@/lib/services/teams";
type Ctx = { params: Promise<{ id: string }> };
export async function POST(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await joinTeam(s, id)); }
  catch (e) { return fail(e); }
}
