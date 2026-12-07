import { Router } from "express";
import { z } from "zod";
import type { CustomerService } from "../../services/index.js";
import { asyncHandler } from "../middleware/error-handler.js";

const createCustomerSchema = z.object({
  name: z.string().min(1, "Jméno zákazníka je povinné").max(180),
  email: z.string().email("Neplatný formát e-mailu").max(180),
  phone: z.string().max(40).optional(),
  address: z.string().max(500).optional(),
  note: z.string().max(1000).optional()
});

const updateCustomerSchema = z.object({
  name: z.string().min(1).max(180).optional(),
  email: z.string().email().max(180).optional(),
  phone: z.string().max(40).optional(),
  address: z.string().max(500).optional(),
  note: z.string().max(1000).optional()
});

export function createCustomersRouter(customerService: CustomerService): Router {
  const router = Router();

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;
      const items = await customerService.listCustomers(search);
      res.json(items);
    })
  );

  router.get(
    "/:id",
    asyncHandler(async (req, res) => {
      const id = z.coerce.number().int().positive().parse(req.params.id);
      const item = await customerService.getCustomer(id);
      res.json(item);
    })
  );

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const parsed = createCustomerSchema.parse(req.body);
      const created = await customerService.createCustomer(parsed);
      res.status(201).json(created);
    })
  );

  router.patch(
    "/:id",
    asyncHandler(async (req, res) => {
      const id = z.coerce.number().int().positive().parse(req.params.id);
      const parsed = updateCustomerSchema.parse(req.body);
      const updated = await customerService.updateCustomer(id, parsed);
      res.json(updated);
    })
  );

  router.delete(
    "/:id",
    asyncHandler(async (req, res) => {
      const id = z.coerce.number().int().positive().parse(req.params.id);
      await customerService.deleteCustomer(id);
      res.status(204).end();
    })
  );

  return router;
}
