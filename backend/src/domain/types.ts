export type OrderStatus = "CONFIRMED" | "SHIPPED" | "CANCELLED";

export type MovementType =
  | "RECEIPT"
  | "ORDER_RESERVE"
  | "ORDER_SHIP"
  | "ORDER_RELEASE"
  | "TRANSFER_OUT"
  | "TRANSFER_IN"
  | "INVENTORY_ADJUST";

export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
  color: string;
}

export interface WarehouseDto {
  id: number;
  code: string;
  name: string;
  location: string;
  isPrimary: boolean;
}

export interface WarehouseStockDto {
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
}

export type StockHealthStatus = "OUT_OF_STOCK" | "LOW" | "OK";

export interface ProductDto {
  id: number;
  sku: string;
  name: string;
  description: string;
  purchasePrice: number;
  sellingPrice: number;
  minStock: number;
  isActive: boolean;
  categories: CategoryDto[];
  stockByWarehouse: WarehouseStockDto[];
  totalQuantity: number;
  totalReserved: number;
  totalAvailable: number;
  healthStatus: StockHealthStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDto {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  note: string;
  createdAt: string;
  orderCount?: number;
}

export interface OrderAllocationDto {
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
}

export interface OrderItemDto {
  id: number;
  productId: number;
  productName: string;
  productSku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  allocations: OrderAllocationDto[];
}

export interface OrderDto {
  id: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  customerEmail: string;
  status: OrderStatus;
  note: string;
  totalAmount: number;
  orderedAt: string;
  shippedAt: string | null;
  cancelledAt: string | null;
  items: OrderItemDto[];
}

export interface StockMovementDto {
  id: number;
  productId: number;
  productSku: string;
  productName: string;
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  movementType: MovementType;
  deltaQuantity: number;
  deltaReserved: number;
  quantityAfter: number;
  reservedAfter: number;
  availableAfter: number;
  orderId: number | null;
  orderNumber: string | null;
  transferId: number | null;
  reason: string;
  createdAt: string;
}

export interface LowStockAlertDto {
  productId: number;
  sku: string;
  name: string;
  minStock: number;
  totalQuantity: number;
  totalReserved: number;
  totalAvailable: number;
  deficit: number;
  recommendedReorder: number;
  healthStatus: StockHealthStatus;
  stockByWarehouse: WarehouseStockDto[];
}

export interface CategoryRevenueItemDto {
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  unitsSold: number;
  orderCount: number;
  revenue: number;
}

export interface MonthlyRevenueReportDto {
  year: number;
  month: number;
  totalUniqueRevenue: number;
  totalShippedOrders: number;
  byCategory: CategoryRevenueItemDto[];
}

export interface DashboardSummaryDto {
  totalProducts: number;
  outOfStockCount: number;
  lowStockCount: number;
  pendingOrdersCount: number;
  shippedThisMonthCount: number;
  monthlyRevenue: number;
  lowStockItems: LowStockAlertDto[];
  recentMovements: StockMovementDto[];
}

export function centsToCzk(cents: number): number {
  return Math.round(cents) / 100;
}

export function czkToCents(czk: number): number {
  return Math.round(czk * 100);
}

export function computeHealthStatus(totalAvailable: number, minStock: number): StockHealthStatus {
  if (totalAvailable <= 0) return "OUT_OF_STOCK";
  if (totalAvailable < minStock) return "LOW";
  return "OK";
}
