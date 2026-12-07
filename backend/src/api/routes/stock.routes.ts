import { Router } from "express";
import { z } from "zod";
import type { MovementType } from "../../domain/types.js";
import type { StockService } from "../../services/index.js";
import { asyncHandler } from "../middleware/error-handler.js";

const receiptSchema = z.object({
  productId: z.number().int().positive(),
  warehouseId: z.number().int().positive(),
  quantity: z.number().int().positive(),
  reason: z.string().max(500).optional()
});

const transferSchema = z.object({
  productId: z.number().int().positive(),
  fromWarehouseId: z.number().int().positive(),
  toWarehouseId: z.number().int().positive(),
  quantity: z.number().int().positive(),
  note: z.string().max(500).optional()
});

const adjustSchema = z.object({
  productId: z.number().int().positive(),
  warehouseId: z.number().int().positive(),
  countedQuantity: z.number().int().nonnegative(),
  reason: z.string().min(1, "Důvod inventurní korekce je povinný").max(500)
});

export function createStockRouter(stockService: StockService): Router {
  const router = Router();

  router.post(
    "/receipt",
    asyncHandler(async (req, res) => {
      const parsed = receiptSchema.parse(req.body);
      const result = await stockService.receiveStock(parsed);
      res.status(201).json(result);
    })
  );

  router.post(
    "/transfer",
    asyncHandler(async (req, res) => {
      const parsed = transferSchema.parse(req.body);
      const result = await stockService.transferStock(parsed);
      res.status(201).json(result);
    })
  );

  router.post(
    "/adjust",
    asyncHandler(async (req, res) => {
      const parsed = adjustSchema.parse(req.body);
      const result = await stockService.adjustInventory(parsed);
      res.status(201).json(result);
    })
  );

  router.get(
    "/movements",
    asyncHandler(async (req, res) => {
      const productId =
        typeof req.query.productId === "string" && req.query.productId !== ""
          ? z.coerce.number().int().positive().parse(req.query.productId)
          : undefined;
      const warehouseId =
        typeof req.query.warehouseId === "string" && req.query.warehouseId !== ""
          ? z.coerce.number().int().positive().parse(req.query.warehouseId)
          : undefined;
      const movementType =
        typeof req.query.movementType === "string" && req.query.movementType !== ""
          ? (req.query.movementType as MovementType)
          : undefined;
      const limit =
        typeof req.query.limit === "string" && req.query.limit !== ""
          ? z.coerce.number().int().min(1).max(500).parse(req.query.limit)
          : 100;

      const items = await stockService.listMovements({
        productId,
        warehouseId,
        movementType,
        limit
      });
      res.json(items);
    })
  );

  return router;
}
