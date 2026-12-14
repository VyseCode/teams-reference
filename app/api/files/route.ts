import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { clampLimit } from "@/lib/pagination";
import { createFile, listFiles } from "@/lib/services/files";
export async function GET(req: Request) {
  try { const s = await requireUser(); const url = new URL(req.url);
    return ok(await listFiles(s, { channelId: url.searchParams.get("channelId"), teamId: url.searchParams.get("teamId"), limit: clampLimit(url.searchParams.get("limit"), 50, 100) })); }
  catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  try { const s = await requireUser(); const body = await req.json().catch(() => ({})); return ok(await createFile(s, body), 201); }
  catch (e) { return fail(e); }
}
