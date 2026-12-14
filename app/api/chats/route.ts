import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { createChat, listChats } from "@/lib/services/chats";
export async function GET() {
  try { const s = await requireUser(); return ok(await listChats(s)); }
  catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  try { const s = await requireUser(); const body = await req.json().catch(() => ({})); return ok(await createChat(s, body), 201); }
  catch (e) { return fail(e); }
}
