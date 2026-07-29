import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

import * as schema from "./schema";

const globalForDatabase = globalThis as unknown as {
  homeworkPool?: pg.Pool;
};

export const pool =
  globalForDatabase.homeworkPool ??
  new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDatabase.homeworkPool = pool;
}

export const db = drizzle(pool, { schema });

export * from "drizzle-orm";
export * from "./schema";
