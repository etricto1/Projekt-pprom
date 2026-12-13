import { AlertTriangle, ArrowRight, BellRing, History, PackageCheck, PlusCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { DashboardSummary, LowStockAlert } from "../types";
import { formatCzk, formatDateTime, HEALTH_META, MOVEMENT_META } from "../utils/format";

interface DashboardPageProps {
  refreshKey: number;
  onQuickReceive: (alert: LowStockAlert) => void;
  onNavigateOrders: () => void;
  onNavigateMovements: (productId?: number) => void;
}

export function DashboardPage({
  refreshKey,
  onQuickReceive,
  onNavigateOrders,
  onNavigateMovements
}: DashboardPageProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard()
      .then((data) => {
        if (active) {
          setSummary(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Chyba načítání přehledu");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (loading && !summary) {
    return <div className="card">Načítám přehled skladu…</div>;
  }

  if (error || !summary) {
    return <div className="alert alert-error">{error ?? "Nepodařilo se načíst přehled."}</div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Upozornění ze skladu</h1>
          <p className="page-subtitle">
            Rychlý přehled zásob v Hradci i Třebechovicích, doobjednávek a čekajících balíků.
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        <div className={`kpi-card ${summary.outOfStockCount > 0 ? "danger" : "success"}`}>
          <div className="kpi-label">Vyprodáno (0 ks)</div>
          <div className="kpi-value" style={{ color: summary.outOfStockCount > 0 ? "var(--red)" : "var(--green)" }}>
            {summary.outOfStockCount}
          </div>
          <div className="kpi-hint">Nutno ihned doobjednat</div>
        </div>

        <div className={`kpi-card ${summary.lowStockCount > 0 ? "warning" : "success"}`}>
          <div className="kpi-label">Pod minimem</div>
          <div className="kpi-value" style={{ color: summary.lowStockCount > 0 ? "var(--amber)" : "var(--green)" }}>
            {summary.lowStockCount}
          </div>
          <div className="kpi-hint">Celkem pod minimální zásobou</div>
        </div>

        <div className="kpi-card info" style={{ cursor: "pointer" }} onClick={onNavigateOrders}>
          <div className="kpi-label">Čeká na expedici</div>
          <div className="kpi-value" style={{ color: "var(--blue)" }}>
            {summary.pendingOrdersCount}
          </div>
          <div className="kpi-hint">Klikni pro seznam objednávek</div>
        </div>

        <div className="kpi-card success">
          <div className="kpi-label">Obrat tento měsíc</div>
          <div className="kpi-value">{formatCzk(summary.monthlyRevenue)}</div>
          <div className="kpi-hint">{summary.shippedThisMonthCount} expedovaných objednávek</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <BellRing size={20} color="#dc2626" />
            Produkty pod minimální zásobou — co doobjednat
          </h2>
          <span className="badge badge-red">{summary.lowStockItems.length} položek</span>
        </div>

        {summary.lowStockItems.length === 0 ? (
          <div style={{ color: "var(--green)", fontWeight: 600 }}>
            <PackageCheck size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />
            Všechny aktivní produkty jsou nad minimální zásobou.
          </div>
        ) : (
          <>
            <div className="table-wrap desktop-table">
              <table>
                <thead>
                  <tr>
                    <th>Stav</th>
                    <th>Produkt</th>
                    <th>Po skladech (volné / fyz.)</th>
                    <th>Volné vs. Min.</th>
                    <th>Doporučeno doobjednat</th>
                    <th>Akce</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.lowStockItems.map((item) => {
                    const meta = HEALTH_META[item.healthStatus];
                    return (
                      <tr
                        key={item.productId}
                        className={item.healthStatus === "OUT_OF_STOCK" ? "row-danger" : "row-warning"}
                      >
                        <td>
                          <span className={`badge ${meta.badgeClass}`}>
                            <AlertTriangle size={12} />
                            {meta.label}
                          </span>
                        </td>
                        <td>
                          <strong>{item.name}</strong>
                          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{item.sku}</div>
                        </td>
                        <td>
                          <div className="stock-box">
                            {item.stockByWarehouse.map((w) => (
                              <span key={w.warehouseId}>
                                <strong>{w.warehouseCode === "HRADEC" ? "Hradec" : "Třebechovice"}:</strong>{" "}
                                {w.availableQuantity} ks volných ({w.quantity} fyz.)
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <strong>{item.totalAvailable}</strong> / {item.minStock} ks
                        </td>
                        <td>
                          <strong style={{ color: "var(--accent)" }}>+{item.recommendedReorder} ks</strong>
                        </td>
                        <td>
                          <div className="actions-cell">
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => onQuickReceive(item)}
                            >
                              <PlusCircle size={14} /> Naskladnit
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onNavigateMovements(item.productId)}
                            >
                              <History size={14} /> Pohyby
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-only">
              {summary.lowStockItems.map((item) => {
                const meta = HEALTH_META[item.healthStatus];
                return (
                  <div
                    key={item.productId}
                    className={`mobile-card ${item.healthStatus === "OUT_OF_STOCK" ? "danger" : "warning"}`}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <div>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{item.sku}</div>
                      </div>
                      <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
                    </div>
                    <div style={{ margin: "0.5rem 0", fontSize: "0.86rem" }}>
                      Volné: <strong>{item.totalAvailable} ks</strong> (min. {item.minStock} ks) · Doobjednat:{" "}
                      <strong style={{ color: "var(--accent)" }}>+{item.recommendedReorder} ks</strong>
                    </div>
                    <div className="actions-cell">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onQuickReceive(item)}
                      >
                        <PlusCircle size={14} /> Naskladnit
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onNavigateMovements(item.productId)}
                      >
                        <History size={14} /> Pohyby
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <History size={20} />
            Poslední pohyby na skladech
          </h2>
          <button type="button" className="btn btn-sm" onClick={() => onNavigateMovements()}>
            Všechny pohyby <ArrowRight size={14} />
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Datum</th>
                <th>Produkt</th>
                <th>Sklad</th>
                <th>Typ</th>
                <th>Změna</th>
                <th>Stav po</th>
                <th>Důvod / Odkaz</th>
              </tr>
            </thead>
            <tbody>
              {summary.recentMovements.map((m) => {
                const meta = MOVEMENT_META[m.movementType];
                return (
                  <tr key={m.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{formatDateTime(m.createdAt)}</td>
                    <td>
                      <strong>{m.productName}</strong>
                      <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>{m.productSku}</div>
                    </td>
                    <td>{m.warehouseName}</td>
                    <td>
                      <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
                    </td>
                    <td>
                      {m.deltaQuantity !== 0 && (
                        <strong style={{ color: m.deltaQuantity > 0 ? "var(--green)" : "var(--red)" }}>
                          {m.deltaQuantity > 0 ? `+${m.deltaQuantity}` : m.deltaQuantity} ks
                        </strong>
                      )}
                      {m.deltaReserved !== 0 && (
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          rez. {m.deltaReserved > 0 ? `+${m.deltaReserved}` : m.deltaReserved}
                        </div>
                      )}
                    </td>
                    <td>
                      {m.quantityAfter} fyz. ({m.availableAfter} vol.)
                    </td>
                    <td>{m.reason}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
