import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { updateChannel } from "@/lib/services/teams";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await updateChannel(s, id, body)); }
  catch (e) { return fail(e); }
}
