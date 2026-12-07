import type { MovementType, OrderStatus, StockHealthStatus } from "../types";

export function formatCzk(amount: number): string {
  return new Intl.NumberFormat("cs-CZ", {
    style: "currency",
    currency: "CZK",
    maximumFractionDigits: 2
  }).format(amount);
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("cs-CZ", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(iso));
}

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; badgeClass: string }> = {
  CONFIRMED: { label: "Potvrzeno (čeká na expedici)", badgeClass: "badge-amber" },
  SHIPPED: { label: "Expedováno", badgeClass: "badge-green" },
  CANCELLED: { label: "Stornováno", badgeClass: "badge-gray" }
};

export const HEALTH_META: Record<StockHealthStatus, { label: string; badgeClass: string }> = {
  OUT_OF_STOCK: { label: "Vyprodáno", badgeClass: "badge-red" },
  LOW: { label: "Pod minimem", badgeClass: "badge-amber" },
  OK: { label: "Skladem OK", badgeClass: "badge-green" }
};

export const MOVEMENT_META: Record<MovementType, { label: string; badgeClass: string }> = {
  RECEIPT: { label: "Příjem na sklad", badgeClass: "badge-green" },
  ORDER_RESERVE: { label: "Rezervace (obj.)", badgeClass: "badge-amber" },
  ORDER_SHIP: { label: "Výdej (expedice)", badgeClass: "badge-red" },
  ORDER_RELEASE: { label: "Uvolnění rezervace", badgeClass: "badge-gray" },
  TRANSFER_OUT: { label: "Přesun – výdej", badgeClass: "badge-blue" },
  TRANSFER_IN: { label: "Přesun – příjem", badgeClass: "badge-blue" },
  INVENTORY_ADJUST: { label: "Inventurní korekce", badgeClass: "badge-amber" }
};
