import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { changePassword, updateProfile } from "@/lib/services/users";
export async function PATCH(req: Request) {
  try { const s = await requireUser(); const body = await req.json().catch(() => ({})); return ok(await updateProfile(s, body)); }
  catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  try { const s = await requireUser(); const body = await req.json().catch(() => ({})); return ok(await changePassword(s, body)); }
  catch (e) { return fail(e); }
}
