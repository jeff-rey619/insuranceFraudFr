import { useState, useEffect, useCallback, useRef } from "react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  Tooltip, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Sector
} from "recharts";
import axios from "axios";

// ─── API SERVICE ──────────────────────────────────────────────────────────────
const api = axios.create({ baseURL: "http://127.0.0.1:8000" });

const endpoints = {
  fraudSummary: () => api.get("/dashboard/fraud-summary").then(r => r.data),
  claimAmounts: () => api.get("/dashboard/claim-amounts").then(r => r.data),
  fraudDist: () => api.get("/dashboard/fraud-distribution").then(r => r.data),
  claimBreakdown: () => api.get("/dashboard/claim-breakdown").then(r => r.data),
  claimDist: () => api.get("/dashboard/claim-distribution").then(r => r.data),
  fraudByIncident: () => api.get("/dashboard/fraud-by-incident").then(r => r.data),
  fraudBySeverity: () => api.get("/dashboard/fraud-by-severity").then(r => r.data),
  riskLevels: () => api.get("/dashboard/risk-levels").then(r => r.data),
  fraudByAge: () => api.get("/dashboard/fraud-by-age").then(r => r.data),
  fraudTrend: () => api.get("/dashboard/fraud-trend").then(r => r.data),
  highRiskClaims: () => api.get("/dashboard/high-risk-claims").then(r => r.data),
  claimDetail: (id) => api.get(`/dashboard/claim/${id}`).then(r => r.data),
};

// ─── DESIGN TOKENS ────────────────────────────────────────────────────────────
const C = {
  bg: "#080C14", surface: "#0D1420", card: "#111827",
  border: "rgba(56,189,248,0.12)", borderHover: "rgba(56,189,248,0.28)",
  cyan: "#38BDF8", cyanDim: "rgba(56,189,248,0.12)",
  amber: "#FBBF24", amberDim: "rgba(251,191,36,0.12)",
  red: "#F87171", redDim: "rgba(248,113,113,0.12)",
  green: "#34D399", greenDim: "rgba(52,211,153,0.12)",
  purple: "#A78BFA",
  text: "#E2E8F0", textMuted: "#64748B", textDim: "#94A3B8",
  pieColors: ["#F87171", "#34D399"],
  riskColors: ["#34D399", "#FBBF24", "#F87171"],
};

const MONO = "'IBM Plex Mono', monospace";

// ─── FORMAT HELPERS ───────────────────────────────────────────────────────────
const fmt = {
  num: v => v?.toLocaleString() ?? "—",
  pct: v => v != null ? `${Number(v).toFixed(2)}%` : "—",
  money: v => v != null ? `$${(v / 1e6).toFixed(2)}M` : "—",
  moneyK: v => v != null ? `$${(v / 1000).toFixed(0)}K` : "—",
};

// ─── ANIMATED COUNTER ─────────────────────────────────────────────────────────
function AnimatedNumber({ value, format = fmt.num }) {
  const [display, setDisplay] = useState(0);
  const timer = useRef();
  useEffect(() => {
    if (value == null) return;
    let step = 0;
    const steps = 50;
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      step++;
      const p = 1 - Math.pow(1 - step / steps, 3);
      setDisplay(value * p);
      if (step >= steps) { setDisplay(value); clearInterval(timer.current); }
    }, 1200 / steps);
    return () => clearInterval(timer.current);
  }, [value]);
  return <span>{format(Math.round(display))}</span>;
}

// ─── SKELETON ─────────────────────────────────────────────────────────────────
function Skeleton({ h = 20, style = {} }) {
  return (
    <div style={{
      height: h, borderRadius: 6,
      background: `linear-gradient(90deg,${C.surface} 25%,rgba(56,189,248,0.05) 50%,${C.surface} 75%)`,
      backgroundSize: "200% 100%", animation: "shimmer 1.5s infinite", ...style
    }} />
  );
}

