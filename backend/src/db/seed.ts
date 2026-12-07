import { count } from "drizzle-orm";
import type { AppDb } from "./client.js";
import {
  categories,
  customers,
  orderItemAllocations,
  orderItems,
  orders,
  productCategories,
  products,
  stockLevels,
  stockMovements,
  stockTransfers,
  warehouses
} from "./schema.js";

export async function seedDatabase(db: AppDb): Promise<boolean> {
  const existingWarehouses = await db.select({ total: count() }).from(warehouses);
  if ((existingWarehouses[0]?.total ?? 0) > 0) {
    return false;
  }

  await db.transaction(async (tx) => {
    // 1. Warehouses
    const [hradec, trebechovice] = await tx
      .insert(warehouses)
      .values([
        {
          code: "HRADEC",
          name: "Hlavní sklad Hradec",
          location: "Hradec Králové — Slezské Předměstí",
          isPrimary: true
        },
        {
          code: "TREBECHOVICE",
          name: "Garáž Třebechovice",
          location: "Třebechovice pod Orebem (sezónní sklad)",
          isPrimary: false
        }
      ])
      .returning();

    // 2. Categories
    const insertedCategories = await tx
      .insert(categories)
      .values([
        { name: "Pro batolata", slug: "pro-batolata", color: "#059669" },
        { name: "Dárky do 500 Kč", slug: "darky-do-500", color: "#d97706" },
        { name: "Dřevěné stavebnice", slug: "stavebnice", color: "#2563eb" },
        { name: "Vláčky a auta", slug: "vlacky-a-auta", color: "#dc2626" },
        { name: "Sezónní zboží", slug: "sezonni-zbozi", color: "#7c3aed" }
      ])
      .returning();

    const catBySlug = Object.fromEntries(insertedCategories.map((c) => [c.slug, c]));

    // 3. Products
    const productSeed = [
      {
        sku: "DR-KACA-CER",
        name: "Káča dřevěná – červená",
        description: "Klasická točící káča z bukového dřeva s červenými proužky.",
        purchasePriceCents: 14500,
        sellingPriceCents: 29000,
        minStock: 10,
        cats: ["pro-batolata", "darky-do-500"],
        hradecQty: 12,
        trebechoviceQty: 5
      },
      {
        sku: "DR-KACA-MOD",
        name: "Káča dřevěná – modrá",
        description: "Klasická točící káča z bukového dřeva v modrém provedení.",
        purchasePriceCents: 14500,
        sellingPriceCents: 29000,
        minStock: 10,
        cats: ["pro-batolata", "darky-do-500"],
        hradecQty: 4,
        trebechoviceQty: 2
      },
      {
        sku: "DR-VLAK-01",
        name: "Vláček bukový s vagónky",
        description: "Lokomotiva se dvěma odpojitelnými vagónky a magnetickými spojkami.",
        purchasePriceCents: 39000,
        sellingPriceCents: 79000,
        minStock: 6,
        cats: ["vlacky-a-auta", "pro-batolata"],
        hradecQty: 8,
        trebechoviceQty: 4
      },
      {
        sku: "DR-STAV-100",
        name: "Stavebnice Hrad 100 dílů",
        description: "Nelakovaná dřevěná stavebnice v plátěném pytlíku, 100 dílů.",
        purchasePriceCents: 52000,
        sellingPriceCents: 98000,
        minStock: 5,
        cats: ["stavebnice"],
        hradecQty: 3,
        trebechoviceQty: 0
      },
      {
        sku: "DR-TAHACI-PES",
        name: "Tahací pejsek na šňůrce",
        description: "Dřevěný pejsek s pohyblivýma ušima pro nejmenší chodce.",
        purchasePriceCents: 18000,
        sellingPriceCents: 36000,
        minStock: 8,
        cats: ["pro-batolata", "darky-do-500"],
        hradecQty: 0,
        trebechoviceQty: 0
      },
      {
        sku: "DR-SANE-ZIMA",
        name: "Dětské dřevěné sáňky s ohrádkou",
        description: "Tradiční jasanové sáňky s opěrkou pro nejmenší.",
        purchasePriceCents: 115000,
        sellingPriceCents: 219000,
        minStock: 4,
        cats: ["sezonni-zbozi"],
        hradecQty: 2,
        trebechoviceQty: 9
      },
      {
        sku: "DR-AUT-HASIC",
        name: "Hasičské auto bukové",
        description: "Odolné dřevěné auto s výsuvným žebříkem.",
        purchasePriceCents: 21000,
        sellingPriceCents: 44000,
        minStock: 6,
        cats: ["vlacky-a-auta", "darky-do-500"],
        hradecQty: 11,
        trebechoviceQty: 0
      },
      {
        sku: "DR-KOSTKY-ABC",
        name: "Obrázkové kostky abeceda",
        description: "Sada 24 dřevěných kostek s českou abecedou a ilustracemi.",
        purchasePriceCents: 23000,
        sellingPriceCents: 48000,
        minStock: 8,
        cats: ["stavebnice", "darky-do-500", "pro-batolata"],
        hradecQty: 6,
        trebechoviceQty: 1
      }
    ];

    const prodBySku: Record<string, typeof products.$inferSelect> = {};

    for (const item of productSeed) {
      const [inserted] = await tx
        .insert(products)
        .values({
          sku: item.sku,
          name: item.name,
          description: item.description,
          purchasePriceCents: item.purchasePriceCents,
          sellingPriceCents: item.sellingPriceCents,
          minStock: item.minStock,
          isActive: true
        })
        .returning();

      prodBySku[item.sku] = inserted;

      await tx.insert(productCategories).values(
        item.cats.map((slug) => ({
          productId: inserted.id,
          categoryId: catBySlug[slug].id
        }))
      );

      // Initialize stock levels for both warehouses
      await tx.insert(stockLevels).values([
        {
          warehouseId: hradec.id,
          productId: inserted.id,
          quantity: item.hradecQty,
          reservedQuantity: 0
        },
        {
          warehouseId: trebechovice.id,
          productId: inserted.id,
          quantity: item.trebechoviceQty,
          reservedQuantity: 0
        }
      ]);

      const initialMovements: Array<typeof stockMovements.$inferInsert> = [];
      if (item.hradecQty > 0) {
        initialMovements.push({
          productId: inserted.id,
          warehouseId: hradec.id,
          movementType: "RECEIPT",
          deltaQuantity: item.hradecQty,
          deltaReserved: 0,
          quantityAfter: item.hradecQty,
          reservedAfter: 0,
          reason: "Počáteční naskladnění při spuštění systému"
        });
      }
      if (item.trebechoviceQty > 0) {
        initialMovements.push({
          productId: inserted.id,
          warehouseId: trebechovice.id,
          movementType: "RECEIPT",
          deltaQuantity: item.trebechoviceQty,
          deltaReserved: 0,
          quantityAfter: item.trebechoviceQty,
          reservedAfter: 0,
          reason: "Počáteční naskladnění při spuštění systému"
        });
      }
      if (initialMovements.length > 0) {
        await tx.insert(stockMovements).values(initialMovements);
      }
    }

    // 4. Synthetic Customers
    const [custJana, custTomas, custMs] = await tx
      .insert(customers)
      .values([
        {
          name: "Jana Horáková",
          email: "jana.horakova@example.cz",
          phone: "+420 601 111 222",
          address: "Třída Míru 42, 530 02 Pardubice",
          note: "Pravidelná zákaznice (ukázková syntetická data)"
        },
        {
          name: "Tomáš Veselý",
          email: "tomas.vesely@example.cz",
          phone: "+420 602 333 444",
          address: "Gočárova třída 18, 500 02 Hradec Králové",
          note: ""
        },
        {
          name: "Mateřská škola Sluníčko",
          email: "ms.slunicko@example.cz",
          phone: "+420 495 555 666",
          address: "Školní 120, 551 01 Jaroměř",
          note: "Fakturace v budoucnu, zatím dobírka"
        },
        {
          name: "Lukáš Dvořák",
          email: "lukas.dvorak@example.cz",
          phone: "+420 777 888 999",
          address: "Kamenice 15, 547 01 Náchod",
          note: ""
        }
      ])
      .returning();

    // 5. One historical warehouse transfer (Sáňky: 2 pcs moved from Třebechovice to Hradec)
    const sane = prodBySku["DR-SANE-ZIMA"];
    const [transfer] = await tx
      .insert(stockTransfers)
      .values({
        fromWarehouseId: trebechovice.id,
        toWarehouseId: hradec.id,
        productId: sane.id,
        quantity: 2,
        note: "Doplnění prodejny v Hradci před víkendem"
      })
      .returning();

    // Adjust stock levels consistently? Actually let's record transfer movements matching current or adjust cleanly:
    // Better: transfer 2 from Trebechovice (9 -> 7) to Hradec (2 -> 4) so movements match 100%!
    await tx.insert(stockMovements).values([
      {
        productId: sane.id,
        warehouseId: trebechovice.id,
        movementType: "TRANSFER_OUT",
        deltaQuantity: -2,
        deltaReserved: 0,
        quantityAfter: 7,
        reservedAfter: 0,
        transferId: transfer.id,
        reason: "Přesun do Hlavního skladu Hradec"
      },
      {
        productId: sane.id,
        warehouseId: hradec.id,
        movementType: "TRANSFER_IN",
        deltaQuantity: 2,
        deltaReserved: 0,
        quantityAfter: 4,
        reservedAfter: 0,
        transferId: transfer.id,
        reason: "Přesun z Garáže Třebechovice"
      }
    ]);

    // Update stock levels for DR-SANE-ZIMA after transfer
    const { eq, and } = await import("drizzle-orm");
    await tx
      .update(stockLevels)
      .set({ quantity: 7 })
      .where(and(eq(stockLevels.warehouseId, trebechovice.id), eq(stockLevels.productId, sane.id)));
    await tx
      .update(stockLevels)
      .set({ quantity: 4 })
      .where(and(eq(stockLevels.warehouseId, hradec.id), eq(stockLevels.productId, sane.id)));

    // 6. Sample shipped order in current month (for revenue report & audit trail)
    const now = new Date();
    const kacaCer = prodBySku["DR-KACA-CER"];
    const vlak = prodBySku["DR-VLAK-01"];

    // Shipped order 1: Jana bought 2x Káča červená (2*290) + 1x Vláček (790) = 1370 Kč
    const [shippedOrder] = await tx
      .insert(orders)
      .values({
        orderNumber: "OBJ-2026-0001",
        customerId: custJana.id,
        status: "SHIPPED",
        note: "Dárkové balení",
        totalCents: 2 * 29000 + 79000,
        orderedAt: new Date(now.getTime() - 2 * 24 * 3600 * 1000),
        shippedAt: new Date(now.getTime() - 1 * 24 * 3600 * 1000)
      })
      .returning();

    const [item1, item2] = await tx
      .insert(orderItems)
      .values([
        {
          orderId: shippedOrder.id,
          productId: kacaCer.id,
          quantity: 2,
          unitPriceCents: kacaCer.sellingPriceCents,
          productNameSnapshot: kacaCer.name,
          productSkuSnapshot: kacaCer.sku
        },
        {
          orderId: shippedOrder.id,
          productId: vlak.id,
          quantity: 1,
          unitPriceCents: vlak.sellingPriceCents,
          productNameSnapshot: vlak.name,
          productSkuSnapshot: vlak.sku
        }
      ])
      .returning();

    await tx.insert(orderItemAllocations).values([
      { orderItemId: item1.id, warehouseId: hradec.id, quantity: 2 },
      { orderItemId: item2.id, warehouseId: hradec.id, quantity: 1 }
    ]);

    // Deduct shipped items from Hradec (12 -> 10, 8 -> 7) and log movements
    await tx
      .update(stockLevels)
      .set({ quantity: 10 })
      .where(and(eq(stockLevels.warehouseId, hradec.id), eq(stockLevels.productId, kacaCer.id)));
    await tx
      .update(stockLevels)
      .set({ quantity: 7 })
      .where(and(eq(stockLevels.warehouseId, hradec.id), eq(stockLevels.productId, vlak.id)));

    await tx.insert(stockMovements).values([
      {
        productId: kacaCer.id,
        warehouseId: hradec.id,
        movementType: "ORDER_RESERVE",
        deltaQuantity: 0,
        deltaReserved: 2,
        quantityAfter: 12,
        reservedAfter: 2,
        orderId: shippedOrder.id,
        reason: "Rezervace pro objednávku OBJ-2026-0001"
      },
      {
        productId: kacaCer.id,
        warehouseId: hradec.id,
        movementType: "ORDER_SHIP",
        deltaQuantity: -2,
        deltaReserved: -2,
        quantityAfter: 10,
        reservedAfter: 0,
        orderId: shippedOrder.id,
        reason: "Expedice objednávky OBJ-2026-0001"
      },
      {
        productId: vlak.id,
        warehouseId: hradec.id,
        movementType: "ORDER_RESERVE",
        deltaQuantity: 0,
        deltaReserved: 1,
        quantityAfter: 8,
        reservedAfter: 1,
        orderId: shippedOrder.id,
        reason: "Rezervace pro objednávku OBJ-2026-0001"
      },
      {
        productId: vlak.id,
        warehouseId: hradec.id,
        movementType: "ORDER_SHIP",
        deltaQuantity: -1,
        deltaReserved: -1,
        quantityAfter: 7,
        reservedAfter: 0,
        orderId: shippedOrder.id,
        reason: "Expedice objednávky OBJ-2026-0001"
      }
    ]);

    // 7. Sample CONFIRMED (pending shipment) order from MŠ Sluníčko: 2x Stavebnice Hrad + 2x Káča červená
    const stav = prodBySku["DR-STAV-100"];
    const [pendingOrder] = await tx
      .insert(orders)
      .values({
        orderNumber: "OBJ-2026-0002",
        customerId: custMs.id,
        status: "CONFIRMED",
        note: "Čeká na zabalení a odvoz",
        totalCents: 2 * 98000 + 2 * 29000,
        orderedAt: new Date(now.getTime() - 3 * 3600 * 1000)
      })
      .returning();

    const [pItem1, pItem2] = await tx
      .insert(orderItems)
      .values([
        {
          orderId: pendingOrder.id,
          productId: stav.id,
          quantity: 2,
          unitPriceCents: stav.sellingPriceCents,
          productNameSnapshot: stav.name,
          productSkuSnapshot: stav.sku
        },
        {
          orderId: pendingOrder.id,
          productId: kacaCer.id,
          quantity: 2,
          unitPriceCents: kacaCer.sellingPriceCents,
          productNameSnapshot: kacaCer.name,
          productSkuSnapshot: kacaCer.sku
        }
      ])
      .returning();

    await tx.insert(orderItemAllocations).values([
      { orderItemId: pItem1.id, warehouseId: hradec.id, quantity: 2 },
      { orderItemId: pItem2.id, warehouseId: hradec.id, quantity: 2 }
    ]);

    await tx
      .update(stockLevels)
      .set({ reservedQuantity: 2 })
      .where(and(eq(stockLevels.warehouseId, hradec.id), eq(stockLevels.productId, stav.id)));
    await tx
      .update(stockLevels)
      .set({ reservedQuantity: 2 })
      .where(and(eq(stockLevels.warehouseId, hradec.id), eq(stockLevels.productId, kacaCer.id)));

    await tx.insert(stockMovements).values([
      {
        productId: stav.id,
        warehouseId: hradec.id,
        movementType: "ORDER_RESERVE",
        deltaQuantity: 0,
        deltaReserved: 2,
        quantityAfter: 3,
        reservedAfter: 2,
        orderId: pendingOrder.id,
        reason: "Rezervace pro objednávku OBJ-2026-0002"
      },
      {
        productId: kacaCer.id,
        warehouseId: hradec.id,
        movementType: "ORDER_RESERVE",
        deltaQuantity: 0,
        deltaReserved: 2,
        quantityAfter: 10,
        reservedAfter: 2,
        orderId: pendingOrder.id,
        reason: "Rezervace pro objednávku OBJ-2026-0002"
      }
    ]);

    // 8. One more shipped order for Tomáš (Hasicske auto)
    const hasic = prodBySku["DR-AUT-HASIC"];
    const [shippedOrder2] = await tx
      .insert(orders)
      .values({
        orderNumber: "OBJ-2026-0003",
        customerId: custTomas.id,
        status: "SHIPPED",
        note: "Osobní odběr v Hradci",
        totalCents: 2 * 44000,
        orderedAt: new Date(now.getTime() - 5 * 24 * 3600 * 1000),
        shippedAt: new Date(now.getTime() - 4 * 24 * 3600 * 1000)
      })
      .returning();

    const [s2Item] = await tx
      .insert(orderItems)
      .values([
        {
          orderId: shippedOrder2.id,
          productId: hasic.id,
          quantity: 2,
          unitPriceCents: hasic.sellingPriceCents,
          productNameSnapshot: hasic.name,
          productSkuSnapshot: hasic.sku
        }
      ])
      .returning();

    await tx.insert(orderItemAllocations).values([
      { orderItemId: s2Item.id, warehouseId: hradec.id, quantity: 2 }
    ]);

    await tx
      .update(stockLevels)
      .set({ quantity: 9 })
      .where(and(eq(stockLevels.warehouseId, hradec.id), eq(stockLevels.productId, hasic.id)));

    await tx.insert(stockMovements).values([
      {
        productId: hasic.id,
        warehouseId: hradec.id,
        movementType: "ORDER_RESERVE",
        deltaQuantity: 0,
        deltaReserved: 2,
        quantityAfter: 11,
        reservedAfter: 2,
        orderId: shippedOrder2.id,
        reason: "Rezervace pro objednávku OBJ-2026-0003"
      },
      {
        productId: hasic.id,
        warehouseId: hradec.id,
        movementType: "ORDER_SHIP",
        deltaQuantity: -2,
        deltaReserved: -2,
        quantityAfter: 9,
        reservedAfter: 0,
        orderId: shippedOrder2.id,
        reason: "Expedice objednávky OBJ-2026-0003"
      }
    ]);
  });

  return true;
}
