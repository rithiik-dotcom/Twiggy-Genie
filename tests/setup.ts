import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, vi } from "vitest";
import * as schema from "@/db/schema";

// Real Postgres running in-process, so tests need no database server.
const db = drizzle(new PGlite(), { schema });

vi.mock("@/db/client", () => ({ getDb: () => db }));

beforeAll(() => migrate(db, { migrationsFolder: "./drizzle" }));
