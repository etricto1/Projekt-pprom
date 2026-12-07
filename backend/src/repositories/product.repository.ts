import { asc, desc, eq, ilike, inArray, or } from "drizzle-orm";
import {
  categories,
  productCategories,
  products,
  stockLevels,
  warehouses
} from "../db/schema.js";
import {
  centsToCzk,
  computeHealthStatus,
  type CategoryDto,
  type ProductDto,
  type WarehouseStockDto
} from "../domain/types.js";
import type { DbOrTx } from "./types.js";

export interface ProductFilter {
  search?: string;
  categoryId?: number;
  activeOnly?: boolean;
}

export class ProductRepository {
  constructor(private readonly db: DbOrTx) {}

  async findAll(filter: ProductFilter = {}, tx: DbOrTx = this.db): Promise<ProductDto[]> {
    let productIdsByCategory: number[] | null = null;
    if (filter.categoryId !== undefined) {
      const links = await tx
        .select({ productId: productCategories.productId })
        .from(productCategories)
        .where(eq(productCategories.categoryId, filter.categoryId));
      productIdsByCategory = links.map((l) => l.productId);
      if (productIdsByCategory.length === 0) return [];
    }

    const conditions = [];
    if (filter.activeOnly) {
      conditions.push(eq(products.isActive, true));
    }
    if (filter.search) {
      conditions.push(
        or(
          ilike(products.name, `%${filter.search}%`),
          ilike(products.sku, `%${filter.search}%`),
          ilike(products.description, `%${filter.search}%`)
        )
      );
    }
    if (productIdsByCategory !== null) {
      conditions.push(inArray(products.id, productIdsByCategory));
    }

    let query = tx.select().from(products);
    if (conditions.length > 0) {
      const { and } = await import("drizzle-orm");
      query = query.where(and(...conditions)) as typeof query;
    }

    const productRows = await query.orderBy(asc(products.name));
    return this.hydrateProducts(productRows, tx);
  }

  async findById(id: number, tx: DbOrTx = this.db): Promise<ProductDto | null> {
    const [row] = await tx.select().from(products).where(eq(products.id, id));
    if (!row) return null;
    const [hydrated] = await this.hydrateProducts([row], tx);
    return hydrated ?? null;
  }

  async findByIds(ids: number[], tx: DbOrTx = this.db): Promise<ProductDto[]> {
    if (ids.length === 0) return [];
    const rows = await tx.select().from(products).where(inArray(products.id, ids));
    return this.hydrateProducts(rows, tx);
  }

  async findBySku(sku: string, tx: DbOrTx = this.db): Promise<ProductDto | null> {
    const [row] = await tx.select().from(products).where(eq(products.sku, sku));
    if (!row) return null;
    const [hydrated] = await this.hydrateProducts([row], tx);
    return hydrated ?? null;
  }

  async create(
    data: {
      sku: string;
      name: string;
      description: string;
      purchasePriceCents: number;
      sellingPriceCents: number;
      minStock: number;
    },
    categoryIds: number[],
    warehouseIds: number[],
    tx: DbOrTx = this.db
  ): Promise<ProductDto> {
    const [inserted] = await tx
      .insert(products)
      .values({ ...data, isActive: true })
      .returning();

    if (categoryIds.length > 0) {
      await tx.insert(productCategories).values(
        categoryIds.map((categoryId) => ({
          productId: inserted.id,
          categoryId
        }))
      );
    }

    if (warehouseIds.length > 0) {
      await tx.insert(stockLevels).values(
        warehouseIds.map((warehouseId) => ({
          warehouseId,
          productId: inserted.id,
          quantity: 0,
          reservedQuantity: 0
        }))
      );
    }

    const [hydrated] = await this.hydrateProducts([inserted], tx);
    return hydrated;
  }

  async update(
    id: number,
    data: Partial<{
      sku: string;
      name: string;
      description: string;
      purchasePriceCents: number;
      sellingPriceCents: number;
      minStock: number;
      isActive: boolean;
    }>,
    categoryIds?: number[],
    tx: DbOrTx = this.db
  ): Promise<ProductDto | null> {
    const [updated] = await tx
      .update(products)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();

    if (!updated) return null;

    if (categoryIds !== undefined) {
      await tx.delete(productCategories).where(eq(productCategories.productId, id));
      if (categoryIds.length > 0) {
        await tx.insert(productCategories).values(
          categoryIds.map((categoryId) => ({
            productId: id,
            categoryId
          }))
        );
      }
    }

    const [hydrated] = await this.hydrateProducts([updated], tx);
    return hydrated;
  }

  private async hydrateProducts(
    productRows: Array<typeof products.$inferSelect>,
    tx: DbOrTx
  ): Promise<ProductDto[]> {
    if (productRows.length === 0) return [];
    const productIds = productRows.map((p) => p.id);

    const [allWarehouses, catLinks, stockRows] = await Promise.all([
      tx.select().from(warehouses).orderBy(desc(warehouses.isPrimary), asc(warehouses.id)),
      tx
        .select({
          productId: productCategories.productId,
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          color: categories.color
        })
        .from(productCategories)
        .innerJoin(categories, eq(categories.id, productCategories.categoryId))
        .where(inArray(productCategories.productId, productIds))
        .orderBy(asc(categories.name)),
      tx
        .select()
        .from(stockLevels)
        .where(inArray(stockLevels.productId, productIds))
    ]);

    const catsByProduct = new Map<number, CategoryDto[]>();
    for (const row of catLinks) {
      const list = catsByProduct.get(row.productId) ?? [];
      list.push({ id: row.id, name: row.name, slug: row.slug, color: row.color });
      catsByProduct.set(row.productId, list);
    }

    const stockByKey = new Map<string, typeof stockLevels.$inferSelect>();
    for (const s of stockRows) {
      stockByKey.set(`${s.productId}:${s.warehouseId}`, s);
    }

    return productRows.map((p) => {
      const stockByWarehouse: WarehouseStockDto[] = allWarehouses.map((w) => {
        const s = stockByKey.get(`${p.id}:${w.id}`);
        const quantity = s?.quantity ?? 0;
        const reservedQuantity = s?.reservedQuantity ?? 0;
        return {
          warehouseId: w.id,
          warehouseCode: w.code,
          warehouseName: w.name,
          quantity,
          reservedQuantity,
          availableQuantity: quantity - reservedQuantity
        };
      });

      const totalQuantity = stockByWarehouse.reduce((acc, s) => acc + s.quantity, 0);
      const totalReserved = stockByWarehouse.reduce((acc, s) => acc + s.reservedQuantity, 0);
      const totalAvailable = totalQuantity - totalReserved;

      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        description: p.description,
        purchasePrice: centsToCzk(p.purchasePriceCents),
        sellingPrice: centsToCzk(p.sellingPriceCents),
        minStock: p.minStock,
        isActive: p.isActive,
        categories: catsByProduct.get(p.id) ?? [],
        stockByWarehouse,
        totalQuantity,
        totalReserved,
        totalAvailable,
        healthStatus: computeHealthStatus(totalAvailable, p.minStock),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString()
      };
    });
  }
}
