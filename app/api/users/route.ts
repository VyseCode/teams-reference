import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { clampLimit } from "@/lib/pagination";
import { listUsers } from "@/lib/services/users";
export async function GET(req: Request) {
  try { await requireUser(); const url = new URL(req.url); const users = await listUsers(clampLimit(url.searchParams.get("limit"), 100, 200)); return ok(users); }
  catch (e) { return fail(e); }
}
