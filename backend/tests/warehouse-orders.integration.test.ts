import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { createDatabaseConnection, type DatabaseConnection } from "../src/db/client.js";
import { seedDatabase } from "../src/db/seed.js";
import { createRepositories } from "../src/repositories/index.js";
import { createServices } from "../src/services/index.js";

describe("Dřevěnka Warehouse & Orders Integration Tests", () => {
  let conn: DatabaseConnection;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    process.env.USE_PGLITE = "true";
    conn = await createDatabaseConnection();
    await conn.migrate();
    await seedDatabase(conn.db);
    const repos = createRepositories(conn.db);
    const services = createServices(repos);
    app = createApp(services);
  });

  afterEach(async () => {
    await conn.close();
  });

  it("assigns multiple categories (M:N) to a product and filters by category", async () => {
    const catsRes = await request(app).get("/api/categories").expect(200);
    const batolata = catsRes.body.find((c: { slug: string }) => c.slug === "pro-batolata");
    const darky = catsRes.body.find((c: { slug: string }) => c.slug === "darky-do-500");

    const createRes = await request(app)
      .post("/api/products")
      .send({
        sku: "DR-KACA-ZEL",
        name: "Káča dřevěná – zelená",
        description: "Zelená káča pro nejmenší",
        purchasePrice: 140,
        sellingPrice: 280,
        minStock: 5,
        categoryIds: [batolata.id, darky.id]
      })
      .expect(201);

    expect(createRes.body.categories).toHaveLength(2);
    expect(createRes.body.totalQuantity).toBe(0);

    const filteredRes = await request(app)
      .get(`/api/products?categoryId=${batolata.id}`)
      .expect(200);
    expect(filteredRes.body.some((p: { sku: string }) => p.sku === "DR-KACA-ZEL")).toBe(true);
  });

  it("rejects an order when available stock is insufficient", async () => {
    const productsRes = await request(app).get("/api/products").expect(200);
    const customersRes = await request(app).get("/api/customers").expect(200);
    const pejsek = productsRes.body.find((p: { sku: string }) => p.sku === "DR-TAHACI-PES");
    const customer = customersRes.body[0];

    expect(pejsek.totalAvailable).toBe(0);

    const orderRes = await request(app)
      .post("/api/orders")
      .send({
        customerId: customer.id,
        items: [{ productId: pejsek.id, quantity: 1 }]
      })
      .expect(409);

    expect(orderRes.body.error).toBe("INSUFFICIENT_STOCK");
  });

  it("allocates across Hradec and Třebechovice, reserves on order, and deducts on shipment", async () => {
    const productsRes = await request(app).get("/api/products").expect(200);
    const customersRes = await request(app).get("/api/customers").expect(200);
    // DR-KACA-MOD has 4 in Hradec and 2 in Trebechovice (6 total available)
    const kacaMod = productsRes.body.find((p: { sku: string }) => p.sku === "DR-KACA-MOD");
    const customer = customersRes.body[0];

    const createOrderRes = await request(app)
      .post("/api/orders")
      .send({
        customerId: customer.id,
        note: "Testovací objednávka ze dvou skladů",
        items: [{ productId: kacaMod.id, quantity: 6 }]
      })
      .expect(201);

    expect(createOrderRes.body.status).toBe("CONFIRMED");
    expect(createOrderRes.body.items[0].allocations).toHaveLength(2);

    // Physical stock is still 6, reserved is 6, available is 0
    const afterOrderProd = await request(app).get(`/api/products/${kacaMod.id}`).expect(200);
    expect(afterOrderProd.body.totalQuantity).toBe(6);
    expect(afterOrderProd.body.totalReserved).toBe(6);
    expect(afterOrderProd.body.totalAvailable).toBe(0);

    // Another order for 1 piece must fail
    await request(app)
      .post("/api/orders")
      .send({
        customerId: customer.id,
        items: [{ productId: kacaMod.id, quantity: 1 }]
      })
      .expect(409);

    // Ship order -> physical stock becomes 0, reserved becomes 0
    const shipRes = await request(app)
      .post(`/api/orders/${createOrderRes.body.id}/ship`)
      .expect(200);
    expect(shipRes.body.status).toBe("SHIPPED");

    const afterShipProd = await request(app).get(`/api/products/${kacaMod.id}`).expect(200);
    expect(afterShipProd.body.totalQuantity).toBe(0);
    expect(afterShipProd.body.totalReserved).toBe(0);

    // Check movement audit trail
    const movementsRes = await request(app)
      .get(`/api/stock/movements?productId=${kacaMod.id}`)
      .expect(200);
    const shipMovements = movementsRes.body.filter(
      (m: { movementType: string; orderId: number | null }) =>
        m.movementType === "ORDER_SHIP" && m.orderId === createOrderRes.body.id
    );
    expect(shipMovements).toHaveLength(2);
  });

  it("releases reserved stock when a confirmed order is cancelled", async () => {
    const productsRes = await request(app).get("/api/products").expect(200);
    const customersRes = await request(app).get("/api/customers").expect(200);
    const vlak = productsRes.body.find((p: { sku: string }) => p.sku === "DR-VLAK-01");
    const customer = customersRes.body[0];
    const initialAvail = vlak.totalAvailable;

    const orderRes = await request(app)
      .post("/api/orders")
      .send({
        customerId: customer.id,
        items: [{ productId: vlak.id, quantity: 3 }]
      })
      .expect(201);

    const midProd = await request(app).get(`/api/products/${vlak.id}`).expect(200);
    expect(midProd.body.totalAvailable).toBe(initialAvail - 3);

    const cancelRes = await request(app)
      .post(`/api/orders/${orderRes.body.id}/cancel`)
      .send({ reason: "Zákazník si objednávku rozmyslel" })
      .expect(200);
    expect(cancelRes.body.status).toBe("CANCELLED");

    const finalProd = await request(app).get(`/api/products/${vlak.id}`).expect(200);
    expect(finalProd.body.totalAvailable).toBe(initialAvail);
    expect(finalProd.body.totalReserved).toBe(0);
  });

  it("keeps historical order prices unchanged when product catalog price is updated", async () => {
    const productsRes = await request(app).get("/api/products").expect(200);
    const customersRes = await request(app).get("/api/customers").expect(200);
    const vlak = productsRes.body.find((p: { sku: string }) => p.sku === "DR-VLAK-01");
    const originalPrice = vlak.sellingPrice;
    const customer = customersRes.body[0];

    const orderRes = await request(app)
      .post("/api/orders")
      .send({
        customerId: customer.id,
        items: [{ productId: vlak.id, quantity: 2 }]
      })
      .expect(201);

    expect(orderRes.body.items[0].unitPrice).toBe(originalPrice);
    expect(orderRes.body.totalAmount).toBe(originalPrice * 2);

    // Update product price in catalog
    await request(app)
      .patch(`/api/products/${vlak.id}`)
      .send({ sellingPrice: originalPrice + 200 })
      .expect(200);

    // Reload existing order: price snapshot MUST stay untouched
    const reloadedOrder = await request(app).get(`/api/orders/${orderRes.body.id}`).expect(200);
    expect(reloadedOrder.body.items[0].unitPrice).toBe(originalPrice);
    expect(reloadedOrder.body.totalAmount).toBe(originalPrice * 2);
  });

  it("transfers available stock between warehouses and blocks moving reserved stock", async () => {
    const warehousesRes = await request(app).get("/api/warehouses").expect(200);
    const productsRes = await request(app).get("/api/products").expect(200);
    const hradec = warehousesRes.body.find((w: { code: string }) => w.code === "HRADEC");
    const trebechovice = warehousesRes.body.find((w: { code: string }) => w.code === "TREBECHOVICE");

    // DR-STAV-100 in Hradec has quantity=3, reserved=2 -> available=1
    const stav = productsRes.body.find((p: { sku: string }) => p.sku === "DR-STAV-100");

    // Trying to transfer 2 from Hradec must fail because 2 are reserved (only 1 available)
    await request(app)
      .post("/api/stock/transfer")
      .send({
        productId: stav.id,
        fromWarehouseId: hradec.id,
        toWarehouseId: trebechovice.id,
        quantity: 2,
        note: "Pokus přesunout rezervované kusy"
      })
      .expect(409);

    // Transfer 1 available piece succeeds
    await request(app)
      .post("/api/stock/transfer")
      .send({
        productId: stav.id,
        fromWarehouseId: hradec.id,
        toWarehouseId: trebechovice.id,
        quantity: 1,
        note: "Přesun volného kusu"
      })
      .expect(201);

    const updated = await request(app).get(`/api/products/${stav.id}`).expect(200);
    const hStock = updated.body.stockByWarehouse.find(
      (s: { warehouseId: number }) => s.warehouseId === hradec.id
    );
    const tStock = updated.body.stockByWarehouse.find(
      (s: { warehouseId: number }) => s.warehouseId === trebechovice.id
    );
    expect(hStock.quantity).toBe(2);
    expect(hStock.reservedQuantity).toBe(2);
    expect(tStock.quantity).toBe(1);
  });

  it("records inventory adjustments and prevents negative or below-reserved counts", async () => {
    const warehousesRes = await request(app).get("/api/warehouses").expect(200);
    const productsRes = await request(app).get("/api/products").expect(200);
    const hradec = warehousesRes.body.find((w: { code: string }) => w.code === "HRADEC");
    const trebechovice = warehousesRes.body.find((w: { code: string }) => w.code === "TREBECHOVICE");
    const stav = productsRes.body.find((p: { sku: string }) => p.sku === "DR-STAV-100");

    // In Hradec, 2 are reserved -> cannot set countedQuantity to 1
    await request(app)
      .post("/api/stock/adjust")
      .send({
        productId: stav.id,
        warehouseId: hradec.id,
        countedQuantity: 1,
        reason: "Test pod rezervace"
      })
      .expect(409);

    // Negative stock rejected
    await request(app)
      .post("/api/stock/adjust")
      .send({
        productId: stav.id,
        warehouseId: trebechovice.id,
        countedQuantity: -1,
        reason: "Záporný test"
      })
      .expect(400);

    // Valid inventory adjustment on Trebechovice (0 -> 4)
    const adjRes = await request(app)
      .post("/api/stock/adjust")
      .send({
        productId: stav.id,
        warehouseId: trebechovice.id,
        countedQuantity: 4,
        reason: "Nalezeny 4 ks při zimní inventuře v garáži"
      })
      .expect(201);

    expect(adjRes.body.delta).toBe(4);
    expect(adjRes.body.newQuantity).toBe(4);
  });

  it("forbids deleting customers to preserve order and complaint history", async () => {
    const customersRes = await request(app).get("/api/customers").expect(200);
    const customer = customersRes.body[0];

    const delRes = await request(app).delete(`/api/customers/${customer.id}`).expect(403);
    expect(delRes.body.error).toBe("FORBIDDEN_OPERATION");
  });

  it("reports low-stock items and monthly category revenue accurately", async () => {
    const lowStockRes = await request(app).get("/api/reports/low-stock").expect(200);
    expect(lowStockRes.body.length).toBeGreaterThanOrEqual(4);
    expect(lowStockRes.body.some((i: { sku: string }) => i.sku === "DR-TAHACI-PES")).toBe(true);

    const now = new Date();
    const revRes = await request(app)
      .get(
        `/api/reports/monthly-revenue?year=${now.getUTCFullYear()}&month=${now.getUTCMonth() + 1}`
      )
      .expect(200);

    // Seeded shipped orders: OBJ-2026-0001 (1370) + OBJ-2026-0003 (880) = 2250 Kč
    expect(revRes.body.totalShippedOrders).toBe(2);
    expect(revRes.body.totalUniqueRevenue).toBe(2250);
    expect(revRes.body.byCategory.length).toBeGreaterThan(0);
  });
});
