import { z } from "zod";
import fs from "node:fs";
import path from "node:path";

const schema = z.object({
  MONGODB_URI: z.string().min(10),
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().int().default(4021),
});

function loadDotEnvLocal(): void {
  try {
    const file = path.join(process.cwd(), ".env.local");
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
    }
  } catch { /* Next.js already loads .env.local in server context */ }
}

let cached: z.infer<typeof schema> | null = null;
export function env(): z.infer<typeof schema> {
  if (cached) return cached;
  loadDotEnvLocal();
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid env: ${parsed.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }
  cached = parsed.data;
  return cached;
}
