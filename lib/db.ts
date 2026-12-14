import mongoose from "mongoose";
import { env } from "./env";

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const globalCache = globalThis as unknown as { __teamspaceMongoose?: Cache };
const cache: Cache = globalCache.__teamspaceMongoose ?? { conn: null, promise: null };
globalCache.__teamspaceMongoose = cache;

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    cache.promise = mongoose.connect(env().MONGODB_URI, { bufferCommands: false, maxPoolSize: 20 });
  }
  try {
    cache.conn = await cache.promise;
  } catch (e) {
    cache.promise = null;
    throw e;
  }
  return cache.conn;
}

export function dbName(): string {
  return mongoose.connection.db?.databaseName ?? new URL(env().MONGODB_URI).pathname.replace(/^\//, "");
}