// ─── ERROR ────────────────────────────────────────────────────────────────────
function ErrorMsg({ msg }) {
  return (
    <div style={{
      padding: "12px 16px", background: C.redDim, border: `1px solid ${C.red}40`,
      borderRadius: 8, color: C.red, fontSize: 12, fontFamily: MONO
    }}>
      ⚠ {msg || "Failed to load"}
    </div>
  );
}

// ─── CARD ─────────────────────────────────────────────────────────────────────
function Card({ children, style = {}, noPad }) {
  return (
    <div style={{
      background: `linear-gradient(135deg,${C.card},rgba(13,20,32,0.95))`,
      border: `1px solid ${C.border}`, borderRadius: 12,
      padding: noPad ? 0 : "20px 24px",
      boxShadow: "0 4px 20px rgba(0,0,0,0.35)",
      overflow: "hidden", ...style
    }}>
      {children}
    </div>
  );
}

// ─── SECTION LABEL ────────────────────────────────────────────────────────────
function Label({ title, sub }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <h2 style={{
        margin: 0, fontSize: 11, fontWeight: 600, letterSpacing: "0.12em",
        textTransform: "uppercase", color: C.cyan, fontFamily: MONO
      }}>{title}</h2>
      {sub && <p style={{ margin: "3px 0 0", fontSize: 11, color: C.textMuted }}>{sub}</p>}
    </div>
  );
}

// ─── TOOLTIP ─────────────────────────────────────────────────────────────────
function ChartTip({ active, payload, label, fmtVal }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: C.surface, border: `1px solid ${C.border}`,
      borderRadius: 8, padding: "9px 13px", fontSize: 12
    }}>
      {label && <p style={{ margin: "0 0 4px", color: C.textMuted, fontFamily: MONO }}>{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ margin: 0, color: p.color || C.cyan, fontWeight: 600 }}>
          {p.name}: {fmtVal ? fmtVal(p.value) : p.value?.toLocaleString()}
        </p>
      ))}
    </div>
  );
}

// ─── ACTIVE DONUT SECTOR ─────────────────────────────────────────────────────
function ActiveSector(props) {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill, payload, value, percent } = props;
  return (
    <g>
      <Sector cx={cx} cy={cy} innerRadius={innerRadius} outerRadius={outerRadius + 6}
        startAngle={startAngle} endAngle={endAngle} fill={fill} />
      <text x={cx} y={cy - 10} textAnchor="middle" fill={C.text}
        style={{ fontSize: 18, fontWeight: 700, fontFamily: MONO }}>{value?.toLocaleString()}</text>
      <text x={cx} y={cy + 10} textAnchor="middle" fill={C.textMuted}
        style={{ fontSize: 11 }}>{payload.name}</text>
      <text x={cx} y={cy + 28} textAnchor="middle" fill={fill}
        style={{ fontSize: 12, fontWeight: 600 }}>{(percent * 100).toFixed(1)}%</text>
    </g>
  );
}

// ─── SHARED AXIS STYLE ────────────────────────────────────────────────────────
const axis = {
  tick: { fill: C.textMuted, fontSize: 10, fontFamily: MONO },
  axisLine: { stroke: C.border },
  tickLine: false,
};

// ─── CHART CARD WRAPPER ───────────────────────────────────────────────────────
function ChartCard({ title, sub, loading, error, height = 220, children }) {
  return (
    <Card>
      <Label title={title} sub={sub} />
      {loading ? <Skeleton h={height} /> : error ? <ErrorMsg msg={error} /> : children}
    </Card>
  );
}

