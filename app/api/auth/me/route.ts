import { getSessionUser } from "@/lib/auth";
import { ok } from "@/lib/errors";
import { getMe } from "@/lib/services/users";
export async function GET() {
  const s = await getSessionUser();
  if (!s) return ok({ user: null });
  const user = await getMe(s);
  return ok({ user });
}
