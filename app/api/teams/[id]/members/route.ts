import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { addTeamMember, listTeamMembers } from "@/lib/services/teams";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; return ok(await listTeamMembers(s, id)); }
  catch (e) { return fail(e); }
}
export async function POST(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({})); return ok(await addTeamMember(s, id, body), 201); }
  catch (e) { return fail(e); }
}
