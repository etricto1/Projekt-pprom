import cors from "cors";
import express, { type Express } from "express";
import type { ServiceContainer } from "../services/index.js";
import { errorHandler } from "./middleware/error-handler.js";
import { createCatalogRouter } from "./routes/catalog.routes.js";
import { createCustomersRouter } from "./routes/customers.routes.js";
import { createOrdersRouter } from "./routes/orders.routes.js";
import { createReportsRouter } from "./routes/reports.routes.js";
import { createStockRouter } from "./routes/stock.routes.js";

export function createApp(services: ServiceContainer): Express {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", app: "drevenka-warehouse" });
  });

  app.use("/api", createCatalogRouter(services.catalog));
  app.use("/api/stock", createStockRouter(services.stock));
  app.use("/api/customers", createCustomersRouter(services.customers));
  app.use("/api/orders", createOrdersRouter(services.orders));
  app.use("/api/reports", createReportsRouter(services.reports));

  app.use(errorHandler);
  return app;
}
