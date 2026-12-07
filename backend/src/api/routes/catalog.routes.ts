import { Router } from "express";
import { z } from "zod";
import type { CatalogService } from "../../services/index.js";
import { asyncHandler } from "../middleware/error-handler.js";

const createCategorySchema = z.object({
  name: z.string().min(1, "Název kategorie je povinný").max(120),
  color: z.string().max(20).optional()
});

const createProductSchema = z.object({
  sku: z.string().min(1, "Kód (SKU) je povinný").max(64),
  name: z.string().min(1, "Název produktu je povinný").max(200),
  description: z.string().max(2000).optional(),
  purchasePrice: z.number().nonnegative(),
  sellingPrice: z.number().nonnegative(),
  minStock: z.number().int().nonnegative(),
  categoryIds: z.array(z.number().int().positive()).default([])
});

const updateProductSchema = z.object({
  sku: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  purchasePrice: z.number().nonnegative().optional(),
  sellingPrice: z.number().nonnegative().optional(),
  minStock: z.number().int().nonnegative().optional(),
  isActive: z.boolean().optional(),
  categoryIds: z.array(z.number().int().positive()).optional()
});

export function createCatalogRouter(catalogService: CatalogService): Router {
  const router = Router();

  router.get(
    "/categories",
    asyncHandler(async (_req, res) => {
      const items = await catalogService.listCategories();
      res.json(items);
    })
  );

  router.post(
    "/categories",
    asyncHandler(async (req, res) => {
      const parsed = createCategorySchema.parse(req.body);
      const created = await catalogService.createCategory(parsed);
      res.status(201).json(created);
    })
  );

  router.get(
    "/warehouses",
    asyncHandler(async (_req, res) => {
      const items = await catalogService.listWarehouses();
      res.json(items);
    })
  );

  router.get(
    "/products",
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;
      const categoryIdRaw = typeof req.query.categoryId === "string" ? Number(req.query.categoryId) : undefined;
      const categoryId =
        categoryIdRaw !== undefined && Number.isInteger(categoryIdRaw) && categoryIdRaw > 0
          ? categoryIdRaw
          : undefined;
      const activeOnly = req.query.activeOnly === "true";

      const items = await catalogService.listProducts({ search, categoryId, activeOnly });
      res.json(items);
    })
  );

  router.get(
    "/products/:id",
    asyncHandler(async (req, res) => {
      const id = z.coerce.number().int().positive().parse(req.params.id);
      const item = await catalogService.getProduct(id);
      res.json(item);
    })
  );

  router.post(
    "/products",
    asyncHandler(async (req, res) => {
      const parsed = createProductSchema.parse(req.body);
      const created = await catalogService.createProduct(parsed);
      res.status(201).json(created);
    })
  );

  router.patch(
    "/products/:id",
    asyncHandler(async (req, res) => {
      const id = z.coerce.number().int().positive().parse(req.params.id);
      const parsed = updateProductSchema.parse(req.body);
      const updated = await catalogService.updateProduct(id, parsed);
      res.json(updated);
    })
  );

  return router;
}
