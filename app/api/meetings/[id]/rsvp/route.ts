import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { rsvpMeeting } from "@/lib/services/meetings";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await rsvpMeeting(s, id, body)); }
  catch (e) { return fail(e); }
}
