import { asc, desc, eq } from "drizzle-orm";
import { warehouses } from "../db/schema.js";
import type { WarehouseDto } from "../domain/types.js";
import type { DbOrTx } from "./types.js";

export class WarehouseRepository {
  constructor(private readonly db: DbOrTx) {}

  async findAll(tx: DbOrTx = this.db): Promise<WarehouseDto[]> {
    const rows = await tx
      .select()
      .from(warehouses)
      .orderBy(desc(warehouses.isPrimary), asc(warehouses.id));
    return rows.map((w) => ({
      id: w.id,
      code: w.code,
      name: w.name,
      location: w.location,
      isPrimary: w.isPrimary
    }));
  }

  async findById(id: number, tx: DbOrTx = this.db): Promise<WarehouseDto | null> {
    const [w] = await tx.select().from(warehouses).where(eq(warehouses.id, id));
    if (!w) return null;
    return {
      id: w.id,
      code: w.code,
      name: w.name,
      location: w.location,
      isPrimary: w.isPrimary
    };
  }
}
