import { and, asc, desc, eq } from "drizzle-orm";
import {
  orders,
  products,
  stockLevels,
  stockMovements,
  stockTransfers,
  warehouses
} from "../db/schema.js";
import type { MovementType, StockMovementDto } from "../domain/types.js";
import type { DbOrTx } from "./types.js";

export interface StockLevelRow {
  id: number;
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  isPrimary: boolean;
  productId: number;
  quantity: number;
  reservedQuantity: number;
}

export interface NewMovementInput {
  productId: number;
  warehouseId: number;
  movementType: MovementType;
  deltaQuantity: number;
  deltaReserved: number;
  quantityAfter: number;
  reservedAfter: number;
  orderId?: number | null;
  transferId?: number | null;
  reason: string;
}

export class StockRepository {
  constructor(private readonly db: DbOrTx) {}

  async getOrCreateLevelForUpdate(
    warehouseId: number,
    productId: number,
    tx: DbOrTx = this.db
  ): Promise<StockLevelRow> {
    const existing = await tx
      .select({
        id: stockLevels.id,
        warehouseId: stockLevels.warehouseId,
        warehouseCode: warehouses.code,
        warehouseName: warehouses.name,
        isPrimary: warehouses.isPrimary,
        productId: stockLevels.productId,
        quantity: stockLevels.quantity,
        reservedQuantity: stockLevels.reservedQuantity
      })
      .from(stockLevels)
      .innerJoin(warehouses, eq(warehouses.id, stockLevels.warehouseId))
      .where(and(eq(stockLevels.warehouseId, warehouseId), eq(stockLevels.productId, productId)))
      .for("update");

    if (existing[0]) {
      return existing[0];
    }

    await tx
      .insert(stockLevels)
      .values({ warehouseId, productId, quantity: 0, reservedQuantity: 0 })
      .onConflictDoNothing();

    const [created] = await tx
      .select({
        id: stockLevels.id,
        warehouseId: stockLevels.warehouseId,
        warehouseCode: warehouses.code,
        warehouseName: warehouses.name,
        isPrimary: warehouses.isPrimary,
        productId: stockLevels.productId,
        quantity: stockLevels.quantity,
        reservedQuantity: stockLevels.reservedQuantity
      })
      .from(stockLevels)
      .innerJoin(warehouses, eq(warehouses.id, stockLevels.warehouseId))
      .where(and(eq(stockLevels.warehouseId, warehouseId), eq(stockLevels.productId, productId)))
      .for("update");

    return created;
  }

  async getLevelsByProductForUpdate(productId: number, tx: DbOrTx = this.db): Promise<StockLevelRow[]> {
    return tx
      .select({
        id: stockLevels.id,
        warehouseId: stockLevels.warehouseId,
        warehouseCode: warehouses.code,
        warehouseName: warehouses.name,
        isPrimary: warehouses.isPrimary,
        productId: stockLevels.productId,
        quantity: stockLevels.quantity,
        reservedQuantity: stockLevels.reservedQuantity
      })
      .from(stockLevels)
      .innerJoin(warehouses, eq(warehouses.id, stockLevels.warehouseId))
      .where(eq(stockLevels.productId, productId))
      .orderBy(desc(warehouses.isPrimary), asc(warehouses.id))
      .for("update");
  }

  async updateLevel(
    warehouseId: number,
    productId: number,
    quantity: number,
    reservedQuantity: number,
    tx: DbOrTx = this.db
  ): Promise<void> {
    await tx
      .update(stockLevels)
      .set({ quantity, reservedQuantity, updatedAt: new Date() })
      .where(and(eq(stockLevels.warehouseId, warehouseId), eq(stockLevels.productId, productId)));
  }

  async createTransfer(
    data: {
      fromWarehouseId: number;
      toWarehouseId: number;
      productId: number;
      quantity: number;
      note: string;
    },
    tx: DbOrTx = this.db
  ): Promise<{ id: number; createdAt: Date }> {
    const [row] = await tx.insert(stockTransfers).values(data).returning();
    return { id: row.id, createdAt: row.createdAt };
  }

  async recordMovements(items: NewMovementInput[], tx: DbOrTx = this.db): Promise<void> {
    if (items.length === 0) return;
    await tx.insert(stockMovements).values(
      items.map((m) => ({
        productId: m.productId,
        warehouseId: m.warehouseId,
        movementType: m.movementType,
        deltaQuantity: m.deltaQuantity,
        deltaReserved: m.deltaReserved,
        quantityAfter: m.quantityAfter,
        reservedAfter: m.reservedAfter,
        orderId: m.orderId ?? null,
        transferId: m.transferId ?? null,
        reason: m.reason
      }))
    );
  }

  async findMovements(
    filter: {
      productId?: number;
      warehouseId?: number;
      movementType?: MovementType;
      limit?: number;
    } = {},
    tx: DbOrTx = this.db
  ): Promise<StockMovementDto[]> {
    const conditions = [];
    if (filter.productId !== undefined) {
      conditions.push(eq(stockMovements.productId, filter.productId));
    }
    if (filter.warehouseId !== undefined) {
      conditions.push(eq(stockMovements.warehouseId, filter.warehouseId));
    }
    if (filter.movementType !== undefined) {
      conditions.push(eq(stockMovements.movementType, filter.movementType));
    }

    const baseQuery = tx
      .select({
        id: stockMovements.id,
        productId: stockMovements.productId,
        productSku: products.sku,
        productName: products.name,
        warehouseId: stockMovements.warehouseId,
        warehouseCode: warehouses.code,
        warehouseName: warehouses.name,
        movementType: stockMovements.movementType,
        deltaQuantity: stockMovements.deltaQuantity,
        deltaReserved: stockMovements.deltaReserved,
        quantityAfter: stockMovements.quantityAfter,
        reservedAfter: stockMovements.reservedAfter,
        orderId: stockMovements.orderId,
        orderNumber: orders.orderNumber,
        transferId: stockMovements.transferId,
        reason: stockMovements.reason,
        createdAt: stockMovements.createdAt
      })
      .from(stockMovements)
      .innerJoin(products, eq(products.id, stockMovements.productId))
      .innerJoin(warehouses, eq(warehouses.id, stockMovements.warehouseId))
      .leftJoin(orders, eq(orders.id, stockMovements.orderId));

    const filtered =
      conditions.length > 0 ? baseQuery.where(and(...conditions)) : baseQuery;

    const rows = await filtered
      .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
      .limit(filter.limit ?? 100);

    return rows.map((r) => ({
      id: r.id,
      productId: r.productId,
      productSku: r.productSku,
      productName: r.productName,
      warehouseId: r.warehouseId,
      warehouseCode: r.warehouseCode,
      warehouseName: r.warehouseName,
      movementType: r.movementType as MovementType,
      deltaQuantity: r.deltaQuantity,
      deltaReserved: r.deltaReserved,
      quantityAfter: r.quantityAfter,
      reservedAfter: r.reservedAfter,
      availableAfter: r.quantityAfter - r.reservedAfter,
      orderId: r.orderId,
      orderNumber: r.orderNumber,
      transferId: r.transferId,
      reason: r.reason,
      createdAt: r.createdAt.toISOString()
    }));
  }
}
