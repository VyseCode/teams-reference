import { requireUser } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { clampLimit } from "@/lib/pagination";
import { createPost, listChannelPosts } from "@/lib/services/posts";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const url = new URL(req.url);
    return ok(await listChannelPosts(s, id, { cursor: url.searchParams.get("cursor"), limit: clampLimit(url.searchParams.get("limit"), 30, 100) })); }
  catch (e) { return fail(e); }
}
export async function POST(req: Request, ctx: Ctx) {
  try { const s = await requireUser(); const { id } = await ctx.params; const body = await req.json().catch(() => ({}));
    return ok(await createPost(s, id, body, req.headers.get("x-client-mutation-id") ?? undefined), 201); }
  catch (e) { return fail(e); }
}
