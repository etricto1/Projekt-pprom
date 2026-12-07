import { ValidationError } from "../domain/errors.js";
import type {
  DashboardSummaryDto,
  LowStockAlertDto,
  MonthlyRevenueReportDto
} from "../domain/types.js";
import type { RepositoryContainer } from "../repositories/index.js";

export class ReportService {
  constructor(private readonly repos: RepositoryContainer) {}

  async getLowStockAlerts(): Promise<LowStockAlertDto[]> {
    const products = await this.repos.products.findAll({ activeOnly: true });
    return products
      .filter((p) => p.totalAvailable < p.minStock)
      .map((p) => {
        const deficit = Math.max(0, p.minStock - p.totalAvailable);
        // Recommend reordering at least enough to cover deficit + buffer back up to 1.5x minStock
        const recommendedReorder = Math.max(deficit, Math.ceil(p.minStock * 1.5) - p.totalAvailable);
        return {
          productId: p.id,
          sku: p.sku,
          name: p.name,
          minStock: p.minStock,
          totalQuantity: p.totalQuantity,
          totalReserved: p.totalReserved,
          totalAvailable: p.totalAvailable,
          deficit,
          recommendedReorder,
          healthStatus: p.healthStatus,
          stockByWarehouse: p.stockByWarehouse
        };
      })
      .sort((a, b) => a.totalAvailable - b.totalAvailable);
  }

  async getMonthlyRevenue(year: number, month: number): Promise<MonthlyRevenueReportDto> {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      throw new ValidationError("Neplatný rok pro měsíční přehled.");
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new ValidationError("Měsíc musí být v rozsahu 1 až 12.");
    }

    const report = await this.repos.orders.getMonthlyRevenueReport(year, month);
    return {
      year,
      month,
      ...report
    };
  }

  async getDashboardSummary(): Promise<DashboardSummaryDto> {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;

    const [products, pendingOrders, revenueReport, recentMovements] = await Promise.all([
      this.repos.products.findAll({ activeOnly: true }),
      this.repos.orders.findAll({ status: "CONFIRMED" }),
      this.getMonthlyRevenue(year, month),
      this.repos.stock.findMovements({ limit: 12 })
    ]);

    const outOfStockCount = products.filter((p) => p.healthStatus === "OUT_OF_STOCK").length;
    const lowStockCount = products.filter((p) => p.healthStatus === "LOW").length;
    const lowStockItems = await this.getLowStockAlerts();

    return {
      totalProducts: products.length,
      outOfStockCount,
      lowStockCount,
      pendingOrdersCount: pendingOrders.length,
      shippedThisMonthCount: revenueReport.totalShippedOrders,
      monthlyRevenue: revenueReport.totalUniqueRevenue,
      lowStockItems,
      recentMovements
    };
  }
}
