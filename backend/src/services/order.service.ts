import {
  ConflictError,
  InsufficientStockError,
  NotFoundError,
  ValidationError
} from "../domain/errors.js";
import { czkToCents, type OrderDto, type OrderStatus } from "../domain/types.js";
import type { RepositoryContainer } from "../repositories/index.js";
import type { CreateOrderItemInput } from "../repositories/order.repository.js";
import type { NewMovementInput } from "../repositories/stock.repository.js";

export interface CreateOrderInput {
  customerId: number;
  note?: string;
  items: Array<{
    productId: number;
    quantity: number;
    preferredWarehouseId?: number;
  }>;
}

export class OrderService {
  constructor(private readonly repos: RepositoryContainer) {}

  async listOrders(filter?: {
    status?: OrderStatus;
    customerId?: number;
    search?: string;
  }): Promise<OrderDto[]> {
    return this.repos.orders.findAll(filter);
  }

  async getOrder(id: number): Promise<OrderDto> {
    const order = await this.repos.orders.findById(id);
    if (!order) {
      throw new NotFoundError(`Objednávka s ID ${id} nebyla nalezena.`);
    }
    return order;
  }

  async createOrder(input: CreateOrderInput): Promise<OrderDto> {
    if (!input.items || input.items.length === 0) {
      throw new ValidationError("Objednávka musí obsahovat alespoň jednu položku.");
    }

    // Aggregate items with the same productId + preferredWarehouseId to prevent duplicate lines
    const mergedItemsMap = new Map<
      string,
      { productId: number; quantity: number; preferredWarehouseId?: number }
    >();
    for (const item of input.items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new ValidationError("Množství u každé položky musí být kladné celé číslo.");
      }
      const key = `${item.productId}:${item.preferredWarehouseId ?? "AUTO"}`;
      const prev = mergedItemsMap.get(key);
      if (prev) {
        prev.quantity += item.quantity;
      } else {
        mergedItemsMap.set(key, {
          productId: item.productId,
          quantity: item.quantity,
          preferredWarehouseId: item.preferredWarehouseId
        });
      }
    }

    const requestedItems = [...mergedItemsMap.values()];

