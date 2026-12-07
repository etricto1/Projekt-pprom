import type { RepositoryContainer } from "../repositories/index.js";
import { CatalogService } from "./catalog.service.js";
import { CustomerService } from "./customer.service.js";
import { OrderService } from "./order.service.js";
import { ReportService } from "./report.service.js";
import { StockService } from "./stock.service.js";

export interface ServiceContainer {
  catalog: CatalogService;
  stock: StockService;
  customers: CustomerService;
  orders: OrderService;
  reports: ReportService;
}

export function createServices(repos: RepositoryContainer): ServiceContainer {
  return {
    catalog: new CatalogService(repos),
    stock: new StockService(repos),
    customers: new CustomerService(repos),
    orders: new OrderService(repos),
    reports: new ReportService(repos)
  };
}

export { CatalogService, CustomerService, OrderService, ReportService, StockService };
