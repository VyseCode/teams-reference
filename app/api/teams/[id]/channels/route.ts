import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { createChannel } from "@/lib/services/teams";
type Ctx = { params: Promise<{ id: string }> };
export async function POST(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await createChannel(s, id, body), 201); }
  catch (e) { return fail(e); }
}
