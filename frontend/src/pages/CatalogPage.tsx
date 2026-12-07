import { ArrowLeftRight, ClipboardCheck, Edit, History, Plus, PlusCircle, Tag } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { Modal } from "../components/Modal";
import type { Category, Product, Warehouse } from "../types";
import { formatCzk, HEALTH_META } from "../utils/format";

interface CatalogPageProps {
  refreshKey: number;
  onDataChanged: () => void;
  onNotify: (type: "success" | "error", text: string) => void;
  onNavigateMovements: (productId: number) => void;
  externalReceiveProduct?: { productId: number; suggestedQty: number } | null;
  onClearExternalReceive?: () => void;
}

export function CatalogPage({
  refreshKey,
  onDataChanged,
  onNotify,
  onNavigateMovements,
  externalReceiveProduct,
  onClearExternalReceive
}: CatalogPageProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [editingProduct, setEditingProduct] = useState<Product | "new" | null>(null);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState<{ product: Product; defaultQty?: number } | null>(
    null
  );
  const [transferTarget, setTransferTarget] = useState<Product | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);

  useEffect(() => {
    Promise.all([api.listCategories(), api.listWarehouses()]).then(([cats, whs]) => {
      setCategories(cats);
      setWarehouses(whs);
    });
  }, [refreshKey]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listProducts({ search: search.trim() || undefined, categoryId: selectedCategoryId })
      .then((prods) => {
        if (active) {
          setProducts(prods);
          if (externalReceiveProduct) {
            const match = prods.find((p) => p.id === externalReceiveProduct.productId);
            if (match) {
              setReceiveTarget({ product: match, defaultQty: externalReceiveProduct.suggestedQty });
              onClearExternalReceive?.();
            }
          }
        }
      })
      .catch((err) => onNotify("error", err instanceof Error ? err.message : "Chyba načítání"))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey, search, selectedCategoryId, externalReceiveProduct]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Produkty a zásoby po skladech</h1>
          <p className="page-subtitle">
            Přehled kusů v Hradci a v garáži v Třebechovicích, příjem, přesuny a inventura.
          </p>
        </div>
        <div className="actions-cell">
          <button type="button" className="btn" onClick={() => setShowNewCategory(true)}>
            <Tag size={16} /> Nová kategorie
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setEditingProduct("new")}>
            <Plus size={16} /> Nový produkt
          </button>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            type="search"
            className="input search-input"
            placeholder="Hledat podle názvu, kódu (SKU) nebo popisu…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="cat-filter-row">
          <button
            type="button"
            className={`chip ${selectedCategoryId === undefined ? "active" : ""}`}
            onClick={() => setSelectedCategoryId(undefined)}
          >
            Všechny kategorie
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`chip ${selectedCategoryId === cat.id ? "active" : ""}`}
              onClick={() =>
                setSelectedCategoryId((prev) => (prev === cat.id ? undefined : cat.id))
              }
            >
              {cat.name}
            </button>
          ))}
        </div>

        {loading ? (
          <div>Načítám produkty…</div>
        ) : products.length === 0 ? (
          <div style={{ color: "var(--text-muted)" }}>Žádné produkty neodpovídají filtru.</div>
        ) : (
          <>
            <div className="table-wrap desktop-table">
              <table>
                <thead>
                  <tr>
                    <th>Stav</th>
                    <th>Produkt / Kategorie</th>
                    <th>Ceny (nákup / prodej)</th>
                    <th>Hradec</th>
                    <th>Třebechovice</th>
                    <th>Celkem (min.)</th>
                    <th>Akce</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const meta = HEALTH_META[p.healthStatus];
                    const hradec = p.stockByWarehouse.find((w) => w.warehouseCode === "HRADEC");
                    const treb = p.stockByWarehouse.find((w) => w.warehouseCode === "TREBECHOVICE");
                    return (
                      <tr
                        key={p.id}
                        className={
                          p.healthStatus === "OUT_OF_STOCK"
                            ? "row-danger"
                            : p.healthStatus === "LOW"
                              ? "row-warning"
                              : ""
                        }
                      >
                        <td>
                          <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
                        </td>
                        <td>
                          <strong>{p.name}</strong>
                          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                            {p.sku}
                            {!p.isActive && " · NEAKTIVNÍ"}
                          </div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                            {p.categories.map((c) => (
                              <span
                                key={c.id}
                                className="cat-pill"
                                style={{ backgroundColor: c.color }}
                              >
                                {c.name}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                            Nákup: {formatCzk(p.purchasePrice)}
                          </div>
                          <strong>Prodej: {formatCzk(p.sellingPrice)}</strong>
                        </td>
                        <td>
                          <div className="stock-box">
                            <strong>{hradec?.availableQuantity ?? 0} volných</strong>
                            <span>
                              {hradec?.quantity ?? 0} fyz. / {hradec?.reservedQuantity ?? 0} rez.
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="stock-box">
                            <strong>{treb?.availableQuantity ?? 0} volných</strong>
                            <span>
                              {treb?.quantity ?? 0} fyz. / {treb?.reservedQuantity ?? 0} rez.
                            </span>
                          </div>
                        </td>
                        <td>
                          <strong>{p.totalAvailable}</strong> vol.
                          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                            {p.totalQuantity} fyz. (min. {p.minStock})
                          </div>
                        </td>
                        <td>
                          <div className="actions-cell">
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => setReceiveTarget({ product: p })}
                              title="Naskladnit zboží"
                            >
                              <PlusCircle size={14} /> Příjem
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setTransferTarget(p)}
                              title="Přesunout mezi sklady"
                            >
                              <ArrowLeftRight size={14} /> Přesun
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setAdjustTarget(p)}
                              title="Inventurní korekce"
                            >
                              <ClipboardCheck size={14} /> Inventura
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onNavigateMovements(p.id)}
                              title="Zobrazit pohyby produktu"
                            >
                              <History size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setEditingProduct(p)}
                              title="Upravit produkt a ceny"
                            >
                              <Edit size={14} />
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
              {products.map((p) => {
                const meta = HEALTH_META[p.healthStatus];
                const hradec = p.stockByWarehouse.find((w) => w.warehouseCode === "HRADEC");
                const treb = p.stockByWarehouse.find((w) => w.warehouseCode === "TREBECHOVICE");
                return (
                  <div
                    key={p.id}
                    className={`mobile-card ${
                      p.healthStatus === "OUT_OF_STOCK"
                        ? "danger"
                        : p.healthStatus === "LOW"
                          ? "warning"
                          : ""
                    }`}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <div>
                        <strong>{p.name}</strong>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          {p.sku} · <strong>{formatCzk(p.sellingPrice)}</strong>
                        </div>
                      </div>
                      <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "6px 0" }}>
                      {p.categories.map((c) => (
                        <span key={c.id} className="cat-pill" style={{ backgroundColor: c.color }}>
                          {c.name}
                        </span>
                      ))}
                    </div>
                    <div style={{ fontSize: "0.85rem", marginBottom: 8 }}>
                      <div>
                        Hradec: <strong>{hradec?.availableQuantity ?? 0}</strong> volných ({hradec?.quantity ?? 0}{" "}
                        fyz.)
                      </div>
                      <div>
                        Třebechovice: <strong>{treb?.availableQuantity ?? 0}</strong> volných (
                        {treb?.quantity ?? 0} fyz.)
                      </div>
                      <div>Min. zásoba: {p.minStock} ks</div>
                    </div>
                    <div className="actions-cell">
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => setReceiveTarget({ product: p })}
                      >
                        <PlusCircle size={14} /> Příjem
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setTransferTarget(p)}
                      >
                        <ArrowLeftRight size={14} /> Přesun
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setAdjustTarget(p)}
                      >
                        <ClipboardCheck size={14} /> Inventura
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onNavigateMovements(p.id)}
                      >
                        <History size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setEditingProduct(p)}
                      >
                        <Edit size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {editingProduct !== null && (
        <ProductFormModal
          product={editingProduct === "new" ? null : editingProduct}
          categories={categories}
          onClose={() => setEditingProduct(null)}
          onSaved={() => {
            setEditingProduct(null);
            onDataChanged();
            onNotify("success", editingProduct === "new" ? "Produkt byl vytvořen." : "Produkt byl upraven.");
          }}
        />
      )}

      {showNewCategory && (
        <CategoryFormModal
          onClose={() => setShowNewCategory(false)}
          onSaved={() => {
            setShowNewCategory(false);
            onDataChanged();
            onNotify("success", "Kategorie byla přidána.");
          }}
        />
      )}

      {receiveTarget && (
        <ReceiveStockModal
          product={receiveTarget.product}
          defaultQuantity={receiveTarget.defaultQty}
          warehouses={warehouses}
          onClose={() => setReceiveTarget(null)}
          onSaved={() => {
            setReceiveTarget(null);
            onDataChanged();
            onNotify("success", "Zboží bylo naskladněno.");
          }}
        />
      )}

      {transferTarget && (
        <TransferStockModal
          product={transferTarget}
          warehouses={warehouses}
          onClose={() => setTransferTarget(null)}
          onSaved={() => {
            setTransferTarget(null);
            onDataChanged();
            onNotify("success", "Přesun mezi sklady byl zaevidován.");
          }}
        />
      )}

      {adjustTarget && (
        <AdjustInventoryModal
          product={adjustTarget}
          warehouses={warehouses}
          onClose={() => setAdjustTarget(null)}
          onSaved={() => {
            setAdjustTarget(null);
            onDataChanged();
            onNotify("success", "Inventurní korekce byla uložena.");
          }}
        />
      )}
    </div>
  );
}