// ─── SIDE PANEL ───────────────────────────────────────────────────────────────
function ClaimPanel({ claimId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!claimId) return;
    setLoading(true); setData(null); setError(null);
    endpoints.claimDetail(claimId)
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, [claimId]);

  return (
    <>
      {claimId && (
        <div onClick={onClose} style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 998
        }} />
      )}
      <div style={{
        position: "fixed", top: 0, right: claimId ? 0 : "-440px", width: 420, height: "100vh",
        background: C.surface, borderLeft: `1px solid ${C.border}`, zIndex: 999,
        overflowY: "auto", transition: "right 0.3s cubic-bezier(0.4,0,0.2,1)",
        boxShadow: "-8px 0 40px rgba(0,0,0,0.6)",
      }}>
        {/* Header */}
        <div style={{
          position: "sticky", top: 0, background: C.surface,
          borderBottom: `1px solid ${C.border}`, padding: "14px 20px",
          display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 1
        }}>
          <div>
            <p style={{
              margin: 0, fontSize: 11, color: C.cyan, fontFamily: MONO,
              letterSpacing: "0.1em"
            }}>CLAIM DETAIL</p>
            <p style={{ margin: 0, fontSize: 11, color: C.textMuted }}>{claimId}</p>
          </div>
          <button onClick={onClose} style={{
            background: "none", border: `1px solid ${C.border}`,
            color: C.textMuted, cursor: "pointer", borderRadius: 6, padding: "4px 10px", fontSize: 12
          }}>
            ✕
          </button>
        </div>

        <div style={{ padding: 20 }}>
          {loading && [...Array(8)].map((_, i) => <Skeleton key={i} h={18} style={{ marginBottom: 10 }} />)}
          {error && <ErrorMsg msg={error} />}
          {data && !loading && (
            <>
              {data.fraud_reported && (
                <div style={{
                  background: C.redDim, border: `1px solid ${C.red}40`,
                  borderRadius: 8, padding: "10px 14px", marginBottom: 18,
                  color: C.red, fontSize: 12, fontFamily: MONO, fontWeight: 600
                }}>
                  ⚠ FRAUD REPORTED — HIGH RISK
                </div>
              )}

              <p style={{
                margin: "0 0 10px", fontSize: 10, letterSpacing: "0.12em",
                color: C.textMuted, fontFamily: MONO
              }}>CLAIMANT</p>
              {[
                ["Name", data.insured_name],
                ["Age", data.age],
                ["Occupation", data.occupation],
                ["Policy", data.policy_number],
              ].map(([k, v]) => (
                <div key={k} style={{
                  display: "flex", justifyContent: "space-between",
                  padding: "7px 0", borderBottom: `1px solid ${C.border}`
                }}>
                  <span style={{ fontSize: 11, color: C.textMuted }}>{k}</span>
                  <span style={{ fontSize: 12, color: C.text, fontWeight: 500 }}>{v ?? "—"}</span>
                </div>
              ))}

              <p style={{
                margin: "16px 0 10px", fontSize: 10, letterSpacing: "0.12em",
                color: C.textMuted, fontFamily: MONO
              }}>CLAIM</p>
              {[
                ["Amount", `$${data.total_claim_amount?.toLocaleString()}`],
                ["Incident Type", data.incident_type],
                ["Severity", data.incident_severity],
                ["Date", data.claim_date],
                ["Police Report", data.police_report ? "Filed" : "Not Filed"],
                ["Witnesses", data.witnesses],
                ["Bodily Injuries", data.bodily_injuries],
              ].map(([k, v]) => (
                <div key={k} style={{
                  display: "flex", justifyContent: "space-between",
                  padding: "7px 0", borderBottom: `1px solid ${C.border}`
                }}>
                  <span style={{ fontSize: 11, color: C.textMuted }}>{k}</span>
                  <span style={{
                    fontSize: 12, fontWeight: 500,
                    color: k === "Police Report" && v === "Not Filed" ? C.amber : C.text
                  }}>
                    {String(v ?? "—")}
                  </span>
                </div>
              ))}

              {data.risk_factors?.length > 0 && (
                <>
                  <p style={{
                    margin: "16px 0 10px", fontSize: 10, letterSpacing: "0.12em",
                    color: C.textMuted, fontFamily: MONO
                  }}>RISK FACTORS</p>
                  {data.risk_factors.map((f, i) => (
                    <div key={i} style={{
                      display: "flex", gap: 8, alignItems: "center",
                      padding: "6px 10px", marginBottom: 5, background: C.redDim,
                      border: `1px solid ${C.red}25`, borderRadius: 6
                    }}>
                      <span style={{ color: C.red, fontSize: 10 }}>◆</span>
                      <span style={{ fontSize: 12, color: "#FCA5A5" }}>{f}</span>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ─── CLAIMS TABLE ─────────────────────────────────────────────────────────────
function ClaimsTable({ onSelect }) {

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState({ key: "claim_amount", dir: -1 });
  const [page, setPage] = useState(0);

  const PER_PAGE = 8;

  useEffect(() => {
    endpoints.highRiskClaims()
      .then(d => {
        console.log("High Risk Claims:", d);
        setData(d);
        setLoading(false);
      })
      .catch(e => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  /* ---------------- FILTER ---------------- */

  const filtered = data.filter(r =>
    !filter ||
    String(r.policy_number).includes(filter) ||
    String(r.incident_city || "").toLowerCase().includes(filter.toLowerCase()) ||
    String(r.severity || "").toLowerCase().includes(filter.toLowerCase())
  );

  /* ---------------- SORT ---------------- */

  const sorted = [...filtered].sort((a, b) =>
    sort.dir * (a[sort.key] > b[sort.key] ? 1 : -1)
  );

  /* ---------------- PAGINATION ---------------- */

  const paged = sorted.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const pages = Math.ceil(sorted.length / PER_PAGE);

  const toggleSort = key =>
    setSort(s => ({ key, dir: s.key === key ? -s.dir : -1 }));

  /* ---------------- CSV EXPORT ---------------- */

  const exportCSV = () => {
    const cols = [
      "policy_number",
      "incident_city",
      "severity",
      "claim_amount",
      "fraud"
    ];

    const rows = sorted.map(r => cols.map(c => r[c]).join(","));

    const blob = new Blob(
      [[cols.join(","), ...rows].join("\n")],
      { type: "text/csv" }
    );

    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "high_risk_claims.csv";
    a.click();
  };

  /* ---------------- TABLE COLUMNS ---------------- */

  const COLS = [
    ["policy_number", "POLICY"],
    ["incident_city", "CITY"],
    ["severity", "SEVERITY"],
    ["claim_amount", "AMOUNT"],
    ["fraud", "STATUS"],
  ];

  /* ---------------- UI ---------------- */

  return (
    <Card noPad>

      {/* HEADER */}
      <div style={{
        padding: "18px 22px 14px",
        display: "flex",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10
      }}>

        <Label title="High Risk Claims" sub={`${filtered.length} records`} />

        <div style={{ display: "flex", gap: 8 }}>
          <input
            value={filter}
            onChange={e => {
              setFilter(e.target.value);
              setPage(0);
            }}
            placeholder="Search policy, city, severity..."
            style={{
              background: C.bg,
              border: `1px solid ${C.border}`,
              color: C.text,
              borderRadius: 7,
              padding: "6px 11px",
              fontSize: 11,
              fontFamily: MONO,
              width: 220
            }}
          />

          <button onClick={exportCSV}
            style={{
              background: C.cyanDim,
              border: `1px solid ${C.cyan}40`,
              color: C.cyan,
              borderRadius: 7,
              padding: "6px 13px",
              fontSize: 11,
              cursor: "pointer",
              fontFamily: MONO
            }}>
            ↓ CSV
          </button>
        </div>
      </div>

      {/* TABLE */}
      {loading ? (
        <div style={{ padding: 20 }}>Loading...</div>
      ) : error ? (
        <div style={{ padding: 20 }}>{error}</div>
      ) : (
        <>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>

              <thead>
                <tr style={{ background: `${C.cyan}07` }}>
                  {COLS.map(([key, label]) => (
                    <th
                      key={key}
                      onClick={() => toggleSort(key)}
                      style={{
                        padding: "9px 16px",
                        cursor: "pointer",
                        fontFamily: MONO,
                        color: sort.key === key ? C.cyan : C.textMuted,
                        borderBottom: `1px solid ${C.border}`
                      }}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {paged.map(row => (
                  <tr
                    key={row.policy_number}
                    onClick={() => onSelect(row.policy_number)}
                    style={{ cursor: "pointer" }}
                  >

                    <td style={{ padding: 10 }}>{row.policy_number}</td>
                    <td style={{ padding: 10 }}>{row.incident_city}</td>
                    <td style={{ padding: 10 }}>{row.severity}</td>

                    <td style={{ padding: 10, fontWeight: 600 }}>
                      ${Number(row.claim_amount).toLocaleString()}
                    </td>

                    <td style={{ padding: 10 }}>
                      <span style={{
                        background: row.fraud ? C.redDim : C.greenDim,
                        color: row.fraud ? C.red : C.green,
                        borderRadius: 4,
                        padding: "2px 7px",
                        fontFamily: MONO,
                        fontWeight: 700
                      }}>
                        {row.fraud ? "FRAUD" : "CLEAN"}
                      </span>
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>
          </div>

          {/* PAGINATION */}
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            padding: 12
          }}>
            <span style={{ fontSize: 11 }}>
              Page {page + 1} / {pages}
            </span>

            <div>
              {[...Array(pages)].map((_, i) => (
                <button key={i} onClick={() => setPage(i)}>
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

// ─── MAIN DASHBOARD ──────────────────────────────────────────────────────────
export default function Dashboard() {
  const [kpi, setKpi] = useState(null);
  const [charts, setCharts] = useState({});
  const [loading, setLoading] = useState({});
  const [errors, setErrors] = useState({});
  const [selected, setSelected] = useState(null);
  const [donutIdx, setDonutIdx] = useState(0);
  const [riskIdx, setRiskIdx] = useState(0);
  const [countdown, setCountdown] = useState(30);

  console.log("Charts:", charts);
  // Generic chart loader
  const loadChart = useCallback(async (key, fn) => {
    setLoading(p => ({ ...p, [key]: true }));
    try {
      const d = await fn();
      setCharts(p => ({ ...p, [key]: d }));
    } catch (e) {
      setErrors(p => ({ ...p, [key]: e.message }));
    }
    setLoading(p => ({ ...p, [key]: false }));
  }, []);

  const loadAll = useCallback(() => {
    // KPI — merge two endpoints
    setLoading(p => ({ ...p, kpi: true }));
    Promise.all([endpoints.fraudSummary(), endpoints.claimAmounts()])
      .then(([s, a]) => setKpi({ ...s, ...a }))
      .catch(e => setErrors(p => ({ ...p, kpi: e.message })))
      .finally(() => setLoading(p => ({ ...p, kpi: false })));

    loadChart("fraudDist", endpoints.fraudDist);
    loadChart("claimBreakdown", endpoints.claimBreakdown);
    loadChart("claimDist", endpoints.claimDist);
    loadChart("fraudByIncident", endpoints.fraudByIncident);
    loadChart("fraudBySeverity", endpoints.fraudBySeverity);
    loadChart("riskLevels", endpoints.riskLevels);
    loadChart("fraudByAge", endpoints.fraudByAge);
    loadChart("fraudTrend", endpoints.fraudTrend);
    // setCountdown(30);
  }, [loadChart]);

  // useEffect(() => { loadAll() }, [loadAll]);

  // Auto-refresh countdown
  // useEffect(() => {
  //   const t = setInterval(() => setCountdown(c => {
  //     if (c <= 1) { loadAll(); return 30; }
  //     return c - 1;
  //   }), 1000);
  //   return () => clearInterval(t);
  // }, [loadAll]);

  const kpiCards = [
    { label: "Total Claims", value: kpi?.total_claims, format: fmt.num, color: C.cyan },
    { label: "Fraud Cases", value: kpi?.fraud_cases, format: fmt.num, color: C.red },
    { label: "Fraud Rate", value: kpi?.fraud_rate, format: fmt.pct, color: C.amber },
    { label: "Avg Claim Value", value: kpi?.avg_claim_value, format: fmt.moneyK, color: C.green },
    { label: "Total Claim Value", value: kpi?.total_claim_value, format: fmt.money, color: C.purple },
  ];

  return (
    <div style={{
      minHeight: "100vh", background: C.bg, color: C.text,
      fontFamily: "'IBM Plex Sans', system-ui, sans-serif"
    }}>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap');
        @keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:${C.bg}}
        ::-webkit-scrollbar-thumb{background:${C.border};border-radius:3px}
        .row{animation:fadeUp 0.4s ease both}
      `}</style>

      {/* ── NAVBAR ── */}
      <header style={{
        position: "sticky", top: 0, zIndex: 100,
        background: `${C.surface}EE`, backdropFilter: "blur(16px)",
        borderBottom: `1px solid ${C.border}`, padding: "0 28px"
      }}>
        <div style={{
          maxWidth: 1600, margin: "0 auto", display: "flex",
          justifyContent: "space-between", alignItems: "center", height: 56
        }}>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{
              width: 30, height: 30, borderRadius: 7,
              background: `linear-gradient(135deg,${C.cyan},#0EA5E9)`,
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15
            }}>◈</div>
            <div>
              <h1 style={{
                margin: 0, fontSize: 14, fontWeight: 700, letterSpacing: "0.06em",
                fontFamily: MONO, color: C.text
              }}>
                SENTINEL<span style={{ color: C.cyan }}>.ABI</span>
              </h1>
              <p style={{ margin: 0, fontSize: 9, color: C.textMuted, letterSpacing: "0.14em" }}>
                FRAUD INTELLIGENCE PLATFORM
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <span style={{
              display: "flex", alignItems: "center", gap: 5,
              fontSize: 10, color: C.textMuted, fontFamily: MONO
            }}>
              <span style={{
                width: 5, height: 5, borderRadius: "50%", background: C.green,
                display: "inline-block", animation: "pulse 2s infinite"
              }} />
              LIVE · {countdown}s
            </span>
            <button onClick={loadAll}
              style={{
                background: C.cyanDim, border: `1px solid ${C.cyan}40`, color: C.cyan,
                borderRadius: 7, padding: "5px 13px", cursor: "pointer",
                fontSize: 10, fontFamily: MONO, letterSpacing: "0.1em"
              }}>
              ↺ REFRESH
            </button>
          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT ── */}
      <main style={{ maxWidth: 1600, margin: "0 auto", padding: "26px 28px 56px" }}>

        {/* KPI CARDS */}
        <div className="row" style={{
          display: "grid", gap: 14, marginBottom: 22,
          gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", animationDelay: "0.05s"
        }}>
          {kpiCards.map(({ label, value, format, color }) => (
            <Card key={label} style={{ position: "relative" }}>
              <div style={{
                position: "absolute", top: 0, left: 0, right: 0, height: 2,
                background: `linear-gradient(90deg,transparent,${color},transparent)`
              }} />
              <p style={{
                margin: "0 0 6px", fontSize: 10, fontWeight: 600,
                letterSpacing: "0.12em", textTransform: "uppercase",
                color: C.textMuted, fontFamily: MONO
              }}>{label}</p>
              {loading.kpi
                ? <Skeleton h={32} />
                : errors.kpi
                  ? <span style={{ color: C.red, fontSize: 12 }}>Error</span>
                  : <div style={{ fontSize: 26, fontWeight: 700, color, fontFamily: MONO }}>
                    <AnimatedNumber value={value} format={format} />
                  </div>
              }
            </Card>
          ))}
        </div>

        {/* Fraud Distribution + Fraud Trend */}
        <div className="row" style={{
          display: "grid", gridTemplateColumns: "1fr 2fr",
          gap: 18, marginBottom: 18, animationDelay: "0.1s"
        }}>

          <ChartCard title="Fraud Distribution" sub="Fraud vs Legitimate"
            loading={loading.fraudDist} error={errors.fraudDist}>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={charts.fraudDist || []}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={78}
                  activeIndex={donutIdx}
                  activeShape={ActiveSector}
                  onMouseEnter={(_, i) => setDonutIdx(i)}
                  /* 1. Changed value to count to match your JSON */
                  dataKey="count"
                  stroke="none"
                >
                  {(charts.fraudDist || []).map((_, i) => (
                    <Cell key={i} fill={C.pieColors[i % C.pieColors.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>

            <div style={{ display: "flex", justifyContent: "center", gap: 18, marginTop: 6 }}>
              {(charts.fraudDist || []).map((d, i) => (
                <span key={i} style={{
                  display: "flex", alignItems: "center",
                  gap: 5, fontSize: 10, color: C.textMuted
                }}>
                  <span style={{
                    width: 7, height: 7, borderRadius: 2,
                    background: C.pieColors[i], display: "inline-block"
                  }} />
                  {/* 2. Map boolean "fraud" to display labels */}
                  {d.fraud ? "Fraudulent" : "Legitimate"}
                </span>
              ))}
            </div>
          </ChartCard>

          <ChartCard title="Fraud Trend" sub="Monthly fraud case volume"
            loading={loading.fraudTrend} error={errors.fraudTrend}>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={charts.fraudTrend || []}
                margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                <XAxis dataKey="month" {...axis} />
                <YAxis {...axis} />
                <Tooltip content={<ChartTip />} />
                <Line type="monotone" dataKey="fraud_cases" name="Fraud Cases"
                  stroke={C.cyan} strokeWidth={2.5}
                  dot={{ fill: C.cyan, r: 3, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: C.cyan, stroke: C.bg, strokeWidth: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Financial Impact + Claim Distribution */}
        <div className="row" style={{
          display: "grid", gridTemplateColumns: "1fr 1fr",
          gap: 18, marginBottom: 18, animationDelay: "0.15s"
        }}>

          <ChartCard
            title="Financial Impact"
            sub="Claim amounts by category"
            loading={loading.claimBreakdown}
            error={errors.claimBreakdown}
          >
            <ResponsiveContainer width="100%" height={220}>

              <BarChart
                data={[
                  { name: "Injury", value: charts.claimBreakdown?.injury_claims || 0 },
                  { name: "Property", value: charts.claimBreakdown?.property_claims || 0 },
                  { name: "Vehicle", value: charts.claimBreakdown?.vehicle_claims || 0 },
                ]}
                margin={{ top: 5, right: 10, left: -10, bottom: 0 }}
              >

                <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />

                <XAxis dataKey="name" {...axis} />

                <YAxis
                  {...axis}
                  tickFormatter={v => `$${(v / 1e6).toFixed(1)}M`}
                />

                <Tooltip
                  content={<ChartTip fmtVal={v => `$${(v / 1e6).toFixed(2)}M`} />}
                />

                <Bar dataKey="value" name="Amount" radius={[4, 4, 0, 0]}>
                  <Cell fill={C.cyan} />
                  <Cell fill={C.green} />
                  <Cell fill={C.amber} />
                </Bar>

              </BarChart>

            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Claim Distribution" sub="Claims by amount range"
            loading={loading.claimDist} error={errors.claimDist}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={charts.claimDist || []}
                margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                <XAxis dataKey="range" {...axis} />
                <YAxis {...axis} />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="count" name="Claims" fill={C.purple} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Fraud by Incident + Fraud by Severity */}
        <div className="row" style={{
          display: "grid", gridTemplateColumns: "1fr 1fr",
          gap: 18, marginBottom: 18, animationDelay: "0.2s"
        }}>

          <ChartCard title="Fraud by Incident Type" sub="Fraud count per incident category"
            loading={loading.fraudByIncident} error={errors.fraudByIncident}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={charts.fraudByIncident || []} layout="vertical"
                margin={{ top: 0, right: 20, left: 70, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} horizontal={false} />
                <XAxis type="number" {...axis} />
                <YAxis type="category" dataKey="incident_type"
                  tick={{ fill: C.textMuted, fontSize: 10, fontFamily: MONO }}
                  axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="fraud_count" name="Fraud Cases"
                  fill={C.red} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Fraud by Severity" sub="Claim severity vs fraud count"
            loading={loading.fraudBySeverity} error={errors.fraudBySeverity}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={charts.fraudBySeverity || []}
                margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                <XAxis dataKey="severity" {...axis} />
                <YAxis {...axis} />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="fraud_count" name="Fraud Cases" radius={[4, 4, 0, 0]}>
                  {[C.green, C.amber, C.red].map((c, i) => <Cell key={i} fill={c} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Risk Levels + Fraud by Age */}
        <div className="row" style={{
          display: "grid", gridTemplateColumns: "1fr 2fr",
          gap: 18, marginBottom: 22, animationDelay: "0.25s"
        }}>

          <ChartCard
            title="Risk Levels"
            sub="Portfolio risk breakdown"
            loading={loading.riskLevels}
            error={errors.riskLevels}
          >
            <ResponsiveContainer width="100%" height={190}>

              <PieChart>

                <Pie
                  data={
                    charts.riskLevels
                      ? [
                        { level: "Low", count: charts.riskLevels.low || 0 },
                        { level: "Medium", count: charts.riskLevels.medium || 0 },
                        { level: "High", count: charts.riskLevels.high || 0 },
                      ]
                      : []
                  }
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={72}
                  activeIndex={riskIdx}
                  activeShape={ActiveSector}
                  onMouseEnter={(_, i) => setRiskIdx(i)}
                  dataKey="count"
                  nameKey="level"
                  stroke="none"
                >

                  {charts.riskLevels &&
                    [
                      charts.riskLevels.low,
                      charts.riskLevels.medium,
                      charts.riskLevels.high,
                    ].map((_, i) => (
                      <Cell key={i} fill={C.riskColors[i]} />
                    ))}

                </Pie>

              </PieChart>

            </ResponsiveContainer>

            {/* Legend */}
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 6 }}>

              {charts.riskLevels && [
                { level: "Low", count: charts.riskLevels.low },
                { level: "Medium", count: charts.riskLevels.medium },
                { level: "High", count: charts.riskLevels.high },
              ].map((d, i) => (
                <div
                  key={d.level}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "5px 9px",
                    background: `${C.riskColors[i]}10`,
                    border: `1px solid ${C.riskColors[i]}20`,
                    borderRadius: 6
                  }}
                >
                  <span style={{ fontSize: 10, color: C.riskColors[i], fontFamily: MONO }}>
                    {d.level}
                  </span>

                  <span style={{ fontSize: 11, color: C.text, fontWeight: 600 }}>
                    {d.count?.toLocaleString()}
                  </span>
                </div>
              ))}

            </div>
          </ChartCard>

          <ChartCard title="Fraud by Age Group" sub="Age demographics of fraudulent claims"
            loading={loading.fraudByAge} error={errors.fraudByAge} height={250}>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart
                /* Transforming the object { "18-30": 46, ... } into [{ name: "18-30", value: 46 }, ...] */
                data={Object.entries(charts.fraudByAge || {}).map(([group, count]) => ({
                  age_group: group,
                  fraud_count: count
                }))}
                margin={{ top: 5, right: 10, left: -10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                <XAxis dataKey="age_group" {...axis} />
                <YAxis {...axis} />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="fraud_count" name="Fraud Cases" radius={[4, 4, 0, 0]}>
                  {/* Mapping colors to bars based on the index */}
                  {[C.cyan, C.amber, C.red, C.purple].map((c, i) => (
                    <Cell key={`cell-${i}`} fill={c} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* High Risk Claims Table */}
        <div className="row" style={{ animationDelay: "0.3s" }}>
          <ClaimsTable onSelect={id => setSelected(id)} />
        </div>
      </main>

      {/* Claim Detail Side Panel */}
      <ClaimPanel claimId={selected} onClose={() => setSelected(null)} />
    </div>
  );
}