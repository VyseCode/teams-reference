import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { updateProfile } from "@/lib/services/users";
export async function PATCH(req: Request) {
  try { const s = await requireUser(); const body = await req.json().catch(() => ({})); return ok(await updateProfile(s, body)); }
  catch (e) { return fail(e); }
}
