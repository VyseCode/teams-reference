import { requireUser } from "@/lib/auth";
import { badRequest, fail, ok } from "@/lib/errors";
import { clampLimit } from "@/lib/pagination";
import { createApproval, listApprovals } from "@/lib/services/extras";
export async function GET(req: Request) {
  try { const s = await requireUser(); const url = new URL(req.url); const teamId = url.searchParams.get("teamId");
    if (!teamId) throw badRequest("teamId is required");
    return ok(await listApprovals(s, teamId, clampLimit(url.searchParams.get("limit"), 50, 100))); }
  catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  try { const s = await requireUser(); const body = await req.json().catch(() => ({})); return ok(await createApproval(s, body), 201); }
  catch (e) { return fail(e); }
}
