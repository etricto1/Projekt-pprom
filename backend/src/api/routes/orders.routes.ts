import { Router } from "express";
import { z } from "zod";
import type { OrderStatus } from "../../domain/types.js";
import type { OrderService } from "../../services/index.js";
import { asyncHandler } from "../middleware/error-handler.js";

const createOrderSchema = z.object({
  customerId: z.number().int().positive(),
  note: z.string().max(1000).optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().positive(),
        preferredWarehouseId: z.number().int().positive().optional()
      })
    )
    .min(1, "Objednávka musí obsahovat alespoň jednu položku")
});

const cancelOrderSchema = z.object({
  reason: z.string().max(500).optional()
});

export function createOrdersRouter(orderService: OrderService): Router {
  const router = Router();

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const status =
        typeof req.query.status === "string" && req.query.status !== ""
          ? (req.query.status as OrderStatus)
          : undefined;
      const customerId =
        typeof req.query.customerId === "string" && req.query.customerId !== ""
          ? z.coerce.number().int().positive().parse(req.query.customerId)
          : undefined;
      const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;

      const items = await orderService.listOrders({ status, customerId, search });
      res.json(items);
    })
  );

  router.get(
    "/:id",
    asyncHandler(async (req, res) => {
      const id = z.coerce.number().int().positive().parse(req.params.id);
      const item = await orderService.getOrder(id);
      res.json(item);
    })
  );

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const parsed = createOrderSchema.parse(req.body);
      const created = await orderService.createOrder(parsed);
      res.status(201).json(created);
    })
  );

  router.post(
    "/:id/ship",
    asyncHandler(async (req, res) => {
      const id = z.coerce.number().int().positive().parse(req.params.id);
      const updated = await orderService.shipOrder(id);
      res.json(updated);
    })
  );

  router.post(
    "/:id/cancel",
    asyncHandler(async (req, res) => {
      const id = z.coerce.number().int().positive().parse(req.params.id);
      const parsed = cancelOrderSchema.parse(req.body ?? {});
      const updated = await orderService.cancelOrder(id, parsed.reason);
      res.json(updated);
    })
  );

  return router;
}
