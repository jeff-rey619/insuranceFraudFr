// services/api.js
// ─── SENTINEL.ABI — Fraud Intelligence API Service Layer ─────────────────────

import axios from "axios";

const BASE_URL = "http://localhost:8000";

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

// Request interceptor — attach auth token if present
client.interceptors.request.use((config) => {
  const token = localStorage.getItem("abi_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor — normalize errors
client.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const message =
      err.response?.data?.detail ||
      err.response?.data?.message ||
      err.message ||
      "Unknown API error";
    return Promise.reject(new Error(message));
  }
);

// ─── ENDPOINT FUNCTIONS ───────────────────────────────────────────────────────

/** GET /fraud-summary — top-level KPIs */
export const getFraudSummary = () => client.get("/fraud-summary");

/** GET /claim-amounts — total and average claim values */
export const getClaimAmounts = () => client.get("/claim-amounts");

/** GET /fraud-distribution — fraud vs legitimate split */
export const getFraudDistribution = () => client.get("/fraud-distribution");

/** GET /staging-claims — claims in staging/review queue */
export const getStagingClaims = () => client.get("/staging-claims");

/** GET /high-risk-claims — flagged high-risk claim list */
export const getHighRiskClaims = () => client.get("/high-risk-claims");

/** GET /claim-distribution — histogram of claim amounts by range */
export const getClaimDistribution = () => client.get("/claim-distribution");

/** GET /fraud-by-incident — fraud count by incident type */
export const getFraudByIncident = () => client.get("/fraud-by-incident");

/** GET /claim-breakdown — injury/property/vehicle breakdown */
export const getClaimBreakdown = () => client.get("/claim-breakdown");

/** GET /risk-levels — low / medium / high risk counts */
export const getRiskLevels = () => client.get("/risk-levels");

/** GET /fraud-by-severity — fraud count by claim severity */
export const getFraudBySeverity = () => client.get("/fraud-by-severity");

/** GET /fraud-by-age — fraud count by age group */
export const getFraudByAge = () => client.get("/fraud-by-age");

/** GET /fraud-trend — monthly fraud case time series */
export const getFraudTrend = () => client.get("/fraud-trend");

/** GET /claim/:claim_id — full claim detail for drill-down */
export const getClaimDetail = (claimId) => client.get(`/claim/${claimId}`);

// ─── AGGREGATE LOADER (loads all dashboard data in parallel) ─────────────────
export const loadDashboard = () =>
  Promise.allSettled([
    getFraudSummary(),
    getClaimAmounts(),
    getFraudDistribution(),
    getHighRiskClaims(),
    getClaimDistribution(),
    getFraudByIncident(),
    getClaimBreakdown(),
    getRiskLevels(),
    getFraudBySeverity(),
    getFraudByAge(),
    getFraudTrend(),
  ]).then(([summary, amounts, dist, highRisk, claimDist, byIncident, breakdown, riskLevels, bySeverity, byAge, trend]) => ({
    summary: summary.status === "fulfilled" ? summary.value : null,
    amounts: amounts.status === "fulfilled" ? amounts.value : null,
    fraudDist: dist.status === "fulfilled" ? dist.value : null,
    highRiskClaims: highRisk.status === "fulfilled" ? highRisk.value : null,
    claimDist: claimDist.status === "fulfilled" ? claimDist.value : null,
    fraudByIncident: byIncident.status === "fulfilled" ? byIncident.value : null,
    claimBreakdown: breakdown.status === "fulfilled" ? breakdown.value : null,
    riskLevels: riskLevels.status === "fulfilled" ? riskLevels.value : null,
    fraudBySeverity: bySeverity.status === "fulfilled" ? bySeverity.value : null,
    fraudByAge: byAge.status === "fulfilled" ? byAge.value : null,
    fraudTrend: trend.status === "fulfilled" ? trend.value : null,
  }));

// ─── CSV EXPORT UTILITY ───────────────────────────────────────────────────────
export const exportClaimsCSV = (claims) => {
  if (!claims?.length) return;
  const headers = Object.keys(claims[0]);
  const rows = claims.map((r) => headers.map((h) => JSON.stringify(r[h] ?? "")).join(","));
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `abi_high_risk_claims_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export default client;
