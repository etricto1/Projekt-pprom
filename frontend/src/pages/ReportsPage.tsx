import { BarChart3 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { MonthlyRevenueReport } from "../types";
import { formatCzk } from "../utils/format";

const MONTHS_CS = [
  "Leden",
  "Únor",
  "Březen",
  "Duben",
  "Květen",
  "Červen",
  "Červenec",
  "Srpen",
  "Září",
  "Říjen",
  "Listopad",
  "Prosinec"
];

export function ReportsPage({ refreshKey }: { refreshKey: number }) {
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [report, setReport] = useState<MonthlyRevenueReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getMonthlyRevenue(year, month)
      .then((data) => {
        if (active) setReport(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [year, month, refreshKey]);

  const maxCatRevenue = Math.max(1, ...(report?.byCategory.map((c) => c.revenue) ?? [1]));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Obrat po kategoriích za měsíc</h1>
          <p className="page-subtitle">
            Přehled z expedovaných objednávek — abyste věděl, co Dřevěnku nejvíc živí.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <select
            className="select"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            aria-label="Měsíc"
          >
            {MONTHS_CS.map((label, idx) => (
              <option key={idx + 1} value={idx + 1}>
                {label}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Rok"
          >
            {[year - 1, year, year + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {loading || !report ? (
          <div>Načítám výkaz…</div>
        ) : (
          <>
            <div className="kpi-grid">
              <div className="kpi-card success">
                <div className="kpi-label">Celkový unikátní obrat ({MONTHS_CS[month - 1]} {year})</div>
                <div className="kpi-value">{formatCzk(report.totalUniqueRevenue)}</div>
                <div className="kpi-hint">Započítány expedované objednávky</div>
              </div>
              <div className="kpi-card info">
                <div className="kpi-label">Expedované objednávky</div>
                <div className="kpi-value">{report.totalShippedOrders}</div>
                <div className="kpi-hint">Stornované a neexpedované nejsou zahrnuty</div>
              </div>
            </div>

            <div className="alert alert-info">
              Produkty mohou patřit do více kategorií současně (M:N). Obrat jednotlivé kategorie proto zahrnuje
              všechny prodané položky dané kategorie; skutečný celkový příjem e-shopu udává karta{" "}
              <strong>Celkový unikátní obrat</strong> výše.
            </div>

            <div className="card-header">
              <h2 className="card-title">
                <BarChart3 size={18} />
                Rozpad podle kategorií
              </h2>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kategorie</th>
                    <th>Prodaných ks</th>
                    <th>Objednávek</th>
                    <th>Podíl</th>
                    <th>Obrat</th>
                  </tr>
                </thead>
                <tbody>
                  {report.byCategory.map((cat) => {
                    const widthPct = Math.round((cat.revenue / maxCatRevenue) * 100);
                    return (
                      <tr key={cat.categoryId}>
                        <td>
                          <span className="cat-pill" style={{ backgroundColor: cat.categoryColor }}>
                            {cat.categoryName}
                          </span>
                        </td>
                        <td>{cat.unitsSold} ks</td>
                        <td>{cat.orderCount}</td>
                        <td style={{ minWidth: 160 }}>
                          <div className="progress-track">
                            <div
                              className="progress-fill"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: cat.categoryColor
                              }}
                            />
                          </div>
                        </td>
                        <td>
                          <strong>{formatCzk(cat.revenue)}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
