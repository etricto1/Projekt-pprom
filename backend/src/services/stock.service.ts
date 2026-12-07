import {
  ConflictError,
  InsufficientStockError,
  NotFoundError,
  ValidationError
} from "../domain/errors.js";
import type { MovementType, StockMovementDto } from "../domain/types.js";
import type { RepositoryContainer } from "../repositories/index.js";

export interface ReceiveStockInput {
  productId: number;
  warehouseId: number;
  quantity: number;
  reason?: string;
}

export interface TransferStockInput {
  productId: number;
  fromWarehouseId: number;
  toWarehouseId: number;
  quantity: number;
  note?: string;
}

export interface AdjustInventoryInput {
  productId: number;
  warehouseId: number;
  countedQuantity: number;
  reason: string;
}

export class StockService {
  constructor(private readonly repos: RepositoryContainer) {}

  async receiveStock(input: ReceiveStockInput): Promise<{
    productId: number;
    warehouseId: number;
    quantityAfter: number;
    reservedAfter: number;
  }> {
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new ValidationError("Příjem na sklad musí být kladné celé číslo.");
    }

    return this.repos.transaction(async (tx) => {
      const product = await this.repos.products.findById(input.productId, tx);
      if (!product) throw new NotFoundError(`Produkt ID ${input.productId} neexistuje.`);

      const warehouse = await this.repos.warehouses.findById(input.warehouseId, tx);
      if (!warehouse) throw new NotFoundError(`Sklad ID ${input.warehouseId} neexistuje.`);

      const level = await this.repos.stock.getOrCreateLevelForUpdate(
        input.warehouseId,
        input.productId,
        tx
      );
      const nextQuantity = level.quantity + input.quantity;

      await this.repos.stock.updateLevel(
        input.warehouseId,
        input.productId,
        nextQuantity,
        level.reservedQuantity,
        tx
      );

      await this.repos.stock.recordMovements(
        [
          {
            productId: input.productId,
            warehouseId: input.warehouseId,
            movementType: "RECEIPT",
            deltaQuantity: input.quantity,
            deltaReserved: 0,
            quantityAfter: nextQuantity,
            reservedAfter: level.reservedQuantity,
            reason: input.reason?.trim() || `Naskladnění na sklad ${warehouse.name}`
          }
        ],
        tx
      );

      return {
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantityAfter: nextQuantity,
        reservedAfter: level.reservedQuantity
      };
    });
  }

  async transferStock(input: TransferStockInput): Promise<{
    transferId: number;
    fromWarehouseId: number;
    toWarehouseId: number;
    quantity: number;
  }> {
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new ValidationError("Přesunované množství musí být kladné celé číslo.");
    }
    if (input.fromWarehouseId === input.toWarehouseId) {
      throw new ValidationError("Zdrojový a cílový sklad musí být odlišné.");
    }

    return this.repos.transaction(async (tx) => {
      const product = await this.repos.products.findById(input.productId, tx);
      if (!product) throw new NotFoundError(`Produkt ID ${input.productId} neexistuje.`);

      const fromWh = await this.repos.warehouses.findById(input.fromWarehouseId, tx);
      if (!fromWh) throw new NotFoundError(`Zdrojový sklad ID ${input.fromWarehouseId} neexistuje.`);

      const toWh = await this.repos.warehouses.findById(input.toWarehouseId, tx);
      if (!toWh) throw new NotFoundError(`Cílový sklad ID ${input.toWarehouseId} neexistuje.`);

      // Lock in deterministic warehouseId order to prevent deadlocks
      const firstId = Math.min(input.fromWarehouseId, input.toWarehouseId);
      const secondId = Math.max(input.fromWarehouseId, input.toWarehouseId);
      const firstLevel = await this.repos.stock.getOrCreateLevelForUpdate(firstId, input.productId, tx);
      const secondLevel = await this.repos.stock.getOrCreateLevelForUpdate(secondId, input.productId, tx);

      const fromLevel = firstLevel.warehouseId === input.fromWarehouseId ? firstLevel : secondLevel;
      const toLevel = firstLevel.warehouseId === input.toWarehouseId ? firstLevel : secondLevel;

      const available = fromLevel.quantity - fromLevel.reservedQuantity;
      if (available < input.quantity) {
        throw new InsufficientStockError(
          `Nelze přesunout ${input.quantity} ks produktu "${product.name}" ze skladu ${fromWh.name}. ` +
            `K dispozici (mimo rezervace) je pouze ${available} ks (fyzicky ${fromLevel.quantity} ks, rezervováno ${fromLevel.reservedQuantity} ks).`
        );
      }

      const nextFromQty = fromLevel.quantity - input.quantity;
      const nextToQty = toLevel.quantity + input.quantity;

      await this.repos.stock.updateLevel(
        input.fromWarehouseId,
        input.productId,
        nextFromQty,
        fromLevel.reservedQuantity,
        tx
      );
      await this.repos.stock.updateLevel(
        input.toWarehouseId,
        input.productId,
        nextToQty,
        toLevel.reservedQuantity,
        tx
      );

      const note = input.note?.trim() || "";
      const transfer = await this.repos.stock.createTransfer(
        {
          fromWarehouseId: input.fromWarehouseId,
          toWarehouseId: input.toWarehouseId,
          productId: input.productId,
          quantity: input.quantity,
          note
        },
        tx
      );

      await this.repos.stock.recordMovements(
        [
          {
            productId: input.productId,
            warehouseId: input.fromWarehouseId,
            movementType: "TRANSFER_OUT",
            deltaQuantity: -input.quantity,
            deltaReserved: 0,
            quantityAfter: nextFromQty,
            reservedAfter: fromLevel.reservedQuantity,
            transferId: transfer.id,
            reason: note ? `Přesun do ${toWh.name}: ${note}` : `Přesun do skladu ${toWh.name}`
          },
          {
            productId: input.productId,
            warehouseId: input.toWarehouseId,
            movementType: "TRANSFER_IN",
            deltaQuantity: input.quantity,
            deltaReserved: 0,
            quantityAfter: nextToQty,
            reservedAfter: toLevel.reservedQuantity,
            transferId: transfer.id,
            reason: note ? `Přesun z ${fromWh.name}: ${note}` : `Přesun ze skladu ${fromWh.name}`
          }
        ],
        tx
      );

      return {
        transferId: transfer.id,
        fromWarehouseId: input.fromWarehouseId,
        toWarehouseId: input.toWarehouseId,
        quantity: input.quantity
      };
    });
  }

  async adjustInventory(input: AdjustInventoryInput): Promise<{
    productId: number;
    warehouseId: number;
    previousQuantity: number;
    newQuantity: number;
    delta: number;
  }> {
    if (!Number.isInteger(input.countedQuantity) || input.countedQuantity < 0) {
      throw new ValidationError("Inventurní stav musí být nezáporné celé číslo.");
    }
    const reason = input.reason.trim();
    if (!reason) {
      throw new ValidationError("U inventurní korekce je nutné uvést důvod (např. inventura v garáži).");
    }

    return this.repos.transaction(async (tx) => {
      const product = await this.repos.products.findById(input.productId, tx);
      if (!product) throw new NotFoundError(`Produkt ID ${input.productId} neexistuje.`);

      const warehouse = await this.repos.warehouses.findById(input.warehouseId, tx);
      if (!warehouse) throw new NotFoundError(`Sklad ID ${input.warehouseId} neexistuje.`);

      const level = await this.repos.stock.getOrCreateLevelForUpdate(
        input.warehouseId,
        input.productId,
        tx
      );

      if (input.countedQuantity < level.reservedQuantity) {
        throw new ConflictError(
          `Nelze nastavit fyzický stav na ${input.countedQuantity} ks, protože ${level.reservedQuantity} ks je aktuálně rezervováno pro potvrzené objednávky.`
        );
      }

      const delta = input.countedQuantity - level.quantity;
      if (delta === 0) {
        return {
          productId: input.productId,
          warehouseId: input.warehouseId,
          previousQuantity: level.quantity,
          newQuantity: level.quantity,
          delta: 0
        };
      }

      await this.repos.stock.updateLevel(
        input.warehouseId,
        input.productId,
        input.countedQuantity,
        level.reservedQuantity,
        tx
      );

      await this.repos.stock.recordMovements(
        [
          {
            productId: input.productId,
            warehouseId: input.warehouseId,
            movementType: "INVENTORY_ADJUST",
            deltaQuantity: delta,
            deltaReserved: 0,
            quantityAfter: input.countedQuantity,
            reservedAfter: level.reservedQuantity,
            reason: `Inventurní korekce (${warehouse.name}): ${reason}`
          }
        ],
        tx
      );

      return {
        productId: input.productId,
        warehouseId: input.warehouseId,
        previousQuantity: level.quantity,
        newQuantity: input.countedQuantity,
        delta
      };
    });
  }

  async listMovements(filter?: {
    productId?: number;
    warehouseId?: number;
    movementType?: MovementType;
    limit?: number;
  }): Promise<StockMovementDto[]> {
    return this.repos.stock.findMovements(filter);
  }
}