function ProductFormModal({
  product,
  categories,
  onClose,
  onSaved
}: {
  product: Product | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [sku, setSku] = useState(product?.sku ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [purchasePrice, setPurchasePrice] = useState(String(product?.purchasePrice ?? 100));
  const [sellingPrice, setSellingPrice] = useState(String(product?.sellingPrice ?? 250));
  const [minStock, setMinStock] = useState(String(product?.minStock ?? 5));
  const [selectedCats, setSelectedCats] = useState<number[]>(
    product?.categories.map((c) => c.id) ?? []
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleCat = (id: number) => {
    setSelectedCats((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        sku,
        name,
        description,
        purchasePrice: Number(purchasePrice),
        sellingPrice: Number(sellingPrice),
        minStock: Number(minStock),
        categoryIds: selectedCats
      };
      if (product) {
        await api.updateProduct(product.id, payload);
      } else {
        await api.createProduct(payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chyba ukládání produktu");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={product ? `Upravit: ${product.name}` : "Nový produkt"} onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        {product && (
          <div className="alert alert-info">
            Úprava prodejní ceny neovlivní již odeslané objednávky — v nich zůstává cena v době nákupu.
          </div>
        )}
        <div className="form-row-2">
          <div className="field">
            <label>Kód (SKU) *</label>
            <input className="input" value={sku} onChange={(e) => setSku(e.target.value)} required />
          </div>
          <div className="field">
            <label>Minimální zásoba (ks) *</label>
            <input
              type="number"
              min={0}
              className="input"
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="field">
          <label>Název produktu *</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="form-row-2">
          <div className="field">
            <label>Nákupní cena (Kč) *</label>
            <input
              type="number"
              min={0}
              step="0.01"
              className="input"
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Prodejní cena (Kč) *</label>
            <input
              type="number"
              min={0}
              step="0.01"
              className="input"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="field">
          <label>Kategorie (lze vybrat více naráz)</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {categories.map((cat) => {
              const active = selectedCats.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`chip ${active ? "active" : ""}`}
                  onClick={() => toggleCat(cat.id)}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>
        <div className="field">
          <label>Popis</label>
          <textarea
            className="textarea"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Zrušit
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Ukládám…" : "Uložit"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CategoryFormModal({
  onClose,
  onSaved
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#059669");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.createCategory({ name, color });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chyba vytvoření kategorie");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Nová kategorie" onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="field">
          <label>Název kategorie *</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="field">
          <label>Barva štítku</label>
          <input
            type="color"
            className="input"
            style={{ width: 70, padding: 4 }}
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Zrušit
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            Vytvořit
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReceiveStockModal({
  product,
  defaultQuantity,
  warehouses,
  onClose,
  onSaved
}: {
  product: Product;
  defaultQuantity?: number;
  warehouses: Warehouse[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [warehouseId, setWarehouseId] = useState(String(warehouses[0]?.id ?? ""));
  const [quantity, setQuantity] = useState(String(defaultQuantity ?? 5));
  const [reason, setReason] = useState("Dodávka od výrobce");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.receiveStock({
        productId: product.id,
        warehouseId: Number(warehouseId),
        quantity: Number(quantity),
        reason
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chyba naskladnění");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={`Příjem na sklad: ${product.name}`} onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="field">
          <label>Cílový sklad *</label>
          <select
            className="select"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Počet kusů *</label>
          <input
            type="number"
            min={1}
            className="input"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label>Poznámka / doklad</label>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Zrušit
          </button>
          <button type="submit" className="btn btn-success" disabled={submitting}>
            Naskladnit
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TransferStockModal({
  product,
  warehouses,
  onClose,
  onSaved
}: {
  product: Product;
  warehouses: Warehouse[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const defaultFrom = warehouses.find((w) => w.code === "TREBECHOVICE") ?? warehouses[0];
  const defaultTo = warehouses.find((w) => w.id !== defaultFrom?.id) ?? warehouses[1];

  const [fromWarehouseId, setFromWarehouseId] = useState(String(defaultFrom?.id ?? ""));
  const [toWarehouseId, setToWarehouseId] = useState(String(defaultTo?.id ?? ""));
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("Převoz zboží mezi sklady");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fromStock = product.stockByWarehouse.find(
    (s) => s.warehouseId === Number(fromWarehouseId)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.transferStock({
        productId: product.id,
        fromWarehouseId: Number(fromWarehouseId),
        toWarehouseId: Number(toWarehouseId),
        quantity: Number(quantity),
        note
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chyba přesunu");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={`Přesun mezi sklady: ${product.name}`} onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-row-2">
          <div className="field">
            <label>Ze skladu *</label>
            <select
              className="select"
              value={fromWarehouseId}
              onChange={(e) => setFromWarehouseId(e.target.value)}
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Do skladu *</label>
            <select
              className="select"
              value={toWarehouseId}
              onChange={(e) => setToWarehouseId(e.target.value)}
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="alert alert-info">
          Ve zdrojovém skladu je volných (nerezervovaných) <strong>{fromStock?.availableQuantity ?? 0} ks</strong>{" "}
          (fyzicky {fromStock?.quantity ?? 0} ks).
        </div>
        <div className="field">
          <label>Počet kusů k přesunu *</label>
          <input
            type="number"
            min={1}
            className="input"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label>Poznámka</label>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Zrušit
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            Přesunout
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AdjustInventoryModal({
  product,
  warehouses,
  onClose,
  onSaved
}: {
  product: Product;
  warehouses: Warehouse[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [warehouseId, setWarehouseId] = useState(String(warehouses[0]?.id ?? ""));
  const currentLevel = product.stockByWarehouse.find((s) => s.warehouseId === Number(warehouseId));
  const [countedQuantity, setCountedQuantity] = useState(String(currentLevel?.quantity ?? 0));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleWarehouseChange = (nextId: string) => {
    setWarehouseId(nextId);
    const lvl = product.stockByWarehouse.find((s) => s.warehouseId === Number(nextId));
    setCountedQuantity(String(lvl?.quantity ?? 0));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.adjustInventory({
        productId: product.id,
        warehouseId: Number(warehouseId),
        countedQuantity: Number(countedQuantity),
        reason
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chyba inventury");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={`Inventurní korekce: ${product.name}`} onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="field">
          <label>Sklad *</label>
          <select
            className="select"
            value={warehouseId}
            onChange={(e) => handleWarehouseChange(e.target.value)}
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div className="alert alert-info">
          Aktuálně v systému: <strong>{currentLevel?.quantity ?? 0} fyz. ks</strong> (rezervováno{" "}
          <strong>{currentLevel?.reservedQuantity ?? 0} ks</strong>). Záporný stav ani stav pod rezervacemi není
          povolen.
        </div>
        <div className="field">
          <label>Skutečný spočítaný stav (fyzicky ks) *</label>
          <input
            type="number"
            min={0}
            className="input"
            value={countedQuantity}
            onChange={(e) => setCountedQuantity(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label>Důvod rozdílu (povinné pro dohledatelnost) *</label>
          <input
            className="input"
            placeholder="Např. Zimní inventura v garáži — poškozený kus / přebytek"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Zrušit
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            Uložit inventuru
          </button>
        </div>
      </form>
    </Modal>
  );
}
