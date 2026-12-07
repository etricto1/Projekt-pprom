import type { AppDb } from "../db/client.js";

export type DbOrTx = AppDb;

export async function runInTransaction<T>(
  db: AppDb,
  fn: (tx: DbOrTx) => Promise<T>
): Promise<T> {
  return db.transaction(async (tx) => fn(tx as unknown as DbOrTx));
}
