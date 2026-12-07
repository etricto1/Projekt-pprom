import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema.js";

export type AppDb = PgDatabase<any, typeof schema>;

export interface DatabaseConnection {
  db: AppDb;
  driver: "postgres" | "pglite";
  migrate: () => Promise<void>;
  close: () => Promise<void>;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_MIGRATIONS_FOLDER = path.resolve(__dirname, "../../drizzle");

export async function createDatabaseConnection(options?: {
  databaseUrl?: string;
  pglitePath?: string;
  migrationsFolder?: string;
}): Promise<DatabaseConnection> {
  const migrationsFolder = options?.migrationsFolder ?? DEFAULT_MIGRATIONS_FOLDER;
  const databaseUrl = options?.databaseUrl ?? process.env.DATABASE_URL;
  const forcePglite = process.env.USE_PGLITE === "true" || Boolean(options?.pglitePath);

  if (databaseUrl && !forcePglite) {
    const pool = new Pool({ connectionString: databaseUrl });
    const db = drizzlePg(pool, { schema }) as unknown as AppDb;
    return {
      db,
      driver: "postgres",
      migrate: async () => {
        await migratePg(db as any, { migrationsFolder });
      },
      close: async () => {
        await pool.end();
      }
    };
  }

  const pglite = new PGlite(options?.pglitePath);
  await pglite.waitReady;
  const db = drizzlePglite(pglite, { schema }) as unknown as AppDb;
  return {
    db,
    driver: "pglite",
    migrate: async () => {
      await migratePglite(db as any, { migrationsFolder });
    },
    close: async () => {
      await pglite.close();
    }
  };
}
