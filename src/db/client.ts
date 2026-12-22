import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Kept on globalThis so hot reloads in development reuse one pool.
const cache = globalThis as unknown as { twiggyDb?: Db };

export function getDb(): Db {
  if (!cache.twiggyDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    cache.twiggyDb = drizzle(new Pool({ connectionString, max: 5 }), {
      schema,
    });
  }
  return cache.twiggyDb;
}
