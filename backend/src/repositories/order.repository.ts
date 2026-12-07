import { and, desc, eq, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import {
  categories,
  customers,
  orderItemAllocations,
  orderItems,
  orders,
  productCategories,
  warehouses
} from "../db/schema.js";
import {
  centsToCzk,
  type CategoryRevenueItemDto,
  type OrderAllocationDto,
  type OrderDto,
  type OrderItemDto,
  type OrderStatus
} from "../domain/types.js";
import type { DbOrTx } from "./types.js";

export interface OrderFilter {
  status?: OrderStatus;
  customerId?: number;
  search?: string;
}

export interface CreateOrderItemInput {
  productId: number;
  quantity: number;
  unitPriceCents: number;
  productNameSnapshot: string;
  productSkuSnapshot: string;
  allocations: Array<{ warehouseId: number; quantity: number }>;
}

export class OrderRepository {
  constructor(private readonly db: DbOrTx) {}

  async findAll(filter: OrderFilter = {}, tx: DbOrTx = this.db): Promise<OrderDto[]> {
    const conditions = [];
    if (filter.status) {
      conditions.push(eq(orders.status, filter.status));
    }
    if (filter.customerId !== undefined) {
      conditions.push(eq(orders.customerId, filter.customerId));
    }
    if (filter.search) {
      conditions.push(
        or(
          ilike(orders.orderNumber, `%${filter.search}%`),
          ilike(customers.name, `%${filter.search}%`),
          ilike(customers.email, `%${filter.search}%`)
        )
      );
    }

    const baseQuery = tx
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        customerId: orders.customerId,
        customerName: customers.name,
        customerEmail: customers.email,
        status: orders.status,
        note: orders.note,
        totalCents: orders.totalCents,
        orderedAt: orders.orderedAt,
        shippedAt: orders.shippedAt,
        cancelledAt: orders.cancelledAt
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId));

    const filtered =
      conditions.length > 0 ? baseQuery.where(and(...conditions)) : baseQuery;

    const orderRows = await filtered.orderBy(desc(orders.orderedAt), desc(orders.id));
    return this.hydrateOrders(orderRows, tx);
  }

  async findById(id: number, tx: DbOrTx = this.db): Promise<OrderDto | null> {
    const [row] = await tx
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        customerId: orders.customerId,
        customerName: customers.name,
        customerEmail: customers.email,
        status: orders.status,
        note: orders.note,
        totalCents: orders.totalCents,
        orderedAt: orders.orderedAt,
        shippedAt: orders.shippedAt,
        cancelledAt: orders.cancelledAt
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(eq(orders.id, id));

    if (!row) return null;
    const [hydrated] = await this.hydrateOrders([row], tx);
    return hydrated ?? null;
  }

  async generateOrderNumber(year: number, tx: DbOrTx = this.db): Promise<string> {
    const prefix = `OBJ-${year}-`;
    const rows = await tx
      .select({ orderNumber: orders.orderNumber })
      .from(orders)
      .where(ilike(orders.orderNumber, `${prefix}%`))
      .orderBy(desc(orders.orderNumber))
      .limit(1);

    let nextSeq = 1;
    if (rows[0]) {
      const parts = rows[0].orderNumber.split("-");
      const lastNum = Number.parseInt(parts[2] ?? "0", 10);
      if (!Number.isNaN(lastNum)) {
        nextSeq = lastNum + 1;
      }
    }
    return `${prefix}${String(nextSeq).padStart(4, "0")}`;
  }

  async createOrder(
    data: {
      orderNumber: string;
      customerId: number;
      note: string;
      totalCents: number;
    },
    items: CreateOrderItemInput[],
    tx: DbOrTx = this.db
  ): Promise<OrderDto> {
    const [insertedOrder] = await tx
      .insert(orders)
      .values({
        orderNumber: data.orderNumber,
        customerId: data.customerId,
        status: "CONFIRMED",
        note: data.note,
        totalCents: data.totalCents
      })
      .returning();

    for (const item of items) {
      const [insertedItem] = await tx
        .insert(orderItems)
        .values({
          orderId: insertedOrder.id,
          productId: item.productId,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          productNameSnapshot: item.productNameSnapshot,
          productSkuSnapshot: item.productSkuSnapshot
        })
        .returning();

      if (item.allocations.length > 0) {
        await tx.insert(orderItemAllocations).values(
          item.allocations.map((alloc) => ({
            orderItemId: insertedItem.id,
            warehouseId: alloc.warehouseId,
            quantity: alloc.quantity
          }))
        );
      }
    }

    const hydrated = await this.findById(insertedOrder.id, tx);
    if (!hydrated) {
      throw new Error("Failed to load newly created order");
    }
    return hydrated;
  }

  async updateStatus(
    id: number,
    status: OrderStatus,
    timestamps: { shippedAt?: Date; cancelledAt?: Date },
    tx: DbOrTx = this.db
  ): Promise<void> {
    await tx
      .update(orders)
      .set({
        status,
        shippedAt: timestamps.shippedAt,
        cancelledAt: timestamps.cancelledAt
      })
      .where(eq(orders.id, id));
  }

  async getMonthlyRevenueReport(
    year: number,
    month: number,
    tx: DbOrTx = this.db
  ): Promise<{
    totalUniqueRevenue: number;
    totalShippedOrders: number;
    byCategory: CategoryRevenueItemDto[];
  }> {
    const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, month, 1, 0, 0, 0));

    // Unique revenue across shipped orders in the selected month
    const [totals] = await tx
      .select({
        totalCents: sql<number>`coalesce(sum(${orders.totalCents}), 0)`,
        orderCount: sql<number>`count(${orders.id})`
      })
      .from(orders)
      .where(
        and(
          eq(orders.status, "SHIPPED"),
          gte(orders.shippedAt, startDate),
          lt(orders.shippedAt, endDate)
        )
      );

    // Revenue grouped by category (M:N product_categories), counting only matched SHIPPED orders in the selected month
    const categoryRows = await tx
      .select({
        categoryId: categories.id,
        categoryName: categories.name,
        categoryColor: categories.color,
        unitsSold: sql<number>`coalesce(sum(case when ${orders.id} is not null then ${orderItems.quantity} else 0 end), 0)`,
        orderCount: sql<number>`count(distinct ${orders.id})`,
        revenueCents: sql<number>`coalesce(sum(case when ${orders.id} is not null then ${orderItems.quantity} * ${orderItems.unitPriceCents} else 0 end), 0)`
      })
      .from(categories)
      .leftJoin(productCategories, eq(productCategories.categoryId, categories.id))
      .leftJoin(orderItems, eq(orderItems.productId, productCategories.productId))
      .leftJoin(
        orders,
        and(
          eq(orders.id, orderItems.orderId),
          eq(orders.status, "SHIPPED"),
          gte(orders.shippedAt, startDate),
          lt(orders.shippedAt, endDate)
        )
      )
      .groupBy(categories.id, categories.name, categories.color)
      .orderBy(
        desc(
          sql`coalesce(sum(case when ${orders.id} is not null then ${orderItems.quantity} * ${orderItems.unitPriceCents} else 0 end), 0)`
        )
      );

    return {
      totalUniqueRevenue: centsToCzk(Number(totals?.totalCents ?? 0)),
      totalShippedOrders: Number(totals?.orderCount ?? 0),
      byCategory: categoryRows.map((r) => ({
        categoryId: r.categoryId,
        categoryName: r.categoryName,
        categoryColor: r.categoryColor,
        unitsSold: Number(r.unitsSold ?? 0),
        orderCount: Number(r.orderCount ?? 0),
        revenue: centsToCzk(Number(r.revenueCents ?? 0))
      }))
    };
  }

  private async hydrateOrders(
    orderRows: Array<{
      id: number;
      orderNumber: string;
      customerId: number;
      customerName: string;
      customerEmail: string;
      status: string;
      note: string;
      totalCents: number;
      orderedAt: Date;
      shippedAt: Date | null;
      cancelledAt: Date | null;
    }>,
    tx: DbOrTx
  ): Promise<OrderDto[]> {
    if (orderRows.length === 0) return [];
    const orderIds = orderRows.map((o) => o.id);

    const itemRows = await tx
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds));

    const itemIds = itemRows.map((i) => i.id);
    const allocRows =
      itemIds.length > 0
        ? await tx
            .select({
              orderItemId: orderItemAllocations.orderItemId,
              warehouseId: orderItemAllocations.warehouseId,
              warehouseCode: warehouses.code,
              warehouseName: warehouses.name,
              quantity: orderItemAllocations.quantity
            })
            .from(orderItemAllocations)
            .innerJoin(warehouses, eq(warehouses.id, orderItemAllocations.warehouseId))
            .where(inArray(orderItemAllocations.orderItemId, itemIds))
        : [];

    const allocsByItem = new Map<number, OrderAllocationDto[]>();
    for (const a of allocRows) {
      const list = allocsByItem.get(a.orderItemId) ?? [];
      list.push({
        warehouseId: a.warehouseId,
        warehouseCode: a.warehouseCode,
        warehouseName: a.warehouseName,
        quantity: a.quantity
      });
      allocsByItem.set(a.orderItemId, list);
    }

    const itemsByOrder = new Map<number, OrderItemDto[]>();
    for (const item of itemRows) {
      const list = itemsByOrder.get(item.orderId) ?? [];
      list.push({
        id: item.id,
        productId: item.productId,
        productName: item.productNameSnapshot,
        productSku: item.productSkuSnapshot,
        quantity: item.quantity,
        unitPrice: centsToCzk(item.unitPriceCents),
        lineTotal: centsToCzk(item.unitPriceCents * item.quantity),
        allocations: allocsByItem.get(item.id) ?? []
      });
      itemsByOrder.set(item.orderId, list);
    }

    return orderRows.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerId: o.customerId,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      status: o.status as OrderStatus,
      note: o.note,
      totalAmount: centsToCzk(o.totalCents),
      orderedAt: o.orderedAt.toISOString(),
      shippedAt: o.shippedAt ? o.shippedAt.toISOString() : null,
      cancelledAt: o.cancelledAt ? o.cancelledAt.toISOString() : null,
      items: itemsByOrder.get(o.id) ?? []
    }));
  }
}
