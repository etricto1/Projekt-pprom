import { Router } from "express";
import { z } from "zod";
import type { ReportService } from "../../services/index.js";
import { asyncHandler } from "../middleware/error-handler.js";

export function createReportsRouter(reportService: ReportService): Router {
  const router = Router();

  router.get(
    "/dashboard",
    asyncHandler(async (_req, res) => {
      const summary = await reportService.getDashboardSummary();
      res.json(summary);
    })
  );

  router.get(
    "/low-stock",
    asyncHandler(async (_req, res) => {
      const items = await reportService.getLowStockAlerts();
      res.json(items);
    })
  );

  router.get(
    "/monthly-revenue",
    asyncHandler(async (req, res) => {
      const now = new Date();
      const year = req.query.year
        ? z.coerce.number().int().min(2000).max(2100).parse(req.query.year)
        : now.getUTCFullYear();
      const month = req.query.month
        ? z.coerce.number().int().min(1).max(12).parse(req.query.month)
        : now.getUTCMonth() + 1;

      const report = await reportService.getMonthlyRevenue(year, month);
      res.json(report);
    })
  );

  return router;
}
