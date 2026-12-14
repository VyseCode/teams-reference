import { connectDB } from "@/lib/db";
import { ok, fail } from "@/lib/errors";
export async function GET() {
  try { await connectDB(); return ok({ status: "ok", db: "connected" }); }
  catch { return Response.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "Database unavailable" } }, { status: 503 }); }
}
