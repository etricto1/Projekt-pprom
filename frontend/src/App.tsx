import {
  BarChart3,
  Bell,
  Boxes,
  History,
  Package,
  ShoppingCart,
  Users
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { ToastStack, type ToastMessage } from "./components/Toast";
import { CatalogPage } from "./pages/CatalogPage";
import { CustomersPage } from "./pages/CustomersPage";
import { DashboardPage } from "./pages/DashboardPage";
import { MovementsPage } from "./pages/MovementsPage";
import { OrdersPage } from "./pages/OrdersPage";
import { ReportsPage } from "./pages/ReportsPage";
import type { LowStockAlert } from "./types";

type TabId = "dashboard" | "catalog" | "orders" | "movements" | "customers" | "reports";

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [refreshKey, setRefreshKey] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [alertCount, setAlertCount] = useState(0);
  const [movementProductId, setMovementProductId] = useState<number | undefined>(undefined);
  const [externalReceive, setExternalReceive] = useState<{
    productId: number;
    suggestedQty: number;
  } | null>(null);

  const notify = useCallback((type: "success" | "error", text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    api
      .getDashboard()
      .then((d) => setAlertCount(d.lowStockItems.length))
      .catch(() => {
        // handled inside pages
      });
  }, [refreshKey]);

  const handleQuickReceive = (alert: LowStockAlert) => {
    setExternalReceive({ productId: alert.productId, suggestedQty: alert.recommendedReorder });
    setActiveTab("catalog");
  };

  const handleNavigateMovements = (productId?: number) => {
    setMovementProductId(productId);
    setActiveTab("movements");
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon">
              <Boxes size={22} />
            </div>
            <div>
              <div className="brand-title">Dřevěnka s.r.o.</div>
              <div className="brand-sub">Sklad Hradec & Garáž Třebechovice</div>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Hlavní navigace">
            <button
              type="button"
              className={`nav-btn ${activeTab === "dashboard" ? "active" : ""}`}
              onClick={() => setActiveTab("dashboard")}
            >
              <Bell size={16} /> Upozornění
              {alertCount > 0 && <span className="nav-badge">{alertCount}</span>}
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === "catalog" ? "active" : ""}`}
              onClick={() => setActiveTab("catalog")}
            >
              <Package size={16} /> Produkty & sklady
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === "orders" ? "active" : ""}`}
              onClick={() => setActiveTab("orders")}
            >
              <ShoppingCart size={16} /> Objednávky
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === "movements" ? "active" : ""}`}
              onClick={() => {
                setMovementProductId(undefined);
                setActiveTab("movements");
              }}
            >
              <History size={16} /> Pohyby
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === "customers" ? "active" : ""}`}
              onClick={() => setActiveTab("customers")}
            >
              <Users size={16} /> Zákazníci
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === "reports" ? "active" : ""}`}
              onClick={() => setActiveTab("reports")}
            >
              <BarChart3 size={16} /> Měsíční obrat
            </button>
          </nav>
        </div>
      </header>

      <main className="main-content">
        {activeTab === "dashboard" && (
          <DashboardPage
            refreshKey={refreshKey}
            onQuickReceive={handleQuickReceive}
            onNavigateOrders={() => setActiveTab("orders")}
            onNavigateMovements={handleNavigateMovements}
          />
        )}
        {activeTab === "catalog" && (
          <CatalogPage
            refreshKey={refreshKey}
            onDataChanged={triggerRefresh}
            onNotify={notify}
            onNavigateMovements={handleNavigateMovements}
            externalReceiveProduct={externalReceive}
            onClearExternalReceive={() => setExternalReceive(null)}
          />
        )}
        {activeTab === "orders" && (
          <OrdersPage
            refreshKey={refreshKey}
            onDataChanged={triggerRefresh}
            onNotify={notify}
          />
        )}
        {activeTab === "movements" && (
          <MovementsPage refreshKey={refreshKey} initialProductId={movementProductId} />
        )}
        {activeTab === "customers" && (
          <CustomersPage
            refreshKey={refreshKey}
            onDataChanged={triggerRefresh}
            onNotify={notify}
          />
        )}
        {activeTab === "reports" && <ReportsPage refreshKey={refreshKey} />}
      </main>

      <ToastStack items={toasts} />
    </div>
  );
}
export default App;
