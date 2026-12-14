import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { leaveMeeting } from "@/lib/services/meetings";
type Ctx = { params: Promise<{ id: string }> };
export async function POST(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await leaveMeeting(s, id)); }
  catch (e) { return fail(e); }
}
