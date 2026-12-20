import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { drizzle as postgres } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";
import * as schema from "./schema";
import { seedDemo } from "./seed";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export async function openDatabase() {
  const testing = process.env.NODE_ENV === "test";
  const connectionString = !testing && process.env.DATABASE_URL;
  const migrationsFolder = join(process.cwd(), "drizzle");
  if (connectionString) {
    const pool = new Pool({ connectionString, max: 3 });
    const db = postgres(pool, { schema });
    return { db, migrate: () => migratePg(db, { migrationsFolder }), close: () => pool.end() };
  }
  if (!testing) await mkdir(".data", { recursive: true });
  // Resolve the embedded driver from its installation so its WASM and data
  // files stay next to the Node module even when route handlers are bundled.
  const nodeRequire = createRequire(join(process.cwd(), "package.json"));
  const { PGlite }: typeof import("@electric-sql/pglite") = nodeRequire("@electric-sql/pglite");
  const { drizzle: embedded }: typeof import("drizzle-orm/pglite") = nodeRequire("drizzle-orm/pglite");
  const client = new PGlite(testing ? "memory://" : ".data/pglite");
  const db = embedded(client, { schema });
  return { db, migrate: () => migrateLite(db, { migrationsFolder }), close: () => client.close() };
}

async function initialize() {
  const connection = await openDatabase();
  try {
    if (process.env.NODE_ENV !== "production") {
      await connection.migrate();
      const [existing] = await connection.db.select({ id: schema.organization.id }).from(schema.organization).limit(1);
      if (!existing) await connection.db.transaction(tx => seedDemo(tx));
    }
    return connection;
  } catch (cause) {
    await connection.close();
    throw cause;
  }
}

// One initialization promise across concurrent requests and development reloads.
const shared = globalThis as typeof globalThis & { portalDatabase?: ReturnType<typeof initialize> };

export async function database(): Promise<Database> {
  shared.portalDatabase ??= initialize();
  return (await shared.portalDatabase).db;
}

export async function closeDatabase() {
  const connection = await shared.portalDatabase;
  delete shared.portalDatabase;
  await connection?.close();
}
