import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (m = "Validation failed", d?: unknown) => new ApiError(400, "bad_request", m, d);
export const unauthorized = (m = "Authentication required") => new ApiError(401, "unauthorized", m);
export const forbidden = (m = "Forbidden") => new ApiError(403, "forbidden", m);
export const notFound = (m = "Not found") => new ApiError(404, "not_found", m);
export const conflict = (m = "Conflict") => new ApiError(409, "conflict", m);
export const gone = (m = "Gone") => new ApiError(410, "gone", m);

export function fail(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { ok: false, error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } },
      { status: err.status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "bad_request",
          message: "Validation failed",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("E11000") || msg.includes("duplicate key")) {
    return NextResponse.json({ ok: false, error: { code: "conflict", message: "Resource already exists" } }, { status: 409 });
  }
  if (msg.includes("Cast to ObjectId failed")) {
    return NextResponse.json({ ok: false, error: { code: "bad_request", message: "Invalid id" } }, { status: 400 });
  }
  console.error("[api] unhandled", err);
  const isConn = /connect|ECONNREFUSED|MongoNetworkError|topology/i.test(msg);
  return NextResponse.json(
    { ok: false, error: { code: isConn ? "unavailable" : "internal", message: isConn ? "Database unavailable" : "Internal server error" } },
    { status: isConn ? 503 : 500, headers: { "Cache-Control": "private, no-store" } },
  );
}

export const errorResponse = fail;

export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  return NextResponse.json(
    { ok: true, data, ...(meta ? { meta } : {}) },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}
