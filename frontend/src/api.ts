import type {
  Category,
  Customer,
  DashboardSummary,
  MonthlyRevenueReport,
  MovementType,
  Order,
  OrderStatus,
  Product,
  StockMovement,
  Warehouse
} from "./types";

const BASE = import.meta.env.VITE_API_URL ?? "/api";

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  if (!res.ok) {
    let payload: { message?: string; error?: string } = {};
    try {
      payload = await res.json();
    } catch {
      // ignore json parse error
    }
    throw new ApiError(
      payload.message ?? `Chyba požadavku (${res.status})`,
      payload.error ?? "HTTP_ERROR",
      res.status
    );
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  getDashboard: () => request<DashboardSummary>("/reports/dashboard"),
  getMonthlyRevenue: (year: number, month: number) =>
    request<MonthlyRevenueReport>(`/reports/monthly-revenue?year=${year}&month=${month}`),

  listWarehouses: () => request<Warehouse[]>("/warehouses"),
  listCategories: () => request<Category[]>("/categories"),
  createCategory: (data: { name: string; color?: string }) =>
    request<Category>("/categories", { method: "POST", body: JSON.stringify(data) }),

  listProducts: (params?: { search?: string; categoryId?: number }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.categoryId) qs.set("categoryId", String(params.categoryId));
    const q = qs.toString();
    return request<Product[]>(`/products${q ? `?${q}` : ""}`);
  },
  createProduct: (data: {
    sku: string;
    name: string;
    description: string;
    purchasePrice: number;
    sellingPrice: number;
    minStock: number;
    categoryIds: number[];
  }) => request<Product>("/products", { method: "POST", body: JSON.stringify(data) }),
  updateProduct: (
    id: number,
    data: Partial<{
      sku: string;
      name: string;
      description: string;
      purchasePrice: number;
      sellingPrice: number;
      minStock: number;
      isActive: boolean;
      categoryIds: number[];
    }>
  ) => request<Product>(`/products/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  receiveStock: (data: {
    productId: number;
    warehouseId: number;
    quantity: number;
    reason?: string;
  }) => request("/stock/receipt", { method: "POST", body: JSON.stringify(data) }),
  transferStock: (data: {
    productId: number;
    fromWarehouseId: number;
    toWarehouseId: number;
    quantity: number;
    note?: string;
  }) => request("/stock/transfer", { method: "POST", body: JSON.stringify(data) }),
  adjustInventory: (data: {
    productId: number;
    warehouseId: number;
    countedQuantity: number;
    reason: string;
  }) => request("/stock/adjust", { method: "POST", body: JSON.stringify(data) }),
  listMovements: (params?: {
    productId?: number;
    warehouseId?: number;
    movementType?: MovementType;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.productId) qs.set("productId", String(params.productId));
    if (params?.warehouseId) qs.set("warehouseId", String(params.warehouseId));
    if (params?.movementType) qs.set("movementType", params.movementType);
    if (params?.limit) qs.set("limit", String(params.limit));
    const q = qs.toString();
    return request<StockMovement[]>(`/stock/movements${q ? `?${q}` : ""}`);
  },

  listCustomers: (search?: string) => {
    const q = search ? `?search=${encodeURIComponent(search)}` : "";
    return request<Customer[]>(`/customers${q}`);
  },
  createCustomer: (data: {
    name: string;
    email: string;
    phone?: string;
    address?: string;
    note?: string;
  }) => request<Customer>("/customers", { method: "POST", body: JSON.stringify(data) }),
  updateCustomer: (
    id: number,
    data: Partial<{ name: string; email: string; phone: string; address: string; note: string }>
  ) => request<Customer>(`/customers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  listOrders: (params?: { status?: OrderStatus; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.search) qs.set("search", params.search);
    const q = qs.toString();
    return request<Order[]>(`/orders${q ? `?${q}` : ""}`);
  },
  createOrder: (data: {
    customerId: number;
    note?: string;
    items: Array<{ productId: number; quantity: number; preferredWarehouseId?: number }>;
  }) => request<Order>("/orders", { method: "POST", body: JSON.stringify(data) }),
  shipOrder: (id: number) => request<Order>(`/orders/${id}/ship`, { method: "POST" }),
  cancelOrder: (id: number, reason?: string) =>
    request<Order>(`/orders/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason })
    })
};
