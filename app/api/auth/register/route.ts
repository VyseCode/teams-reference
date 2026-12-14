import { fail, ok } from "@/lib/errors";
import { registerUser } from "@/lib/services/users";
export async function POST(req: Request) {
  try { const body = await req.json().catch(() => ({})); const r = await registerUser(body); return ok(r.user, 201); }
  catch (e) { return fail(e); }
}
