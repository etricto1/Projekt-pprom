import { Plus, Trash2, Truck, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { Modal } from "../components/Modal";
import type { Customer, Order, OrderStatus, Product, Warehouse } from "../types";
import { formatCzk, formatDateTime, ORDER_STATUS_META } from "../utils/format";

interface OrdersPageProps {
  refreshKey: number;
  onDataChanged: () => void;
  onNotify: (type: "success" | "error", text: string) => void;
}

export function OrdersPage({ refreshKey, onDataChanged, onNotify }: OrdersPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showNewOrder, setShowNewOrder] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listOrders({
        status: statusFilter ? (statusFilter as OrderStatus) : undefined,
        search: search.trim() || undefined
      })
      .then((rows) => {
        if (active) setOrders(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey, statusFilter, search]);

  const handleShip = async (order: Order) => {
    try {
      await api.shipOrder(order.id);
      onDataChanged();
      onNotify("success", `Objednávka ${order.orderNumber} byla expedována.`);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Chyba expedice");
    }
  };

  const handleCancel = async (order: Order) => {
    try {
      await api.cancelOrder(order.id, "Stornováno obsluhou");
      onDataChanged();
      onNotify("success", `Objednávka ${order.orderNumber} byla stornována a zásoby uvolněny.`);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Chyba storna");
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Objednávky zákazníků</h1>
          <p className="page-subtitle">
            Rezervace zásob při přijetí, odmítnutí bez zásob, fixní ceny a sledování výdejních skladů.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowNewOrder(true)}>
          <Plus size={16} /> Nová objednávka
        </button>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            type="search"
            className="input search-input"
            placeholder="Hledat podle čísla objednávky nebo zákazníka…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtr stavu objednávky"
          >
            <option value="">Všechny stavy</option>
            <option value="CONFIRMED">Potvrzené (čekají na expedici)</option>
            <option value="SHIPPED">Expedované</option>
            <option value="CANCELLED">Stornované</option>
          </select>
        </div>

        {loading ? (
          <div>Načítám objednávky…</div>
        ) : orders.length === 0 ? (
          <div style={{ color: "var(--text-muted)" }}>Žádné objednávky nenalezeny.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            {orders.map((order) => {
              const statusMeta = ORDER_STATUS_META[order.status];
              return (
                <div
                  key={order.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    padding: "1rem",
                    background: order.status === "CONFIRMED" ? "#fffdf7" : "#fff"
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      marginBottom: "0.75rem"
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: "1.05rem" }}>{order.orderNumber}</strong>
                      <span className={`badge ${statusMeta.badgeClass}`} style={{ marginLeft: 8 }}>
                        {statusMeta.label}
                      </span>
                      <div style={{ fontSize: "0.86rem", color: "var(--text-muted)", marginTop: 2 }}>
                        Zákazník: <strong>{order.customerName}</strong> ({order.customerEmail}) · Přijato:{" "}
                        {formatDateTime(order.orderedAt)}
                        {order.shippedAt && ` · Expedováno: ${formatDateTime(order.shippedAt)}`}
                        {order.cancelledAt && ` · Stornováno: ${formatDateTime(order.cancelledAt)}`}
                      </div>
                      {order.note && (
                        <div style={{ fontSize: "0.84rem", marginTop: 4 }}>Poznámka: {order.note}</div>
                      )}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "1.15rem" }}>{formatCzk(order.totalAmount)}</strong>
                      {order.status === "CONFIRMED" && (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-success"
                            onClick={() => handleShip(order)}
                          >
                            <Truck size={14} /> Expedovat
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => handleCancel(order)}
                          >
                            <XCircle size={14} /> Stornovat
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Položka</th>
                          <th>Množství</th>
                          <th>Fixní cena/ks</th>
                          <th>Celkem</th>
                          <th>Alokace skladů</th>
                        </tr>
                      </thead>
                      <tbody>
                        {order.items.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.productName}</strong>
                              <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                                {item.productSku}
                              </div>
                            </td>
                            <td>{item.quantity} ks</td>
                            <td>{formatCzk(item.unitPrice)}</td>
                            <td>
                              <strong>{formatCzk(item.lineTotal)}</strong>
                            </td>
                            <td>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                {item.allocations.map((a) => (
                                  <span key={a.warehouseId} className="badge badge-blue">
                                    {a.warehouseCode === "HRADEC" ? "Hradec" : "Třebechovice"}: {a.quantity} ks
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showNewOrder && (
        <NewOrderModal
          onClose={() => setShowNewOrder(false)}
          onCreated={(order) => {
            setShowNewOrder(false);
            onDataChanged();
            onNotify("success", `Objednávka ${order.orderNumber} byla přijata a zásoby rezervovány.`);
          }}
        />
      )}
    </div>
  );
}

function NewOrderModal({
  onClose,
  onCreated
}: {
  onClose: () => void;
  onCreated: (order: Order) => void;
}) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [customerId, setCustomerId] = useState<string>("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<
    Array<{ productId: string; quantity: string; preferredWarehouseId: string }>
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([api.listCustomers(), api.listProducts(), api.listWarehouses()]).then(
      ([custs, prods, whs]) => {
        setCustomers(custs);
        setProducts(prods.filter((p) => p.isActive));
        setWarehouses(whs);
        if (custs[0]) setCustomerId(String(custs[0].id));
        if (prods[0]) {
          setLines([{ productId: String(prods[0].id), quantity: "1", preferredWarehouseId: "" }]);
        }
      }
    );
  }, []);

  const addLine = () => {
    if (products[0]) {
      setLines((prev) => [
        ...prev,
        { productId: String(products[0].id), quantity: "1", preferredWarehouseId: "" }
      ]);
    }
  };

  const removeLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateLine = (
    idx: number,
    patch: Partial<{ productId: string; quantity: string; preferredWarehouseId: string }>
  ) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const estimatedTotal = lines.reduce((sum, l) => {
    const p = products.find((x) => x.id === Number(l.productId));
    const q = Number(l.quantity) || 0;
    return sum + (p ? p.sellingPrice * q : 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.createOrder({
        customerId: Number(customerId),
        note,
        items: lines.map((l) => ({
          productId: Number(l.productId),
          quantity: Number(l.quantity),
          preferredWarehouseId: l.preferredWarehouseId ? Number(l.preferredWarehouseId) : undefined
        }))
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Objednávku se nepodařilo vytvořit.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Nová objednávka zákazníka" onClose={onClose} wide>
      <form className="form-grid" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-row-2">
          <div className="field">
            <label>Zákazník *</label>
            <select
              className="select"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              required
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Poznámka k objednávce</label>
            <input
              className="input"
              placeholder="Např. Dárkové balení, vyzvednutí v Hradci"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <label style={{ margin: 0 }}>Položky objednávky</label>
            <button type="button" className="btn btn-sm" onClick={addLine}>
              <Plus size={14} /> Přidat položku
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {lines.map((line, idx) => {
              const prod = products.find((p) => p.id === Number(line.productId));
              return (
                <div
                  key={idx}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: "0.65rem",
                    background: "var(--surface-muted)"
                  }}
                >
                  <div className="form-row-2" style={{ marginBottom: 6 }}>
                    <div>
                      <select
                        className="select"
                        style={{ width: "100%" }}
                        value={line.productId}
                        onChange={(e) => updateLine(idx, { productId: e.target.value })}
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatCzk(p.sellingPrice)}) — volné: {p.totalAvailable} ks
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        type="number"
                        min={1}
                        className="input"
                        style={{ width: 90 }}
                        value={line.quantity}
                        onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                        required
                      />
                      <select
                        className="select"
                        style={{ flex: 1 }}
                        value={line.preferredWarehouseId}
                        onChange={(e) => updateLine(idx, { preferredWarehouseId: e.target.value })}
                      >
                        <option value="">Sklad automaticky (Hradec → Třebechovice)</option>
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            Preferovat: {w.name}
                          </option>
                        ))}
                      </select>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => removeLine(idx)}
                          aria-label="Odebrat položku"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  {prod && (
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      Dostupnost:{" "}
                      {prod.stockByWarehouse
                        .map((s) => `${s.warehouseCode === "HRADEC" ? "Hradec" : "Třebechovice"}: ${s.availableQuantity} ks`)
                        .join(" · ")}{" "}
                      (celkem volných {prod.totalAvailable} ks)
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
          <span style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
            Cena bude při přijetí pevně zafixována.
          </span>
          <strong style={{ fontSize: "1.1rem" }}>Celkem: {formatCzk(estimatedTotal)}</strong>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Zrušit
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting || lines.length === 0}>
            {submitting ? "Ověřuji zásoby…" : "Přijmout objednávku"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
