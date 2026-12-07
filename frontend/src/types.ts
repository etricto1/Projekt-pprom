export type OrderStatus = "CONFIRMED" | "SHIPPED" | "CANCELLED";

export type MovementType =
  | "RECEIPT"
  | "ORDER_RESERVE"
  | "ORDER_SHIP"
  | "ORDER_RELEASE"
  | "TRANSFER_OUT"
  | "TRANSFER_IN"
  | "INVENTORY_ADJUST";

export type StockHealthStatus = "OUT_OF_STOCK" | "LOW" | "OK";

export interface Category {
  id: number;
  name: string;
  slug: string;
  color: string;
}

export interface Warehouse {
  id: number;
  code: string;
  name: string;
  location: string;
  isPrimary: boolean;
}

export interface WarehouseStock {
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  purchasePrice: number;
  sellingPrice: number;
  minStock: number;
  isActive: boolean;
  categories: Category[];
  stockByWarehouse: WarehouseStock[];
  totalQuantity: number;
  totalReserved: number;
  totalAvailable: number;
  healthStatus: StockHealthStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  note: string;
  createdAt: string;
  orderCount?: number;
}

export interface OrderAllocation {
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
}

export interface OrderItem {
  id: number;
  productId: number;
  productName: string;
  productSku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  allocations: OrderAllocation[];
}

export interface Order {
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
  items: OrderItem[];
}

export interface StockMovement {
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

export interface LowStockAlert {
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
  stockByWarehouse: WarehouseStock[];
}

export interface CategoryRevenueItem {
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  unitsSold: number;
  orderCount: number;
  revenue: number;
}

export interface MonthlyRevenueReport {
  year: number;
  month: number;
  totalUniqueRevenue: number;
  totalShippedOrders: number;
  byCategory: CategoryRevenueItem[];
}

export interface DashboardSummary {
  totalProducts: number;
  outOfStockCount: number;
  lowStockCount: number;
  pendingOrdersCount: number;
  shippedThisMonthCount: number;
  monthlyRevenue: number;
  lowStockItems: LowStockAlert[];
  recentMovements: StockMovement[];
}