    return this.repos.transaction(async (tx) => {
      const customer = await this.repos.customers.findById(input.customerId, tx);
      if (!customer) {
        throw new NotFoundError(`Zákazník ID ${input.customerId} neexistuje.`);
      }

      const uniqueProductIds = [...new Set(requestedItems.map((i) => i.productId))].sort(
        (a, b) => a - b
      );
      const productsList = await this.repos.products.findByIds(uniqueProductIds, tx);
      const productById = new Map(productsList.map((p) => [p.id, p]));

      for (const pid of uniqueProductIds) {
        const prod = productById.get(pid);
        if (!prod) {
          throw new NotFoundError(`Produkt ID ${pid} neexistuje.`);
        }
        if (!prod.isActive) {
          throw new ValidationError(`Produkt "${prod.name}" je neaktivní a nelze ho objednat.`);
        }
      }

      const preparedItems: CreateOrderItemInput[] = [];
      const pendingMovements: Omit<NewMovementInput, "orderId">[] = [];
      let totalCents = 0;

      // Track in-tx updated stock levels per product/warehouse in case same product appears twice with different preferences
      const inTxLevelsByProduct = new Map<
        number,
        Array<{
          warehouseId: number;
          warehouseName: string;
          isPrimary: boolean;
          quantity: number;
          reservedQuantity: number;
        }>
      >();

      for (const pid of uniqueProductIds) {
        const levels = await this.repos.stock.getLevelsByProductForUpdate(pid, tx);
        inTxLevelsByProduct.set(
          pid,
          levels.map((l) => ({
            warehouseId: l.warehouseId,
            warehouseName: l.warehouseName,
            isPrimary: l.isPrimary,
            quantity: l.quantity,
            reservedQuantity: l.reservedQuantity
          }))
        );
      }

      for (const reqItem of requestedItems) {
        const product = productById.get(reqItem.productId)!;
        const levels = inTxLevelsByProduct.get(reqItem.productId) ?? [];

        // Order warehouses: preferred warehouse first (if specified), otherwise primary first (Hradec -> Třebechovice)
        const orderedLevels = [...levels];
        if (reqItem.preferredWarehouseId !== undefined) {
          const prefIndex = orderedLevels.findIndex(
            (l) => l.warehouseId === reqItem.preferredWarehouseId
          );
          if (prefIndex === -1) {
            throw new NotFoundError(
              `Sklad ID ${reqItem.preferredWarehouseId} nemá záznam pro produkt "${product.name}".`
            );
          }
          const [pref] = orderedLevels.splice(prefIndex, 1);
          orderedLevels.unshift(pref);
        }

        const totalAvailable = orderedLevels.reduce(
          (sum, l) => sum + (l.quantity - l.reservedQuantity),
          0
        );

        if (totalAvailable < reqItem.quantity) {
          throw new InsufficientStockError(
            `Nedostatečná zásoba pro "${product.name}" (${product.sku}): ` +
              `požadováno ${reqItem.quantity} ks, dostupných pouze ${totalAvailable} ks.`,
            {
              productId: product.id,
              sku: product.sku,
              requested: reqItem.quantity,
              available: totalAvailable
            }
          );
        }

        let remainingToReserve = reqItem.quantity;
        const allocations: Array<{ warehouseId: number; quantity: number }> = [];

        for (const lvl of orderedLevels) {
          if (remainingToReserve <= 0) break;
          const avail = lvl.quantity - lvl.reservedQuantity;
          if (avail <= 0) continue;

          const take = Math.min(avail, remainingToReserve);
          lvl.reservedQuantity += take;
          remainingToReserve -= take;

          allocations.push({ warehouseId: lvl.warehouseId, quantity: take });

          await this.repos.stock.updateLevel(
            lvl.warehouseId,
            reqItem.productId,
            lvl.quantity,
            lvl.reservedQuantity,
            tx
          );

          pendingMovements.push({
            productId: reqItem.productId,
            warehouseId: lvl.warehouseId,
            movementType: "ORDER_RESERVE",
            deltaQuantity: 0,
            deltaReserved: take,
            quantityAfter: lvl.quantity,
            reservedAfter: lvl.reservedQuantity,
            reason: `Rezervace pro objednávku`
          });
        }

        const unitPriceCents = czkToCents(product.sellingPrice);
        totalCents += unitPriceCents * reqItem.quantity;

        preparedItems.push({
          productId: product.id,
          quantity: reqItem.quantity,
          unitPriceCents,
          productNameSnapshot: product.name,
          productSkuSnapshot: product.sku,
          allocations
        });
      }

      const year = new Date().getFullYear();
      const orderNumber = await this.repos.orders.generateOrderNumber(year, tx);

      const createdOrder = await this.repos.orders.createOrder(
        {
          orderNumber,
          customerId: input.customerId,
          note: input.note?.trim() ?? "",
          totalCents
        },
        preparedItems,
        tx
      );

      await this.repos.stock.recordMovements(
        pendingMovements.map((m) => ({
          ...m,
          orderId: createdOrder.id,
          reason: `Rezervace pro objednávku ${createdOrder.orderNumber}`
        })),
        tx
      );

      return createdOrder;
    });
  }

  async shipOrder(orderId: number): Promise<OrderDto> {
    return this.repos.transaction(async (tx) => {
      const order = await this.repos.orders.findById(orderId, tx);
      if (!order) {
        throw new NotFoundError(`Objednávka s ID ${orderId} nebyla nalezena.`);
      }
      if (order.status !== "CONFIRMED") {
        throw new ConflictError(
          `Objednávku ${order.orderNumber} nelze expedovat, protože je ve stavu "${order.status}".`
        );
      }

      const movements: NewMovementInput[] = [];

      for (const item of order.items) {
        for (const alloc of item.allocations) {
          const level = await this.repos.stock.getOrCreateLevelForUpdate(
            alloc.warehouseId,
            item.productId,
            tx
          );

          if (level.quantity < alloc.quantity || level.reservedQuantity < alloc.quantity) {
            throw new ConflictError(
              `Nekonzistence zásob při expedici položky "${item.productName}" ze skladu ${alloc.warehouseName}.`
            );
          }

          const nextQty = level.quantity - alloc.quantity;
          const nextReserved = level.reservedQuantity - alloc.quantity;

          await this.repos.stock.updateLevel(
            alloc.warehouseId,
            item.productId,
            nextQty,
            nextReserved,
            tx
          );

          movements.push({
            productId: item.productId,
            warehouseId: alloc.warehouseId,
            movementType: "ORDER_SHIP",
            deltaQuantity: -alloc.quantity,
            deltaReserved: -alloc.quantity,
            quantityAfter: nextQty,
            reservedAfter: nextReserved,
            orderId: order.id,
            reason: `Expedice objednávky ${order.orderNumber} (${alloc.warehouseName})`
          });
        }
      }

      await this.repos.stock.recordMovements(movements, tx);
      await this.repos.orders.updateStatus(order.id, "SHIPPED", { shippedAt: new Date() }, tx);

      const updated = await this.repos.orders.findById(order.id, tx);
      return updated!;
    });
  }

  async cancelOrder(orderId: number, reason?: string): Promise<OrderDto> {
    return this.repos.transaction(async (tx) => {
      const order = await this.repos.orders.findById(orderId, tx);
      if (!order) {
        throw new NotFoundError(`Objednávka s ID ${orderId} nebyla nalezena.`);
      }
      if (order.status === "SHIPPED") {
        throw new ConflictError(
          `Objednávku ${order.orderNumber} již nelze stornovat, protože byla expedována.`
        );
      }
      if (order.status === "CANCELLED") {
        throw new ConflictError(`Objednávka ${order.orderNumber} je již stornována.`);
      }

      const movements: NewMovementInput[] = [];

      for (const item of order.items) {
        for (const alloc of item.allocations) {
          const level = await this.repos.stock.getOrCreateLevelForUpdate(
            alloc.warehouseId,
            item.productId,
            tx
          );

          const releaseQty = Math.min(alloc.quantity, level.reservedQuantity);
          const nextReserved = level.reservedQuantity - releaseQty;

          await this.repos.stock.updateLevel(
            alloc.warehouseId,
            item.productId,
            level.quantity,
            nextReserved,
            tx
          );

          movements.push({
            productId: item.productId,
            warehouseId: alloc.warehouseId,
            movementType: "ORDER_RELEASE",
            deltaQuantity: 0,
            deltaReserved: -releaseQty,
            quantityAfter: level.quantity,
            reservedAfter: nextReserved,
            orderId: order.id,
            reason: reason?.trim()
              ? `Storno objednávky ${order.orderNumber}: ${reason.trim()}`
              : `Storno objednávky ${order.orderNumber} (uvolnění rezervace)`
          });
        }
      }

      await this.repos.stock.recordMovements(movements, tx);
      await this.repos.orders.updateStatus(order.id, "CANCELLED", { cancelledAt: new Date() }, tx);

      const updated = await this.repos.orders.findById(order.id, tx);
      return updated!;
    });
  }
}
