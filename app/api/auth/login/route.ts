import { fail, ok } from "@/lib/errors";
import { loginUser } from "@/lib/services/users";
export async function POST(req: Request) {
  try { const body = await req.json().catch(() => ({})); const r = await loginUser(body); return ok(r.user); }
  catch (e) { return fail(e); }
}
