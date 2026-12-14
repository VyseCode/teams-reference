import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { createTeam, listMyTeams } from "@/lib/services/teams";
export async function GET() {
  try { const s = await requireUser(); return ok(await listMyTeams(s)); }
  catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  try { const s = await requireUser(); const body = await req.json().catch(() => ({})); return ok(await createTeam(s, body), 201); }
  catch (e) { return fail(e); }
}
