import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar
} from "drizzle-orm/pg-core";

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  color: varchar("color", { length: 20 }).notNull().default("#64748b"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    sku: varchar("sku", { length: 64 }).notNull().unique(),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description").notNull().default(""),
    purchasePriceCents: integer("purchase_price_cents").notNull(),
    sellingPriceCents: integer("selling_price_cents").notNull(),
    minStock: integer("min_stock").notNull().default(5),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    check("products_purchase_price_non_negative", sql`${table.purchasePriceCents} >= 0`),
    check("products_selling_price_non_negative", sql`${table.sellingPriceCents} >= 0`),
    check("products_min_stock_non_negative", sql`${table.minStock} >= 0`)
  ]
);

export const productCategories = pgTable(
  "product_categories",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" })
  },
  (table) => [primaryKey({ columns: [table.productId, table.categoryId] })]
);

export const warehouses = pgTable("warehouses", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  location: varchar("location", { length: 200 }).notNull().default(""),
  isPrimary: boolean("is_primary").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const stockLevels = pgTable(
  "stock_levels",
  {
    id: serial("id").primaryKey(),
    warehouseId: integer("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "restrict" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull().default(0),
    reservedQuantity: integer("reserved_quantity").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    uniqueIndex("stock_levels_warehouse_product_uidx").on(table.warehouseId, table.productId),
    check("stock_levels_quantity_non_negative", sql`${table.quantity} >= 0`),
    check("stock_levels_reserved_non_negative", sql`${table.reservedQuantity} >= 0`),
    check("stock_levels_reserved_lte_quantity", sql`${table.reservedQuantity} <= ${table.quantity}`)
  ]
);

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  email: varchar("email", { length: 180 }).notNull().unique(),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  address: text("address").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: varchar("order_number", { length: 40 }).notNull().unique(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "restrict" }),
  status: varchar("status", { length: 24 }).notNull().default("CONFIRMED"),
  note: text("note").notNull().default(""),
  totalCents: integer("total_cents").notNull().default(0),
  orderedAt: timestamp("ordered_at", { withTimezone: true }).notNull().defaultNow(),
  shippedAt: timestamp("shipped_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true })
});

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    productNameSnapshot: varchar("product_name_snapshot", { length: 200 }).notNull(),
    productSkuSnapshot: varchar("product_sku_snapshot", { length: 64 }).notNull()
  },
  (table) => [
    check("order_items_quantity_positive", sql`${table.quantity} > 0`),
    check("order_items_unit_price_non_negative", sql`${table.unitPriceCents} >= 0`)
  ]
);

export const orderItemAllocations = pgTable(
  "order_item_allocations",
  {
    id: serial("id").primaryKey(),
    orderItemId: integer("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    warehouseId: integer("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull()
  },
  (table) => [check("order_item_allocations_qty_positive", sql`${table.quantity} > 0`)]
);

export const stockTransfers = pgTable(
  "stock_transfers",
  {
    id: serial("id").primaryKey(),
    fromWarehouseId: integer("from_warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "restrict" }),
    toWarehouseId: integer("to_warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "restrict" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    check("stock_transfers_qty_positive", sql`${table.quantity} > 0`),
    check("stock_transfers_diff_warehouses", sql`${table.fromWarehouseId} <> ${table.toWarehouseId}`)
  ]
);

export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  warehouseId: integer("warehouse_id")
    .notNull()
    .references(() => warehouses.id, { onDelete: "restrict" }),
  movementType: varchar("movement_type", { length: 32 }).notNull(),
  deltaQuantity: integer("delta_quantity").notNull(),
  deltaReserved: integer("delta_reserved").notNull().default(0),
  quantityAfter: integer("quantity_after").notNull(),
  reservedAfter: integer("reserved_after").notNull(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
  transferId: integer("transfer_id").references(() => stockTransfers.id, { onDelete: "set null" }),
  reason: text("reason").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
