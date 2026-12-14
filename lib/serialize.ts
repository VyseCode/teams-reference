export function serialize<T>(doc: T): Record<string, unknown> {
  if (doc && typeof (doc as { toJSON?: unknown }).toJSON === "function") return (doc as unknown as { toJSON: () => Record<string, unknown> }).toJSON();
  return doc as Record<string, unknown>;
}
export function iso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return new Date(String(v)).toISOString();
}
