import { Edit, Plus, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { Modal } from "../components/Modal";
import type { Customer } from "../types";

interface CustomersPageProps {
  refreshKey: number;
  onDataChanged: () => void;
  onNotify: (type: "success" | "error", text: string) => void;
}

export function CustomersPage({ refreshKey, onDataChanged, onNotify }: CustomersPageProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Customer | "new" | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listCustomers(search.trim() || undefined)
      .then((rows) => {
        if (active) setCustomers(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey, search]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Zákazníci</h1>
          <p className="page-subtitle">
            Evidence odběratelů. Zákazníci se nemažou kvůli historii objednávek a reklamacím.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
          <Plus size={16} /> Nový zákazník
        </button>
      </div>

      <div className="alert alert-info">
        <ShieldCheck size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />
        Ochrana historie: Záznamy zákazníků nelze smazat, aby bylo možné vždy dohledat původní objednávky a
        ceny při řešení reklamací.
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            type="search"
            className="input search-input"
            placeholder="Hledat zákazníka podle jména, e-mailu nebo telefonu…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <div>Načítám zákazníky…</div>
        ) : customers.length === 0 ? (
          <div style={{ color: "var(--text-muted)" }}>Žádní zákazníci nenalezeni.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Jméno / Firma</th>
                  <th>Kontakt</th>
                  <th>Adresa</th>
                  <th>Objednávek</th>
                  <th>Poznámka</th>
                  <th>Akce</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                    </td>
                    <td>
                      <div>{c.email}</div>
                      <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>{c.phone}</div>
                    </td>
                    <td>{c.address || "—"}</td>
                    <td>
                      <span className="badge badge-blue">{c.orderCount ?? 0}</span>
                    </td>
                    <td>{c.note || "—"}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setEditing(c)}
                      >
                        <Edit size={14} /> Upravit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing !== null && (
        <CustomerFormModal
          customer={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onDataChanged();
            onNotify("success", editing === "new" ? "Zákazník byl přidán." : "Zákazník byl upraven.");
          }}
        />
      )}
    </div>
  );
}

function CustomerFormModal({
  customer,
  onClose,
  onSaved
}: {
  customer: Customer | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(customer?.name ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [note, setNote] = useState(customer?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = { name, email, phone, address, note };
      if (customer) {
        await api.updateCustomer(customer.id, payload);
      } else {
        await api.createCustomer(payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chyba ukládání zákazníka");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={customer ? `Upravit zákazníka` : "Nový zákazník"} onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="field">
          <label>Jméno / název *</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="form-row-2">
          <div className="field">
            <label>E-mail *</label>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Telefon</label>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Adresa</label>
          <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div className="field">
          <label>Poznámka</label>
          <textarea className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Zrušit
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            Uložit
          </button>
        </div>
      </form>
    </Modal>
  );
}
