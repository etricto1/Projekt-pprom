import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { MovementType, Product, StockMovement, Warehouse } from "../types";
import { formatDateTime, MOVEMENT_META } from "../utils/format";

interface MovementsPageProps {
  refreshKey: number;
  initialProductId?: number;
}

export function MovementsPage({ refreshKey, initialProductId }: MovementsPageProps) {
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [productId, setProductId] = useState<string>(initialProductId ? String(initialProductId) : "");
  const [warehouseId, setWarehouseId] = useState<string>("");
  const [movementType, setMovementType] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (initialProductId !== undefined) {
      setProductId(String(initialProductId));
    }
  }, [initialProductId]);

  useEffect(() => {
    Promise.all([api.listProducts(), api.listWarehouses()]).then(([prods, whs]) => {
      setProducts(prods);
      setWarehouses(whs);
    });
  }, [refreshKey]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listMovements({
        productId: productId ? Number(productId) : undefined,
        warehouseId: warehouseId ? Number(warehouseId) : undefined,
        movementType: movementType ? (movementType as MovementType) : undefined,
        limit: 150
      })
      .then((rows) => {
        if (active) setMovements(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey, productId, warehouseId, movementType]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Historie pohybů zásob</h1>
          <p className="page-subtitle">
            Kompletní auditní deník: „Proč jich je sedmnáct a ne dvacet“ a ze kterého skladu se vydalo.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <select
            className="select"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            aria-label="Filtr produktu"
          >
            <option value="">Všechny produkty</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>

          <select
            className="select"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            aria-label="Filtr skladu"
          >
            <option value="">Všechny sklady</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={movementType}
            onChange={(e) => setMovementType(e.target.value)}
            aria-label="Filtr typu pohybu"
          >
            <option value="">Všechny typy pohybů</option>
            {Object.entries(MOVEMENT_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          {(productId || warehouseId || movementType) && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setProductId("");
                setWarehouseId("");
                setMovementType("");
              }}
            >
              Zrušit filtry
            </button>
          )}
        </div>

        {loading ? (
          <div>Načítám pohyby…</div>
        ) : movements.length === 0 ? (
          <div style={{ color: "var(--text-muted)" }}>
            <History size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />
            Žádné pohyby neodpovídají vybranému filtru.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Čas</th>
                  <th>Produkt</th>
                  <th>Sklad</th>
                  <th>Typ pohybu</th>
                  <th>Fyzická změna</th>
                  <th>Změna rezervací</th>
                  <th>Stav po pohybu</th>
                  <th>Důvod / Objednávka</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => {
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
                        {m.deltaQuantity === 0 ? (
                          <span style={{ color: "var(--text-muted)" }}>0</span>
                        ) : (
                          <strong style={{ color: m.deltaQuantity > 0 ? "var(--green)" : "var(--red)" }}>
                            {m.deltaQuantity > 0 ? `+${m.deltaQuantity}` : m.deltaQuantity} ks
                          </strong>
                        )}
                      </td>
                      <td>
                        {m.deltaReserved === 0 ? (
                          <span style={{ color: "var(--text-muted)" }}>0</span>
                        ) : (
                          <strong>{m.deltaReserved > 0 ? `+${m.deltaReserved}` : m.deltaReserved} ks</strong>
                        )}
                      </td>
                      <td>
                        <strong>{m.quantityAfter}</strong> fyz. / {m.reservedAfter} rez. /{" "}
                        <strong>{m.availableAfter}</strong> vol.
                      </td>
                      <td>
                        {m.orderNumber && (
                          <span className="badge badge-blue" style={{ marginRight: 6 }}>
                            {m.orderNumber}
                          </span>
                        )}
                        {m.reason}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
