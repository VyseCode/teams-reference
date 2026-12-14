import { clearSessionCookie } from "@/lib/auth";
import { ok } from "@/lib/errors";
export async function POST() { await clearSessionCookie(); return ok({ loggedOut: true }); }
