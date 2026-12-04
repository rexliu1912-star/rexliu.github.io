#!/usr/bin/env node
/**
 * build-portfolio-public.mjs
 *
 * Merges Convex structural data (now including display metadata) + optional
 * hand-written overrides (fallback) + local history files into a single
 * sanitized JSON for the public portfolio page.
 *
 * Data priority: Convex field > overrides.json > default value.
 *
 * Runs via `prebuild` hook (and manually during development).
 *
 * Privacy invariants (enforced by preflight check post-run):
 *   - NO quantity / avgCost / totalCost / targetAmount absolute values
 *   - NO per-account ¥/$ figures, broker/order identifiers, or exact unit counts hidden in prose
 *   - Percentages, sector tags, thesis, stage, status OK
 *
 * SANITIZE GUARD: Every code path that writes OUTPUT_PATH passes through
 * stripForbiddenKeys() first. This is the last line of defense — even if a
 * bug upstream leaks sensitive fields, they get stripped before the file
 * lands on disk. The preflight privacy check then verifies nothing slipped.
 */

const FORBIDDEN_KEYS = [
  "quantity", "avgCost", "totalCost", "targetAmount",
  "marketValue", "unrealizedPnl", "costBasis", "realizedPnl",
  "lastPrice", "source_values", "sources",
];

/** Recursively remove forbidden keys from any object/array tree. Mutates in-place. */
function stripForbiddenKeys(obj, pathLabel = "") {
  if (Array.isArray(obj)) {
    for (let i = obj.length - 1; i >= 0; i--) {
      stripForbiddenKeys(obj[i], `${pathLabel}[${i}]`);
    }
  } else if (obj && typeof obj === "object") {
    for (const key of Object.keys(obj)) {
      if (FORBIDDEN_KEYS.includes(key)) {
        console.warn(`   🧹 Stripped forbidden key "${key}" at ${pathLabel}.${key}`);
        delete obj[key];
      } else {
        stripForbiddenKeys(obj[key], `${pathLabel}.${key}`);
      }
    }
  }
  return obj;
}

/** Remove private execution details that can leak through otherwise-safe prose fields. */
function sanitizePublicText(value) {
  return String(value)
    .replace(/\border\s*(?:id|no\.?)?\s*[#:]?\s*(?=[A-Za-z0-9_-]{8,}\b)(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]+\b/gi, "broker order confirmed")
    .replace(/(?:订单|合同号)\s*[#：:]?\s*(?=[A-Za-z0-9_-]{8,})(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]+/g, "订单已确认")
    .replace(/\bMP\d{6,}\b/gi, "broker account")
    .replace(/\b\d[\d,]*(?:\.\d+)?[-\s]+(?:shares?|units?)\b/gi, "position")
    .replace(/\d[\d,]*(?:\.\d+)?\s*(?:股|份)/g, "仓位")
    .replace(/\b(buy|bought|sell|sold|add|added|trim|trimmed|exit|exited)\s+\d[\d,]*(?:\.\d+)?\s+(?=(?:at|@)\s*(?:USD\s*)?(?:HK\$|[$¥])?\d)/gi, "$1 position ")
    .replace(/\bremaining\s+\d[\d,]*(?:\.\d+)?\b/gi, "remaining position")
    .replace(/\boriginal\s+\d[\d,]*(?:\.\d+)?\b/gi, "original position")
    .replace(/\b\d[\d,]*(?:\.\d+)?\s*@\s*(?=(?:HK\$|[$¥])?\d)/gi, "at ")
    .replace(/(?:成交金额|成交额|金额)\s*(?:HK\$|[$¥])?\s*[\d,.]+(?:元|美元|港元)?/g, "")
    .replace(/\b(?:amount|proceeds)\s*(?:HK\$|[$¥])?\s*[\d,.]+/gi, "")
    .replace(/position\s+position/gi, "position")
    .replace(/仓位\s*@\s*/g, "仓位，成交价 ")
    .replace(/\s+([,.;，。；])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Recursively sanitize every string so CI fallback paths receive the same protection. */
function sanitizeNarrativeStrings(obj) {
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      obj[i] = typeof obj[i] === "string" ? sanitizePublicText(obj[i]) : sanitizeNarrativeStrings(obj[i]);
    }
  } else if (obj && typeof obj === "object") {
    for (const key of Object.keys(obj)) {
      obj[key] = typeof obj[key] === "string" ? sanitizePublicText(obj[key]) : sanitizeNarrativeStrings(obj[key]);
    }
  }
  return obj;
}

/** Sanitize + write JSON to OUTPUT_PATH. Used for all write paths. */
async function writeSanitizedOutput(data, label = "output") {
  const cleaned = JSON.parse(JSON.stringify(data)); // deep clone so we don't mutate caller's object
  stripForbiddenKeys(cleaned);
  sanitizeNarrativeStrings(cleaned);
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(cleaned, null, 2) + "\n");
  console.log(`✅ Wrote ${OUTPUT_PATH} (${label})`);
}
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
// Workspace root: rexliu-website/../.. — works on both Mac Mini (~/clawd/) and
// MacBook (~/Clawd Workspace/) since the script is located identically under
// projects/rexliu-website/scripts/ on each machine.
const WORKSPACE_ROOT = path.resolve(ROOT, "../..");

// ─── Paths ───────────────────────────────────────────────
const OVERRIDES_PATH = path.join(ROOT, "src/data/portfolio-overrides.json");
const ALLOCATION_MODEL_PATH = path.join(ROOT, "src/data/portfolio-model-targets.json");
const CAPITAL_MOBILITY_RISK_PATH = path.join(ROOT, "src/data/capital-mobility-risk.json");
const OUTPUT_PATH = path.join(ROOT, "src/data/portfolio-public.json");
const THERMOMETER_HISTORY = path.join(WORKSPACE_ROOT, "output/research/investment-strategy/macro/thermometer-history.jsonl");
const WATCHLIST_INDEX = path.join(WORKSPACE_ROOT, "output/research/investment-strategy/macro/watchlist-scan-index.json");


const CONVEX_URL = process.env.PORTFOLIO_CONVEX_URL || "https://fleet-heron-880.convex.cloud";
const FETCH_TIMEOUT_MS = Number(process.env.PORTFOLIO_FETCH_TIMEOUT_MS || 15000);
const PRIVATE_PORTFOLIO_PATH = path.join(WORKSPACE_ROOT, "data/portfolio/portfolio.json");
const CRYPTO_MONITOR_STATE_PATH = path.join(WORKSPACE_ROOT, "data/crypto-monitor-state.json");
const CRYPTO_DCA_STATUS_PATH = path.join(WORKSPACE_ROOT, "data/crypto-dca-status.json");
const MARKET_DATA_DIR = path.join(WORKSPACE_ROOT, "data/market");
const PORTFOLIO_HISTORY_DIR = path.join(WORKSPACE_ROOT, "data/portfolio/portfolio-history");
const CRYPTO_PORTFOLIO_HISTORY_PATH = path.join(WORKSPACE_ROOT, "data/portfolio/portfolio-crypto-history.json");
const BOTTOM_TRACKER_PATH = path.join(WORKSPACE_ROOT, "projects/crypto-bottom-tracker/web_data.json");
const TIMESERIES_PATH = path.join(WORKSPACE_ROOT, "data/crypto-timeseries.json");
const NEWS_DIGEST_PATH = path.join(WORKSPACE_ROOT, "data/portfolio-news-digest.json");
const DAILY_SNAPSHOT_DIR = path.join(WORKSPACE_ROOT, "output/research/investment-strategy/portfolio/snapshots");
const GOLD_TRACKER_PATH = path.join(WORKSPACE_ROOT, "data/gold-tracker.json");
const GOLD_TIMESERIES_PATH = path.join(WORKSPACE_ROOT, "data/gold-timeseries.json");

// ─── Small utilities ─────────────────────────────────────

/** Count watchlist tickers with score >= 5 on the latest scan row; 0 if scan older than 14d. */
function computeWeeklyScanHits() {
  try {
    if (!fs.existsSync(WATCHLIST_INDEX)) return 0;
    const idx = JSON.parse(fs.readFileSync(WATCHLIST_INDEX, "utf8"));
    const dates = idx.dates || [];
    const scores = idx.scores || [];
    if (!dates.length || !scores.length) return 0;
    const lastDate = dates[dates.length - 1];
    const ageDays = (Date.now() - new Date(lastDate + "T00:00:00+08:00").getTime()) / 86400000;
    if (!Number.isFinite(ageDays) || ageDays > 14) return 0;
    const row = scores[scores.length - 1] || [];
    return row.filter((v) => typeof v === "number" && v >= 5).length;
  } catch {
    return 0;
  }
}

async function readJson(filepath, fallback = null) {
  try {
    const buf = await fs.readFile(filepath, "utf8");
    return JSON.parse(buf);
  } catch (err) {
    console.warn(`  ⚠️  Cannot read ${filepath}: ${err.code || err.message}`);
    return fallback;
  }
}

async function readJsonl(filepath, fallback = []) {
  try {
    const buf = await fs.readFile(filepath, "utf8");
    return buf.split("\n").filter(Boolean).map((line) => {
      try { return JSON.parse(line); } catch { return null; }
    }).filter(Boolean);
  } catch (err) {
    console.warn(`  ⚠️  Cannot read ${filepath}: ${err.code || err.message}`);
    return fallback;
  }
}

function applyAllocationModel(overrides, allocationModel) {
  const allocation = JSON.parse(JSON.stringify(overrides.allocation || { categories: [] }));
  const modelById = new Map((allocationModel?.categories || []).map((category) => [category.id, category]));

  allocation.model = allocationModel
    ? {
        schema: allocationModel._meta?.schema || null,
        version: allocationModel._meta?.version || null,
        generated_at: allocationModel._meta?.generated_at || null,
        regime: allocationModel.regime || null,
      }
    : null;
  allocation.risk_free_rate = allocationModel?.risk_free_rate_pct ?? 3;
  allocation.categories = (allocation.categories || []).map((category) => {
    const modelCategory = modelById.get(category.id);
    if (!modelCategory) return category;
    return {
      ...category,
      target_pct: modelCategory.target_pct ?? category.target_pct,
      model_target_pct: modelCategory.target_pct ?? category.target_pct,
      raw_model_target_pct: modelCategory.raw_target_pct ?? null,
      signal_score: modelCategory.signal_score ?? null,
      expected_return_pct: modelCategory.expected_return_pct ?? category.expected_return_pct,
      annual_volatility_pct: modelCategory.annual_volatility_pct ?? category.annual_volatility_pct,
      current_pct: modelCategory.current_pct ?? category.current_pct,
      drift_pp: modelCategory.drift_pp ?? category.drift_pp,
      model_action: modelCategory.action || null,
      model_rationale_en: modelCategory.rationale_en || null,
      model_rationale_zh: modelCategory.rationale_zh || null,
      model_current_pct: modelCategory.current_pct ?? null,
      model_drift_pp: modelCategory.drift_pp ?? null,
    };
  });
  return allocation;
}

async function convexQuery(path, args = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(`${CONVEX_URL}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, args, format: "json" }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (data.status === "error") throw new Error(data.errorMessage);
    return data.value;
  } catch (err) {
    clearTimeout(timer);
    console.warn(`  ⚠️  Convex ${path} failed: ${err.message}`);
    return null;
  }
}

/**
 * Find the latest market data file in MARKET_DATA_DIR.
 * Tries today's date first, then walks back up to 7 days.
 * Returns { filepath, dateStr } or null.
 */
async function findLatestMarketData() {
  const dir = MARKET_DATA_DIR;
  try {
    const files = await fs.readdir(dir);
    const jsonFiles = files.filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    if (jsonFiles.length === 0) return null;
    // Pick the most recent file (last in sorted order)
    const latest = jsonFiles[jsonFiles.length - 1];
    return { filepath: path.join(dir, latest), dateStr: latest.replace(".json", "") };
  } catch {
    return null;
  }
}

/**
 * Build monthly allocation history from portfolio-history directory.
 * Returns { history: [...] } or { history: [] } on error.
 */
async function buildAllocationHistory(privatePortfolio = null) {
  // Non-investable categories excluded from allocation base
  const NON_INVESTABLE = new Set(["note"]);
  // 按有知有行分类：
  // Funds = 银行+余额宝+微信+高端稳健+买房基金+教育基金+应收
  // Stocks = 且慢+未来世代(非黄金部分)+A股个股+美股
  // Stablecoin = 稳定生息
  // Crypto = 加密永生+加密交易
  // Gold = 从未来世代拆出的国泰黄金ETF
  const BUCKET_AGG = {
    stablecoin: ["stablecoin"],
    funds: ["liquid", "yanerhigh", "wulongzhi", "house", "education", "receivable"],
    gold: [], // computed dynamically from future.breakdown
    stocks: ["qieman", "future", "rex_stock", "us_stock"],
    crypto: ["crypto", "crypto_ivy"],
  };

  try {
    const files = await fs.readdir(PORTFOLIO_HISTORY_DIR);
    const jsonFiles = files.filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort();

    const history = [];
    for (const file of jsonFiles) {
      const data = await readJson(path.join(PORTFOLIO_HISTORY_DIR, file));
      if (!data || !data.breakdown) continue;
      const breakdownKeys = Object.keys(data.breakdown).filter((k) => k !== "note");
      if (breakdownKeys.length === 0) continue;

      // Investable base = total minus non-investable categories
      const investable = Object.entries(data.breakdown)
        .filter(([k]) => !NON_INVESTABLE.has(k))
        .reduce((sum, [, v]) => sum + (Number(v) || 0), 0);
      if (investable <= 0) continue;

      const buckets = {};
      for (const [destKey, srcKeys] of Object.entries(BUCKET_AGG)) {
        const val = srcKeys.reduce((s, k) => s + (Number(data.breakdown[k]) || 0), 0);
        if (val > 0) {
          buckets[destKey] = Math.round((val / investable) * 100);
        }
      }
      // If monthly snapshot recorded Qieman penetration, reclassify Qieman bond/cash/gold out of stocks
      const qVal = Number(data.breakdown.qieman) || 0;
      const qPenHist = data.qiemanPenetration?.bucketAmounts || data.qiemanPenetration?.buckets;
      if (qVal > 0 && qPenHist) {
        const qs = Math.max(0, Number(qPenHist.stocks) || 0);
        const qf = Math.max(0, Number(qPenHist.funds) || 0);
        const qg = Math.max(0, Number(qPenHist.gold) || 0);
        const qDenom = qs + qf + qg;
        if (qDenom > 0) {
          const nonStockVal = qVal * ((qf + qg) / qDenom);
          const qFundsPct = Math.round((qVal * (qf / qDenom) / investable) * 100);
          const qGoldPct = Math.round((qVal * (qg / qDenom) / investable) * 100);
          const qShiftPct = Math.round((nonStockVal / investable) * 100);
          if (qShiftPct > 0 && (buckets.stocks || 0) >= qShiftPct) {
            buckets.stocks -= qShiftPct;
            buckets.funds = (buckets.funds || 0) + qFundsPct;
            if (qGoldPct > 0) buckets.gold = (buckets.gold || 0) + qGoldPct;
          }
        }
      }
      // Extract gold from stocks' future portion
      // For history snapshots without breakdown, use current ratio as estimate
      const futureVal = Number(data.breakdown.future) || 0;
      if (futureVal > 0) {
        // Try to get gold from breakdown sub-structure (current data)
        const futureBreakdown = data.breakdown_future || data.future_breakdown;
        let goldVal = 0;
        if (futureBreakdown && futureBreakdown["国泰黄金ETF_A"]) {
          goldVal = Number(futureBreakdown["国泰黄金ETF_A"].amount) || 0;
        } else {
          // Fallback: use current privatePortfolio gold ratio for history estimates
          const goldRatio = privatePortfolio?.assets?.find(a => a.id === "future")?.breakdown?.["国泰黄金ETF_A"]?.amount;
          const futureCurrent = privatePortfolio?.assets?.find(a => a.id === "future")?.amount;
          if (goldRatio && futureCurrent && futureCurrent > 0) {
            goldVal = Math.round(futureVal * (goldRatio / futureCurrent));
          }
        }
        if (goldVal > 0) {
          const goldPct = Math.round((goldVal / investable) * 100);
          const stockPctOld = buckets.stocks || 0;
          if (stockPctOld > goldPct) {
            buckets.gold = goldPct;
            buckets.stocks = stockPctOld - goldPct;
          }
        }
      }

      const dateMonth = file.replace(".json", "");
      history.push({
        date: dateMonth,
        total_net_worth_wan: data.totalNetWorthWan ?? Math.round(investable / 10000),
        buckets,
      });
    }
    return { history };
  } catch (err) {
    console.warn(`  ⚠️  Cannot build allocation history: ${err.message}`);
    return { history: [] };
  }
}


// ─── Crypto Portfolio Value Index ────────────────────────
/**
 * Build crypto portfolio value index from daily history.
 * Returns { data: [...], metrics: {...} } or null.
 * All monetary values are normalized to index (base=100) — no absolute amounts exposed.
 */
async function buildCryptoPortfolioHistory() {
  try {
    const raw = await fs.readFile(CRYPTO_PORTFOLIO_HISTORY_PATH, "utf-8").catch(() => null);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const daily = parsed.daily || [];
    if (daily.length < 2) return null;

    const baseTotal = daily[0].total;
    if (!baseTotal || baseTotal <= 0) return null;

    // Build index data (sample every 3 days to keep JSON lean)
    const sampled = [];
    for (let i = 0; i < daily.length; i += 3) {
      sampled.push(daily[i]);
    }
    // Always include the last entry
    if (sampled[sampled.length - 1] !== daily[daily.length - 1]) {
      sampled.push(daily[daily.length - 1]);
    }

    const data = sampled.map((d) => ({
      date: d.date,
      index: Math.round((d.total / baseTotal) * 10000) / 100,
    }));

    // Calculate metrics
    const totals = daily.map((d) => d.total);
    // Max drawdown: largest peak-to-trough decline anywhere in history
    let runningMax = totals[0];
    let maxDD = 0;
    for (const t of totals) {
      if (t > runningMax) runningMax = t;
      const dd = (t - runningMax) / runningMax;
      if (dd < maxDD) maxDD = dd;
    }
    const maxDrawdownPct = Math.round(maxDD * 10000) / 100;

    // Current drawdown: from all-time high to today
    const maxVal = Math.max(...totals);
    const currentVal = totals[totals.length - 1];
    const currentDrawdownPct = Math.round(((currentVal - maxVal) / maxVal) * 10000) / 100;

    // Daily returns for BTC beta and annualized volatility
    const dailyReturns = [];
    for (let i = 1; i < daily.length; i++) {
      if (daily[i - 1].total > 0) {
        dailyReturns.push((daily[i].total - daily[i - 1].total) / daily[i - 1].total);
      }
    }

    const avgReturn = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
    const variance = dailyReturns.reduce((a, r) => a + (r - avgReturn) ** 2, 0) / dailyReturns.length;
    const dailyVol = Math.sqrt(variance);
    const annualizedVolatility = Math.round(dailyVol * Math.sqrt(365) * 10000) / 100;

    // BTC beta: correlate portfolio returns with BTC price changes
    const btcAssets = daily.map((d) => d.assets?.BTC || 0);
    let btcBeta = 0;
    if (btcAssets.length > 30) {
      const btcReturns = [];
      for (let i = 1; i < btcAssets.length; i++) {
        if (btcAssets[i - 1] > 0) {
          btcReturns.push((btcAssets[i] - btcAssets[i - 1]) / btcAssets[i - 1]);
        }
      }
      if (btcReturns.length > 20) {
        const n = Math.min(dailyReturns.length, btcReturns.length);
        const pr = dailyReturns.slice(-n);
        const br = btcReturns.slice(-n);
        const pAvg = pr.reduce((a, b) => a + b, 0) / n;
        const bAvg = br.reduce((a, b) => a + b, 0) / n;
        let cov = 0, bVar = 0;
        for (let i = 0; i < n; i++) {
          cov += (pr[i] - pAvg) * (br[i] - bAvg);
          bVar += (br[i] - bAvg) ** 2;
        }
        cov /= n;
        bVar /= n;
        btcBeta = bVar > 0 ? Math.round((cov / bVar) * 100) / 100 : 0;
      }
    }

    return {
      data,
      metrics: {
        max_drawdown_pct: maxDrawdownPct,
        current_drawdown_pct: currentDrawdownPct,
        btc_beta: btcBeta,
        annualized_volatility: annualizedVolatility,
      },
    };
  } catch (e) {
    console.warn(`   ⚠️  Portfolio history: ${e.message}`);
    return null;
  }
}

// ─── Regime transform ────────────────────────────────────

function buildRegime(history, fallback) {
  const parsed = history
    .filter((r) => r.date && r.signals)
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  // Current: latest in history, else fallback
  let current;
  if (parsed.length > 0) {
    const latest = parsed[parsed.length - 1];
    const signals = {};
    for (const [k, v] of Object.entries(latest.signals || {})) {
      if (!v) continue;
      // Fallback to the hand-edited override value (e.g. Policy → "胶着")
      // when the thermometer scrape doesn't produce a numeric/string value
      // for this signal — avoids a bare "-" on the page.
      const fallbackValue = fallback?.signals?.[k]?.value;
      let value = formatSignalValue(k, v);
      if ((value === "-" || value === "") && fallbackValue) value = fallbackValue;
      signals[k] = {
        label: labelForSignal(k),
        value,
        light: v.light || fallback?.signals?.[k]?.light || "yellow",
      };
    }
    current = {
      label: latest.regime || "中性期",
      label_en: regimeEn(latest.regime),
      aggression: latest.aggression || "中",
      green_count: latest.green_count ?? 0,
      total_signals: latest.total_signals ?? 5,
      signals,
    };
  } else if (fallback) {
    current = {
      label: fallback.regime.label,
      label_en: fallback.regime.label_en,
      aggression: fallback.regime.aggression,
      green_count: fallback.regime.green_count,
      total_signals: 5,
      signals: fallback.signals,
    };
  }

  // History for chart (last 60 days). Include per-signal light so the page
  // can render a 5-signals × N-days grid when the line-chart doesn't have
  // enough points yet (< 7 days).
  const history60d = parsed.slice(-60).map((r) => {
    const lights = {};
    const signalDetails = {};
    for (const [k, v] of Object.entries(r.signals || {})) {
      if (v && v.light) lights[k] = v.light;
      if (v) signalDetails[k] = { value: v.value, light: v.light || 'gray', status: v.status || null };
    }
    return {
      date: r.date,
      regime: r.regime,
      green_count: r.green_count,
      aggression: r.aggression || null,
      vix: r.signals?.vix?.value ?? null,
      lights,
      signalDetails,
    };
  });

  return { current, history_60d: history60d };
}

function labelForSignal(key) {
  return ({
    tnx: "10Y UST",
    dxy: "DXY",
    vix: "VIX",
    naaim: "NAAIM",
    policy: "Policy",
  })[key] || key;
}

function formatSignalValue(key, v) {
  if (v.value == null) return "-";
  if (key === "tnx") return `${v.value}%`;
  if (key === "policy") return v.status || "-";
  return `${v.value}`;
}

function regimeEn(label) {
  return ({ 进攻期: "Offensive", 中性期: "Neutral", 防御期: "Defensive" })[label] || label;
}

// ─── Crypto sanitize transform ───────────────────────────

/**
 * Strip sensitive fields from private portfolio crypto data.
 * Output is safe for the public website.
 *
 * Privacy invariants:
 *   - NO amount / sources / source_values (per-exchange balances)
 *   - NO dust assets (value < $1)
 *   - Stablecoin aggregated as bucket-level summary only
 *   - Portfolio % calculated against totalAssets (private CNY→USD conversion is NOT
 *     done here — we use the raw crypto.total / private totalAssets ratio, which is
 *     correct because both are already in USD).
 */
function sanitizeCrypto(privatePortfolio, convexPositions = []) {
  const crypto = privatePortfolio?.crypto;
  const privateAssets = crypto?.assets || [];
  const convexAssets = (convexPositions || [])
    .filter((p) => p.status === "active" && p.market === "crypto")
    .map((p) => ({ symbol: p.symbol, value: 1 }));
  const sourceAssets = privateAssets.length ? privateAssets : convexAssets;
  if (!sourceAssets.length) return null;

  const PUBLIC_SYMBOLS = ["BTC", "SNEK"];

  // Static thesis data — public-facing, no sensitive info
  const THESIS = {
    BTC: {
      tags_en: ["Digital Gold", "Macro Uncertainty Hedge"],
      tags_zh: ["数字黄金", "宏观对冲"],
      thesis_en: "Non-derivative bet on sovereign money. DCA through bottom-tracker signals — the system doesn't predict price, it detects accumulation windows.",
      thesis_zh: "非衍生品的货币主权押注。通过底部追踪信号 DCA——系统不预测价格，只判断建仓窗口。",
      strategy_en: "Bottom Tracker",
      strategy_zh: "底部追踪",
      driver_factors_en: ["Liquidity", "USD", "Regulation"],
      driver_factors_zh: ["流动性", "美元", "监管"],
    },
    SNEK: {
      tags_en: ["Long-term Lottery", "Cardano Ecosystem", "Community", "Meme"],
      tags_zh: ["长期彩票仓", "Cardano 生态", "社区驱动", "Meme"],
      thesis_en: "Personal long-term lottery holding. No current sale and no regular portfolio budget; review only on structural protocol security, liquidity, or Cardano ecosystem failure.",
      thesis_zh: "个人长期彩票仓，当前暂不卖、不追加常规投资预算；仅在协议安全、持续流动性或 Cardano 生态结构性失效时复核。",
      strategy_en: "Long-term Lottery Hold",
      strategy_zh: "长期彩票仓持有",
      driver_factors_en: ["Cardano Liquidity", "Community Momentum", "Regulation"],
      driver_factors_zh: ["Cardano 流动性", "社区动能", "监管"],
    },
  };

  // Non-stablecoin positions — no dollar amounts, no percentages, no prices
  const positions = sourceAssets
    .filter((a) => PUBLIC_SYMBOLS.includes(a.symbol) && (a.value ?? 1) >= 1)
    .map((a) => ({
      symbol: a.symbol,
      role: a.symbol === "BTC" ? "core" : "lottery",
      ...THESIS[a.symbol],
    }));

  return {
    updated_at: crypto?.lastUpdated || privatePortfolio?.lastUpdated || null,
    positions,
  };
}

// ─── Monitor state sanitize transform ───────────────────

/**
 * Extract public-safe fields from crypto-monitor-state.json.
 *
 * Privacy invariants:
 *   - NO total_assets_usd / stablecoin value_usd / crypto value_usd (absolute $)
 *   - NO individual stablecoin asset details
 *   - Pct, status, signals, conditions — all safe
 */
function sanitizeMonitorState(monitorState, dcaStatus, marketData = null, bottomTrackerData = null) {
  if (!monitorState) return null;

  const alloc = monitorState.allocation || {};
  const macro = monitorState.macro || {};
  const dca = monitorState.dca || {};
  const stable = monitorState.stablecoin_health || {};
  const snek = monitorState.snek || {};
  const ds = monitorState.data_sources || {};

  // Extract 8 bottom tracker indicators — enrich with EN names + cleaned detail
  const IND_META = {
    "市场极度恐慌": { en: "Fear & Greed Index", desc_en: "Crypto market sentiment composite (0–100)", desc_zh: "加密市场情绪综合指数（0–100）" },
    "矿工投降": { en: "Miner Capitulation", desc_en: "BTC drawdown from ATH + miner revenue stress", desc_zh: "BTC 距高点回撤 + 矿工收入压力" },
    "黑天鹅强度": { en: "Black Swan Intensity", desc_en: "Multi-factor tail-risk model (BSS)", desc_zh: "多因子尾部风险模型（BSS）" },
    "宏观股市熊市": { en: "Macro VIX", desc_en: "S&P 500 implied volatility", desc_zh: "标普500隐含波动率" },
    "场外资金储备": { en: "OTC Reserve (SSR)", desc_en: "Stablecoin Supply Ratio — off-exchange liquidity", desc_zh: "稳定币供应比率 — 场外流动性" },
    "MVRV Z-Score": { en: "MVRV Z-Score", desc_en: "Market-to-Realized Value ratio (deviation from historical mean)", desc_zh: "市值/已实现价值比（偏离历史均值程度）" },
    "BTC ETF资金流": { en: "BTC ETF Flow", desc_en: "Daily net inflow/outflow of spot BTC ETFs (USD millions)", desc_zh: "BTC 现货 ETF 每日净流入/流出（百万美元）" },
    "美元指数DXY": { en: "Dollar Index (DXY)", desc_en: "US Dollar strength — inverse correlation with BTC", desc_zh: "美元强度 — 与 BTC 负相关" },
  };
  const statusScore = { green: 80, yellow: 50, red: 20 };
  const bottomTrackerIndicators = (bottomTrackerData?.indicators || []).map((ind) => {
    const meta = IND_META[ind.name] || {};
    // Clean detail: strip emoji + redact USD amounts + trailing parenthetical context label
    let cleanDetail = (ind.data || ind.fullText || "").replace(/[\u{1F7E0}\u{1F7E1}\u{1F534}\u{1F7E2}\u{2705}\u{274C}\u{2B50}]\s*/gu, "").trim();
    cleanDetail = cleanDetail.replace(/\$\d[\d,.]*/g, "$XX,XXX");
    // Extract change value BEFORE stripping (for CHG column)
    const deltaMatch = cleanDetail.match(/[,，]?\s*变化[:：]?\s*([+-]?\d+\.?\d*)/);
    const delta = deltaMatch ? parseFloat(deltaMatch[1]) : null;
    // Strip trailing change value (变化:+N or 变化:-N) — that goes to CHG column
    let detailBase = cleanDetail.replace(/[,，]?\s*变化[:：]?\s*[+-]?\d+\.?\d*/g, "").trim();
    // Strip outer parentheses if wrapping the whole string
    detailBase = detailBase.replace(/^\s*[（(](.*)[)）]\s*$/, "$1").trim().replace(/,\s*$/, "").trim();
    // Bilingual detail: split Chinese and English versions
    const detail_zh = detailBase
      .replace(/[(（][A-Za-z0-9:/$%,.\s+\-]+[)）]/g, "")  // remove parenthetical English/Chinese
      .replace(/[\u4e00-\u9fff]+[(（][^)）]*[)）]/g, (m) => m.replace(/[(（][^)）]*[)）]/g, ""))  // 移除中文后的括号
      .replace(/\s+/g, " ").trim().replace(/,?\s*$/, "");
    const detail_en = detailBase
      .replace(/当前/g, "Current").replace(/回撤/g, "Drawdown").replace(/价格/g, "Price")
      .replace(/场外充裕/g, "Abundant OTC").replace(/严重低估/g, "Severely Undervalued")
      .replace(/资金中性/g, "Neutral Flow")
      .replace(/美元偏弱（利好风险）/g, "Weak USD (risk-on)")
      .replace(/美元偏弱/g, "Weak USD")
      .replace(/机构大幅流出/g, "heavy institutional outflow")
      .replace(/机构大幅流入/g, "heavy institutional inflow")
      .replace(/机构流出/g, "institutional outflow")
      .replace(/机构流入/g, "institutional inflow")
      .replace(/观测日/g, "as of")
      .replace(/来源/g, "source")
      .replace(/[\u4e00-\u9fff（）]+/g, "")  // strip remaining Chinese
      .replace(/\(([A-Za-z0-9:/$%,.\s+\-]+)\)/g, "$1")  // unwrap parenthetical English
      .replace(/,\s*,+/g, ",")           // collapse empty slots left by stripped Chinese
      .replace(/:\s*(?=,|$)/g, "")        // drop orphan colons (e.g. ":2026" kept, ":," gone)
      .replace(/,\s*:/g, ", ")
      .replace(/^[,\s]+|[,\s]+$/g, "")
      .replace(/,\s*$/, "").replace(/\s+/g, " ").trim() || detailBase;
    return {
      name_zh: ind.name,
      name_en: meta.en || ind.name,
      status: ind.status,
      score: ind.score ?? statusScore[ind.status] ?? 50,
      detail_en,
      detail_zh,
      delta,
      desc_en: meta.desc_en || "",
      desc_zh: meta.desc_zh || "",
    };
  });

  // Extract ETF flow from bottom tracker indicators (for side card)
  const etfIndicator = (bottomTrackerData?.indicators || []).find((i) => i.name === "BTC ETF资金流" || i.name?.includes("ETF"));
  const etfFlowMatch = etfIndicator?.data?.match(/(-?\d+(?:\.\d+)?)[MmBb]/);
  const etfFlowValue = etfFlowMatch ? parseFloat(etfFlowMatch[1]) : null;
  // Prefer structured provenance for English detail (avoids Chinese-strip orphans like "-635.6M,, :date")
  {
    const etfBuilt = bottomTrackerIndicators.find((i) => i.name_zh === "BTC ETF资金流" || (i.name_en || "").includes("ETF"));
    const prov = etfIndicator?.provenance;
    if (etfBuilt && prov && typeof prov.btc_etf_net_flow_m === "number") {
      const m = prov.btc_etf_net_flow_m;
      const flowWord = m <= -100 ? "heavy institutional outflow" : m < 0 ? "net outflow" : m >= 100 ? "heavy institutional inflow" : "net inflow";
      const asOf = prov.date || "";
      const src = prov.source || "farside";
      etfBuilt.detail_en = `${m}M, ${flowWord}${asOf ? `, as of ${asOf}` : ""}, source: ${src}`;
    }
  }

  // Extract FGI 7-day history from market data file
  const fgiHistory7d = marketData?.sections?.macro?.fear_greed?.history_7d || null;

  // Build action signals from allocation gaps + DCA status
  const signals = [];
  const cryptoAlloc = alloc.crypto || {};
  const stableAlloc = alloc.stablecoin || {};

  if (cryptoAlloc.status === "underweight") {
    const dcaStatus2 = dcaStatus || dca.dca || {};
    signals.push({
      priority: Math.abs(cryptoAlloc.gap_pp || 0) > 5 ? 1 : 2,
      type: "crypto_underweight",
      detail: `Crypto ${cryptoAlloc.pct}% (target ${cryptoAlloc.target_pct}%), DCA ${dcaStatus2.status || dca.dca?.status || "unknown"}`,
    });
  } else if (cryptoAlloc.status === "overweight") {
    signals.push({
      priority: 1,
      type: "crypto_overweight",
      detail: `Crypto ${cryptoAlloc.pct}% exceeds target ${cryptoAlloc.target_pct}%`,
    });
  }

  if (stableAlloc.gap_pp && Math.abs(stableAlloc.gap_pp) > 3) {
    signals.push({
      priority: Math.abs(stableAlloc.gap_pp) > 5 ? 1 : 2,
      type: stableAlloc.gap_pp > 0 ? "stablecoin_overweight" : "stablecoin_underweight",
      detail: `Stablecoin ${stableAlloc.pct}% (target ${stableAlloc.target_pct}%)`,
    });
  }

  if (stable.depeg_alerts?.length > 0) {
    signals.push({
      priority: 0,
      type: "depeg_alert",
      detail: `${stable.depeg_alerts.length} stablecoin depeg alert(s)`,
    });
  }

  // Sort by priority (lower = more urgent)
  signals.sort((a, b) => a.priority - b.priority);

  return {
    generated_at: monitorState.generated_at || null,
    data_freshness: {
      market_data_available: ds.market_data_available || false,
      bottom_tracker_available: ds.bottom_tracker_available || false,
      dca_status_available: ds.dca_status_available || false,
      market_data_date: ds.market_data_date || null,
    },
    allocation: {
      crypto: {
        pct: cryptoAlloc.pct ?? null,
        target_pct: cryptoAlloc.target_pct ?? null,
        gap_pp: cryptoAlloc.gap_pp ?? null,
        status: cryptoAlloc.status || null,
      },
      stablecoin: {
        pct: stableAlloc.pct ?? null,
        target_pct: stableAlloc.target_pct ?? null,
        gap_pp: stableAlloc.gap_pp ?? null,
        status: stableAlloc.status || null,
      },
    },
    macro: {
      fear_greed: macro.fear_greed ?? null,
      fear_greed_7d: fgiHistory7d,
      btc_change_24h: macro.btc_change_24h ?? null,
      signals: (macro.signals || []).slice(0, 5),
    },
    bottom_tracker: {
      score: bottomTrackerData?.weightedScore ?? bottomTrackerData?.weighted_score ?? dca.bottom_tracker?.weighted_score ?? null,
      status: bottomTrackerData?.marketStatus || bottomTrackerData?.market_status || dca.bottom_tracker?.status || null,
      indicators: bottomTrackerIndicators,
    },
    etf: {
      btc_etf_net_flow_m: etfFlowValue,
      etfs: [], // granular per-fund data not available from current source
    },
    dca: {
      status: dcaStatus?.status || dca.dca?.status || null,
      score: dcaStatus?.score ?? dca.dca?.score ?? null,
      met_count: dcaStatus?.met_count ?? null,
      min_required: dcaStatus?.min_required ?? null,
      reason: dcaStatus?.reason || dca.dca?.reason || null,
      conditions: (dcaStatus?.conditions || dca.dca?.conditions || []).map((c) => ({
        id: c.id,
        met: c.met || false,
        detail: c.detail || null,
      })),
      updated_at: dcaStatus?.updated_at || dca.dca?.updated_at || null,
    },
    stablecoin_health: {
      apy_current_pct: stable.apy_current_pct ?? null,
      depeg_alerts: stable.depeg_alerts || [],
      chain_supply_status: stable.chain_supply_usd ? "normal" : null,
    },
    snek: {
      has_position: snek.has_position || false,
      signals: (snek.signals || []).slice(0, 5),
      note: snek.note || null,
    },
    action_signals: signals,
  };
}

// ─── Positions transform ─────────────────────────────────

function redactDollarAmounts(text) {
  if (!text || typeof text !== "string") return text || null;
  return text.replace(/\$\s*\d[\d,.]*/g, "$XX,XXX");
}

function buildPositions(convexPositions, convexRules, convexEvents, overrides) {
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD in UTC

  const rulesBySymbol = {};
  for (const r of convexRules || []) {
    (rulesBySymbol[r.symbol] = rulesBySymbol[r.symbol] || []).push(r);
  }
  // Only keep future events (eventDate >= today)
  const futureEvents = (convexEvents || []).filter((e) => (e.eventDate || "") >= today);
  const eventsBySymbol = {};
  for (const e of futureEvents) {
    (eventsBySymbol[e.symbol] = eventsBySymbol[e.symbol] || []).push(e);
  }

  const flagMap = { cn: "🇨🇳", hk: "🇭🇰", us: "🇺🇸" };
  const marketOrder = { us: 0, hk: 1, cn: 2 };

  const positions = (convexPositions || []).map((p) => {
    const override = overrides.positions?.[p.symbol] || {};
    const rules = rulesBySymbol[p.symbol] || [];
    const events = (eventsBySymbol[p.symbol] || []).sort((a, b) => (a.eventDate < b.eventDate ? -1 : 1));

    // Distance to stop: use stop_loss or technical_stop rule, express as % (not $)
    const stopRule = rules.find((r) => r.ruleType === "stop_loss" || r.ruleType === "technical_stop");
    let stop = null;
    if (stopRule && p.lastPrice && stopRule.value) {
      const pct = ((p.lastPrice - Number(stopRule.value)) / p.lastPrice) * 100;
      let severity = "gray";
      if (pct < 10) severity = "red";
      else if (pct < 20) severity = "yellow";
      stop = {
        type: stopRule.ruleType,
        level_pct_from_current: `-${pct.toFixed(1)}%`,
        severity,
        description: stopRule.description || null,
      };
    }

    // Target price: severity=warning is primary 12M target, severity=info is optimistic
    const targetRules = rules.filter((r) => r.ruleType === "target_price");
    const primaryTarget = targetRules.find((r) => r.severity === "warning");
    const optimisticTarget = targetRules.find((r) => r.severity === "info");
    let target = null;
    if (primaryTarget) {
      const targetPrice = Number(primaryTarget.value);
      const refPrice = p.lastPrice || p.avgCost;
      const pctAway = refPrice
        ? ((targetPrice - refPrice) / refPrice) * 100
        : null;
      target = {
        price_pct_from_current: pctAway !== null ? `+${pctAway.toFixed(1)}%` : null,
        description: redactDollarAmounts(primaryTarget.description) || null,
        optimistic_price: optimisticTarget ? null : null,
      };
    }

    const nextEvent = events[0]
      ? {
          date: events[0].eventDate,
          label: redactDollarAmounts(events[0].event),
          urgency: events[0].urgency || 2,
        }
      : null;

    return {
      symbol: p.symbol,
      market: p.market,
      flag: flagMap[p.market] || "🏳️",
      sector_tags_en: p.sectorTagsEn || override.sector_tags_en || [],
      sector_tags_zh: p.sectorTagsZh || override.sector_tags_zh || [],
      driver_factors_en: override.driver_factors_en || [],
      driver_factors_zh: override.driver_factors_zh || [],
      thesis_en: p.thesisEn || override.thesis_en || "",
      thesis_zh: p.thesisZh || override.thesis_zh || "",
      stage: p.stage ?? override.stage ?? 7,
      status_en: p.statusEn || override.status_en || "Active",
      status_zh: p.statusZh || override.status_zh || "持有中",
      conviction: p.conviction || override.conviction || "medium",
      horizon: p.horizon || override.horizon || "long",
      entry_year: p.entryYear ?? override.entry_year ?? null,
      layer: p.layer || override.layer || null,
      layer_label_en: p.layerLabelEn || override.layer_label_en || null,
      layer_label_zh: p.layerLabelZh || override.layer_label_zh || null,
      stop,
      target,
      next_event: nextEvent,
    };
  });

  positions.sort((a, b) => {
    const mo = (marketOrder[a.market] ?? 9) - (marketOrder[b.market] ?? 9);
    return mo !== 0 ? mo : a.symbol.localeCompare(b.symbol);
  });

  return positions;
}

// ─── Main ────────────────────────────────────────────────

async function hasWorkspaceExternalData() {
  // At least one of the 3 external data sources must exist for a meaningful
  // rebuild. In CI (GitHub Actions checks out only the rexliu-website repo),
  // none of them are present. When no external data
  // is available, trust the committed JSON as the canonical snapshot.
  const probes = [THERMOMETER_HISTORY, WATCHLIST_INDEX, PRIVATE_PORTFOLIO_PATH];
  for (const p of probes) {
    try {
      await fs.access(p);
      return true;
    } catch {
      /* missing */
    }
  }
  return false;
}

async function main() {
  console.log("🔧 Building portfolio-public.json\n");

  // 0. CI guard: skip rebuild when external workspace data isn't accessible.
  //    Keeps committed snapshot intact instead of overwriting with empties.
  if (!(await hasWorkspaceExternalData())) {
    console.log(
      "⚠️  No workspace-external data found (thermometer / watchlist / private portfolio)."
    );
    console.log(
      "   This is expected in CI. Sanitizing committed portfolio-public.json in-place."
    );
    // Even in CI, sanitize the committed file — strips any forbidden keys
    // that may have leaked from a local run, so the privacy check never fails.
    try {
      const existing = JSON.parse(await fs.readFile(OUTPUT_PATH, "utf8"));
      await writeSanitizedOutput(existing, "CI sanitize-only pass");
    } catch (err) {
      console.warn(`   ⚠️  Could not sanitize committed JSON: ${err.message}`);
    }
    return;
  }

  // 1. Load editorial overrides (required) + generated allocation model (optional)
  const overrides = await readJson(OVERRIDES_PATH);
  if (!overrides) {
    console.error("❌ Missing portfolio-overrides.json — cannot build");
    process.exit(1);
  }
  const allocationModel = await readJson(ALLOCATION_MODEL_PATH, null);
  const allocationConfig = applyAllocationModel(overrides, allocationModel);
  if (allocationModel) {
    console.log(`🧠 Allocation model: ${allocationModel.regime?.name || "unknown"} score=${allocationModel.regime?.score ?? "n/a"}`);
  } else {
    console.warn("   ⚠️  No allocation model output — falling back to portfolio-overrides allocation");
  }

  // 2. Fetch Convex structural data (with fallback to last output if down)
  console.log("📡 Fetching Convex...");
  const [positions, rules, events] = await Promise.all([
    convexQuery("portfolio:listPositions", {}),
    convexQuery("portfolio:listMonitorRules", {}),
    convexQuery("portfolio:listMonitorEvents", { status: "pending" }),
  ]);

  // 3. Read local historical files
  console.log("📚 Reading local history...");
  const thermometerHistory = await readJsonl(THERMOMETER_HISTORY);


  // 3b. Read private portfolio for crypto data
  console.log("🔐 Reading private portfolio (crypto)...");
  const privatePortfolio = await readJson(PRIVATE_PORTFOLIO_PATH);
  const crypto = sanitizeCrypto(privatePortfolio, positions);
  if (crypto) {
    console.log(`   ✅ Crypto: ${crypto.positions.length} positions`);
  } else {
    console.warn("   ⚠️  No crypto data in private portfolio — crypto section will be empty");
  }

  // 3c. Read crypto monitor state + DCA status + market data
  console.log("📊 Reading crypto monitor state...");
  const [monitorState, dcaStatus] = await Promise.all([
    readJson(CRYPTO_MONITOR_STATE_PATH),
    readJson(CRYPTO_DCA_STATUS_PATH),
  ]);

  // Read latest market data for ETF and FGI history
  const latestMarketInfo = await findLatestMarketData();
  const marketData = latestMarketInfo ? await readJson(latestMarketInfo.filepath) : null;

  // Read bottom tracker indicators
  const bottomTrackerRaw = await readJson(BOTTOM_TRACKER_PATH).catch(() => null);

  const cryptoMonitor = sanitizeMonitorState(monitorState, dcaStatus, marketData, bottomTrackerRaw);
  if (cryptoMonitor) {
    console.log(`   ✅ Monitor: ${cryptoMonitor.action_signals.length} action signal(s), DCA ${cryptoMonitor.dca.status}`);
    // Derive four-bucket overview from allocation categories (model-enriched when available)
    const allocCats = allocationConfig?.categories || [];
    cryptoMonitor.buckets = allocCats.map((c) => ({
      id: c.id,
      label_en: c.label_en || c.id,
      label_zh: c.label_zh || c.id,
      current_pct: c.current_pct ?? c.pct ?? null,
      target_pct: c.target_pct ?? null,
      drift_pp: c.drift_pp ?? null,
      color: c.color || "#6366f1",
      sub_tags_en: (c.sub_tags_en || []).slice(0, 3),
      sub_tags_zh: (c.sub_tags_zh || []).slice(0, 3),
    }));

    // Add ETF data from market data
    if (marketData?.sections?.etf) {
      const etfSection = marketData.sections.etf;
      cryptoMonitor.etf = {
        btc_etf_net_flow_m: etfSection.btc_etf_net_flow_m ?? null,
        btc_etf_total_volume_m: etfSection.btc_etf_total_volume_m ?? null,
        source: etfSection.source || null,
        etfs: (etfSection.etfs || []).map((e) => ({
          ticker: e.ticker,
          volume_usd_m: e.volume_usd_m ?? null,
        })),
        date: latestMarketInfo?.dateStr || null,
      };
      console.log(`   ✅ ETF: net flow $${etfSection.btc_etf_net_flow_m}M, ${etfSection.etfs?.length || 0} funds`);
    }
  } else {
    console.warn("   ⚠️  No monitor state — crypto management section will be empty");
  }

  // Add timeseries data (BTC price + FGI history) for master chart
  let cryptoTimeseries = null;
  try {
    const tsRaw = await fs.readFile(TIMESERIES_PATH, "utf-8").catch(() => null);
    if (tsRaw) {
      const ts = JSON.parse(tsRaw);
      const tsData = ts.data || [];
      cryptoTimeseries = {
        generated_at: ts.generated_at,
        latest: ts.latest || {},
        data: tsData.slice(-150).map((d) => ({
          date: d.date,
          btc_close: d.btc_close ?? null,
          btc_high: d.btc_high ?? null,
          btc_low: d.btc_low ?? null,
          fgi: d.fgi ?? null,
          fgi_label: d.fgi_label ?? null,
          composite: d.composite ?? null,
          delta_composite: d.delta_composite ?? null,
        })),
      };
      console.log(`   ✅ Timeseries: ${cryptoTimeseries.data.length} days BTC + FGI`);
    }
  } catch (e) {
    console.warn(`   ⚠️  Timeseries: ${e.message}`);
  }

  // Enrich Miner Capitulation indicator with real ATH drawdown from timeseries
  if (cryptoTimeseries?.data?.length >= 2 && cryptoMonitor?.bottom_tracker?.indicators) {
    const prices = cryptoTimeseries.data.map(d => d.btc_close).filter(p => p != null);
    if (prices.length > 0) {
      const ath = Math.max(...prices);
      const current = prices[prices.length - 1];
      const prev = prices[prices.length - 2];
      const drawdownPct = ((current - ath) / ath * 100).toFixed(1);
      const dailyChg = prev ? ((current - prev) / prev * 100).toFixed(1) : null;
      
      // Find and update the Miner Capitulation indicator
      const minerInd = cryptoMonitor.bottom_tracker.indicators.find(
        ind => ind.name_zh === "矿工投降" || ind.name_en === "Miner Capitulation"
      );
      if (minerInd) {
        minerInd.detail_en = `Drawdown: ${drawdownPct}%`;
        minerInd.detail_zh = `回撤: ${drawdownPct}%`;
        minerInd.delta = dailyChg ? parseFloat(dailyChg) : null;
      }
    }
  }

  // Public crypto positions intentionally expose thesis/role only.
  // Prices are not real-time enough for Active Positions cards; keep price data
  // inside the Crypto Intelligence timeseries panel instead of attaching it here.

  // SNEK Daily website content was retired: the frontend no longer renders
  // src/content/snek-daily, and the daily job now writes local archives + Telegram only.
  // Do not enrich public portfolio data from stale website markdown files.

  // Build crypto portfolio value index
  const cryptoPortfolioHistory = await buildCryptoPortfolioHistory();
  if (cryptoPortfolioHistory) {
    console.log(`   ✅ Portfolio index: ${cryptoPortfolioHistory.data.length} data points`);
  }

  // 3d. Build allocation history (monthly)
  console.log("📈 Building allocation history...");
  const allocationHistory = await buildAllocationHistory(privatePortfolio);
  if (allocationHistory.history.length > 0) {
    console.log(`   ✅ Allocation history: ${allocationHistory.history.length} months`);
  } else {
    console.warn("   ⚠️  No allocation history data available");
  }

  // Read gold tracker data
  const goldTrackerRaw = await readJson(GOLD_TRACKER_PATH);
  const goldTracker = goldTrackerRaw ? {
    generated_at: goldTrackerRaw.generated_at,
    price: goldTrackerRaw.price,
    technical: goldTrackerRaw.technical,
    monetary: goldTrackerRaw.monetary,
    cost_floor: goldTrackerRaw.cost_floor,
    premium: goldTrackerRaw.premium,
    signal: goldTrackerRaw.signal,
  } : null;
  if (goldTracker) {
    console.log(`   ✅ Gold: $${goldTracker.price?.xau_usd} | M2 $${goldTracker.monetary?.m2_trillion}T | ${goldTracker.signal?.status}`);
  } else {
    console.log("   ⚠️  No gold tracker data — gold section will be empty");
  }

  // Read gold timeseries
  const goldTimeseries = await readJson(GOLD_TIMESERIES_PATH);
  if (goldTimeseries?.data?.length) {
    console.log(`   📈 Gold timeseries: ${goldTimeseries.data.length} days`);
  }

  // 4. Structural data is an all-or-nothing snapshot. Never turn a failed endpoint
  // into an empty array: that silently deletes rules/events from public output.
  const convexFailures = [
    ["positions", positions],

    ["rules", rules],
    ["events", events],
  ].filter(([, value]) => value === null).map(([name]) => name);
  if (convexFailures.length) {
    console.warn(
      `  ⚠️  Convex snapshot incomplete (${convexFailures.join(", ")}) — `
      + "attempting to reuse last portfolio-public.json",
    );
    try {
      const existing = JSON.parse(await fs.readFile(OUTPUT_PATH, "utf8"));
      existing.generated_at = new Date().toISOString();
      existing._warning = `Rebuilt with incomplete Convex snapshot (${convexFailures.join(", ")}) — data may be stale`;
      await writeSanitizedOutput(existing, "stale reuse fallback");
      return;
    } catch {
      console.error("❌ No existing portfolio-public.json to fall back to");
      process.exit(1);
    }
  }

  // 5. Transform + merge
  const regime = buildRegime(thermometerHistory, overrides.macro_signals_fallback);
  // Load quant ratings for portfolio health score
  let quantRatings = null;
  try {
    const qrPath = path.join(MARKET_DATA_DIR, "quant-ratings.json");
    quantRatings = JSON.parse(await fs.readFile(qrPath, "utf-8"));
  } catch { /* quant ratings not yet generated */ }
  // Filter events to future only (consistent with buildPositions)
  const today = new Date().toISOString().slice(0, 10);
  const futureEvents = (events || []).filter((e) => (e.eventDate || "") >= today);

  const activePositions = (positions || []).filter((p) => p.status === "active");
  const publicPositions = buildPositions(activePositions, rules, events, overrides);

  // BTC/SNEK live in crypto.positions — remove duplicates from tradfi positions
  // 空壳卡片（无板块标签、无一句逻辑）不对外展示：Rex 2026-12-04「有些是空的不要显示了」
  const droppedEmpty = [];
  const filteredPublicPositions = publicPositions
    .filter((p) => !["BTC", "SNEK"].includes(p.symbol))
    .filter((p) => {
      const hasTags = (p.sector_tags_en?.length || 0) > 0 || (p.sector_tags_zh?.length || 0) > 0;
      const hasThesis = Boolean((p.thesis_en || "").trim() || (p.thesis_zh || "").trim());
      if (!hasTags && !hasThesis) {
        droppedEmpty.push(p.symbol);
        return false;
      }
      return true;
    });
  if (droppedEmpty.length) {
    console.log(`🧹 Hidden empty position cards: ${droppedEmpty.join(", ")}`);
  }

  // 5b. Merge news digest into positions
  const newsDigest = await readJson(NEWS_DIGEST_PATH);
  if (newsDigest?.positions) {
    for (const pos of filteredPublicPositions) {
      const news = newsDigest.positions[pos.symbol];
      if (news) {
        pos.news = {
          summary: news.summary,
          sentiment: news.sentiment, // "positive" | "neutral" | "negative"
          items: (news.items || []).slice(0, 2).map((n) => ({
            title: n.title,
            snippet: n.snippet,
          })),
        };
      }
    }
    const withNews = filteredPublicPositions.filter((p) => p.news).length;
    console.log(`📰 News digest: ${withNews}/${filteredPublicPositions.length} positions`);
  } else {
    console.log("📰 No news digest found — skipping");
  }

  // Merge news into crypto positions from news digest
  if (crypto?.positions && newsDigest?.positions) {
    for (const cp of crypto.positions) {
      const news = newsDigest.positions[cp.symbol];
      if (news) {
        cp.news = {
          summary: news.summary,
          sentiment: news.sentiment,
          items: (news.items || []).slice(0, 2).map((n) => ({ title: n.title, snippet: n.snippet })),
        };
      }
    }
  }

  // 5c. Merge daily snapshot price + daily change into positions
  try {
    const snapshotFiles = (await fs.readdir(DAILY_SNAPSHOT_DIR))
      .filter((f) => f.endsWith(".json"))
      .sort()
      .reverse();
    if (snapshotFiles.length >= 1) {
      const todaySnap = await readJson(path.join(DAILY_SNAPSHOT_DIR, snapshotFiles[0]));
      const yestSnap = snapshotFiles.length >= 2
        ? await readJson(path.join(DAILY_SNAPSHOT_DIR, snapshotFiles[1]))
        : null;
      // Build price maps: symbol → price
      const priceMap = {};
      const yestPriceMap = {};
      for (const snap of [todaySnap].filter(Boolean)) {
        for (const acc of snap.accounts || []) {
          for (const p of acc.positions || []) {
            priceMap[p.symbol] = p.price;
          }
        }
      }
      for (const snap of [yestSnap].filter(Boolean)) {
        for (const acc of snap.accounts || []) {
          for (const p of acc.positions || []) {
            yestPriceMap[p.symbol] = p.price;
          }
        }
      }
      for (const pos of filteredPublicPositions) {
        const price = priceMap[pos.symbol];
        const yestPrice = yestPriceMap[pos.symbol];
        if (price != null) {
          pos.price = price;
          if (yestPrice != null && yestPrice > 0) {
            pos.daily_change_pct = +((price - yestPrice) / yestPrice * 100).toFixed(2);
          }
        }
      }
      const withPrice = filteredPublicPositions.filter((p) => p.price != null).length;
      const snapshotDate = snapshotFiles[0].replace(".json", "");
      console.log(`📊 Snapshot: ${withPrice}/${filteredPublicPositions.length} positions (date: ${snapshotDate})`);
    } else {
      console.log("📊 No daily snapshots found — skipping price merge");
    }
  } catch (err) {
    console.warn(`  ⚠️  Snapshot merge failed: ${err.message}`);
  }

  const roundtables = overrides.roundtables || [];
  const capitalMobilityRisk = await readJson(CAPITAL_MOBILITY_RISK_PATH, null);
  if (capitalMobilityRisk) {
    console.log(`🧭 Capital mobility risk: ${capitalMobilityRisk.score}/${capitalMobilityRisk.max_score} ${capitalMobilityRisk.status_en}`);
  }

  const stats = {
    active_positions: filteredPublicPositions.length,
    markets: new Set(filteredPublicPositions.map((p) => p.market)).size + (crypto?.positions?.length > 0 ? 1 : 0),
    tracked_rules: (rules || []).filter((r) => r.active !== false).length,
    upcoming_events: futureEvents.length,
    weekly_scan_hits: computeWeeklyScanHits(),

  };

  // Compute real allocation current_pct from privatePortfolio data
  const computedAllocation = JSON.parse(JSON.stringify(allocationConfig));
  if (privatePortfolio && privatePortfolio.assets) {
    const totalAssets = privatePortfolio.totalAssets || 1;
    // Sum up actual values per bucket using same BUCKET_AGG mapping
    // (import the mapping logic used in buildAllocationHistory)
    const bucketKeys = {
      stablecoin: ["stablecoin"],
      funds: ["liquid", "yanerhigh", "wulongzhi", "house", "education", "receivable"],
      stocks: ["future"],
      crypto: ["crypto", "crypto_ivy"],
    };
    const assetMap = {};
    for (const a of privatePortfolio.assets) assetMap[a.id] = a.amount || 0;

    const actualPcts = {};
    for (const [bucket, keys] of Object.entries(bucketKeys)) {
      actualPcts[bucket] = keys.reduce((s, k) => s + (assetMap[k] || 0), 0);
    }
    const splitPenetrated = (assetObj, fallbackTotal) => {
      const total = Number(fallbackTotal) || 0;
      if (total <= 0) return { stocks: 0, funds: 0, gold: 0 };
      const pen = assetObj?.penetration;
      const src = pen?.bucketAmounts || pen?.buckets;
      if (src) {
        const s = Math.max(0, Number(src.stocks) || 0);
        const f = Math.max(0, Number(src.funds) || 0);
        const g = Math.max(0, Number(src.gold) || 0);
        const denom = s + f + g;
        if (denom > 0) {
          return { stocks: total * (s / denom), funds: total * (f / denom), gold: total * (g / denom) };
        }
      }
      return { stocks: total, funds: 0, gold: 0 };
    };

    const qiemanAsset = privatePortfolio.assets.find(a => a.id === "qieman");
    const rexStockAsset = privatePortfolio.assets.find(a => a.id === "rex_stock");
    const usStockAsset = privatePortfolio.assets.find(a => a.id === "us_stock");
    const qSplit = splitPenetrated(qiemanAsset, assetMap.qieman || 0);
    const rSplit = splitPenetrated(rexStockAsset, assetMap.rex_stock || 0);
    const uSplit = splitPenetrated(usStockAsset, assetMap.us_stock || 0);
    const qiemanStocksAmt = qSplit.stocks;
    const rexStocksAmt = rSplit.stocks;
    const usStocksAmt = uSplit.stocks;

    actualPcts.stocks += qSplit.stocks + rSplit.stocks + uSplit.stocks;
    actualPcts.funds += qSplit.funds + rSplit.funds + uSplit.funds;

    // Gold: extract from future.breakdown (+ penetrated gold in qieman / rex_stock / us_stock)
    const futureAsset = privatePortfolio.assets.find(a => a.id === "future");
    const goldAmount = futureAsset?.breakdown?.["国泰黄金ETF_A"]?.amount || 0;
    actualPcts.gold = goldAmount + qSplit.gold + rSplit.gold + uSplit.gold;
    // Subtract future's gold from stocks (future includes gold)
    actualPcts.stocks -= goldAmount;

    for (const cat of computedAllocation.categories) {
      // Prefer private portfolio.json amounts for Current (authoritative family snapshot).
      // Model currents can lag when monthly 有知有行 traditional categories are older.
      if (actualPcts[cat.id] !== undefined) {
        const pct = Math.round((actualPcts[cat.id] / totalAssets) * 1000) / 10; // 1 decimal
        cat.current_pct = pct;
        cat.drift_pp = Math.round((pct - cat.target_pct) * 10) / 10;
        // Gap: how much ¥ to add/reduce to reach target
        const targetAmount = totalAssets * (cat.target_pct / 100);
        cat.gap_amount = Math.round(targetAmount - actualPcts[cat.id]);
        // Keep model_* fields for transparency / debugging
      } else if (cat.model_current_pct !== undefined && cat.model_current_pct !== null) {
        cat.current_pct = cat.model_current_pct;
        cat.drift_pp = cat.model_drift_pp ?? Math.round((cat.current_pct - cat.target_pct) * 10) / 10;
        const targetAmount = totalAssets * (cat.target_pct / 100);
        const currentAmount = totalAssets * (cat.current_pct / 100);
        cat.gap_amount = Math.round(targetAmount - currentAmount);
      }

      // Dynamic sub-generation for stocks: compute A-share / HK / US split
      // from actual asset amounts instead of hardcoded values.
      if (cat.id === "stocks") {
        const STOCK_MARKET_MAP = {
          rex_stock: "mixed", // 国泰海通 — penetrate QDII US ETFs vs A-share via penetration metadata
          us_stock: "us",     // US individual stocks
          qieman: "mixed",    // 且慢 — penetrate equity region split when MCP data is present
          future: "mixed",    // QDII / mixed — needs sub-breakdown
        };
        const MARKET_LABELS = {
          cn: { label_en: "A-share", label_zh: "A 股" },
          hk: { label_en: "Hong Kong", label_zh: "港股" },
          us: { label_en: "US", label_zh: "美股" },
          mixed: { label_en: "Global Funds", label_zh: "全球基金" },
        };

        // future breakdown → market mapping (excluding gold which is already subtracted)
        const FUTURE_MARKET_MAP = {
          "天弘信息技术ETF": "cn",
          "华宝外科科技": "cn",
          "华夏有色金属ETF": "cn",
          "华夏有色金属ETF_A": "cn",
          "天弘越南市场": "mixed",
          "天弘越南市场_A": "mixed",
          "天弘中证美互联": "us",
          "天弘中证美互联_A": "us",
          "天弘恒生科技_A": "hk",
          "创金合信全球互联": "us",
          "摩根纳斯达克100": "us",
          "摩根纳斯达克100_A": "us",
          "摩根纳斯达克100_2": "us",
          "摩根标普500": "us",
          "摩根标普500_A": "us",
          "大成纳斯达克100ETF": "us",
          "大成中证红利_A": "cn",
          "天弘标普500": "us",
          "嘉实全球产业升级": "mixed",
          "嘉实全球产业升级_A": "mixed",
          "易方达全球精选": "mixed",
          "易方达全球精选_A": "mixed",
          "华宝海外科技_A": "us",
          "易方达纳斯达克100_A": "us",
          "易方达标普500_A": "us",
          "交银环球精选_A": "mixed",
          "国泰纳斯达克100": "us",
          "其他小仓位": "mixed",
        };

        const marketAmounts = { cn: 0, hk: 0, us: 0, mixed: 0 };
        const addPenetratedRegions = (assetObj, stocksAmt) => {
          if (stocksAmt <= 0) return;
          const regions = assetObj?.penetration?.equityRegionAmounts || assetObj?.penetration?.equityRegions;
          if (regions) {
            const rawSum = Object.values(regions).reduce((s, v) => s + (Number(v) || 0), 0);
            if (rawSum > 0) {
              for (const [rmkt, val] of Object.entries(regions)) {
                const dest = rmkt in marketAmounts ? rmkt : "mixed";
                marketAmounts[dest] += stocksAmt * ((Number(val) || 0) / rawSum);
              }
              return;
            }
          }
          marketAmounts.cn += stocksAmt;
        };
        for (const [assetId, mkt] of Object.entries(STOCK_MARKET_MAP)) {
          const amt = assetMap[assetId] || 0;
          if (mkt === "mixed" && assetId === "qieman") {
            addPenetratedRegions(qiemanAsset, qiemanStocksAmt);
          } else if (mkt === "mixed" && assetId === "rex_stock") {
            addPenetratedRegions(rexStockAsset, rexStocksAmt);
          } else if (assetId === "us_stock") {
            marketAmounts.us += usStocksAmt;
          } else if (mkt === "mixed" && assetId === "future") {
            // Break down future by individual fund.
            // CRITICAL: breakdown line items can sum > future.amount (stale OCR lines).
            // Scale non-gold breakdown so sub-tags sum to (future.amount - gold).
            const futureAsset = privatePortfolio.assets.find(a => a.id === "future");
            const bd = futureAsset?.breakdown || {};
            const goldHere = bd["国泰黄金ETF_A"]?.amount || 0;
            const futureAmt = futureAsset?.amount || 0;
            const targetNonGold = Math.max(0, futureAmt - goldHere);
            let rawNonGold = 0;
            for (const [fundName, fundData] of Object.entries(bd)) {
              if (fundName === "国泰黄金ETF_A") continue;
              rawNonGold += fundData?.amount || 0;
            }
            const scale = rawNonGold > 0 ? targetNonGold / rawNonGold : 0;
            for (const [fundName, fundData] of Object.entries(bd)) {
              if (fundName === "国泰黄金ETF_A") continue; // gold already subtracted from stocks
              const fundAmt = (fundData?.amount || 0) * scale;
              const fundMkt = FUTURE_MARKET_MAP[fundName] || "mixed";
              marketAmounts[fundMkt] += fundAmt;
            }
          } else if (mkt) {
            marketAmounts[mkt] += amt;
          }
        }

        // Only show markets with actual positions, sorted by amount descending
        const stocksTotal = Object.values(marketAmounts).reduce((s, v) => s + v, 0);
        const sub = Object.entries(marketAmounts)
          .filter(([, amt]) => amt > 0)
          .sort(([, a], [, b]) => b - a)
          .map(([mkt, amt]) => ({
            id: mkt,
            ...MARKET_LABELS[mkt],
            pct: stocksTotal > 0 ? Math.round((amt / totalAssets) * 1000) / 10 : 0,
          }));
        cat.sub = sub;
      }
    }
    // Weighted expected returns
    const targetReturn = computedAllocation.categories.reduce((s, c) => s + (c.target_pct / 100) * (c.expected_return_pct || 0), 0);
    const currentReturn = computedAllocation.categories.reduce((s, c) => s + ((c.current_pct || 0) / 100) * (c.expected_return_pct || 0), 0);
    computedAllocation.weighted_return = {
      target: Math.round(targetReturn * 10) / 10,
      current: Math.round(currentReturn * 10) / 10,
    };
    computedAllocation.projected_annual_yield = Math.round(totalAssets * currentReturn / 100);
    // Portfolio risk (weighted volatility)
    const targetVol = computedAllocation.categories.reduce((s, c) => s + (c.target_pct / 100) * (c.annual_volatility_pct || 0), 0);
    const currentVol = computedAllocation.categories.reduce((s, c) => s + ((c.current_pct || 0) / 100) * (c.annual_volatility_pct || 0), 0);
    // Risk-adjusted return (Sharpe-like)
    const riskFree = computedAllocation.risk_free_rate ?? 3;
    computedAllocation.risk = {
      target_vol: Math.round(targetVol * 10) / 10,
      current_vol: Math.round(currentVol * 10) / 10,
      sharpe_target: targetVol > 0 ? Math.round((targetReturn - riskFree) / targetVol * 100) / 100 : 0,
      sharpe_current: currentVol > 0 ? Math.round((currentReturn - riskFree) / currentVol * 100) / 100 : 0,
      risk_free_rate: riskFree,
    };
    // Temperature: 0-100 scale based on current volatility
    // 0% vol = 0, 30% vol = 50, 60%+ vol = 100
    const tempScore = Math.min(100, Math.round((currentVol / 30) * 50));
    computedAllocation.risk.temperature = tempScore;
    computedAllocation.risk.temperature_label_en = tempScore < 25 ? "Defensive" : tempScore < 50 ? "Conservative" : tempScore < 75 ? "Balanced" : "Aggressive";
    computedAllocation.risk.temperature_label_zh = tempScore < 25 ? "防御型" : tempScore < 50 ? "保守型" : tempScore < 75 ? "均衡型" : "进取型";
    console.log(`   ✅ Risk profile: vol ${currentVol.toFixed(1)}%, temp ${tempScore}, sharpe ${computedAllocation.risk.sharpe_current}`);
  }

  // ── Portfolio Analytics: Health + Beta ──
  let analyticsHistory = [];
  const ANALYTICS_HISTORY_PATH = path.join(MARKET_DATA_DIR, "portfolio-analytics-history.json");
  try {
    analyticsHistory = await readJson(ANALYTICS_HISTORY_PATH, []);
  } catch { /* first run */ }

  let healthScore = quantRatings?.portfolioHealth ?? null;
  let portfolioBeta = null;
  let equityBeta = null;
  try {
    const betaData = await readJson(path.join(MARKET_DATA_DIR, "portfolio-beta.json"), null);
    portfolioBeta = betaData?.portfolio_beta ?? null;
    equityBeta = betaData?.equity_beta ?? null;
  } catch { /* no beta data yet */ }

  // Inject into allocation.current
  computedAllocation.health = healthScore;
  computedAllocation.portfolio_beta = portfolioBeta;
  computedAllocation.equity_beta = equityBeta;

  // Append to history (keep last 90 days)
  const todayStr = new Date().toISOString().slice(0, 10);
  if (healthScore != null || portfolioBeta != null) {
    const lastEntry = analyticsHistory[analyticsHistory.length - 1];
    if (!lastEntry || lastEntry.date !== todayStr) {
      analyticsHistory.push({ date: todayStr, health: healthScore, portfolio_beta: portfolioBeta, equity_beta: equityBeta });
    } else {
      lastEntry.health = healthScore ?? lastEntry.health;
      lastEntry.portfolio_beta = portfolioBeta ?? lastEntry.portfolio_beta;
      lastEntry.equity_beta = equityBeta ?? lastEntry.equity_beta;
    }
    analyticsHistory = analyticsHistory.slice(-90);
    try { await fs.writeFile(ANALYTICS_HISTORY_PATH, JSON.stringify(analyticsHistory, null, 2)); } catch {}
  }

  const output = {
    generated_at: new Date().toISOString(),
    regime,
    allocation: { current: computedAllocation },
    sector_research: overrides.sector_research || [],
    deep_research: overrides.deep_research || [],
    positions: filteredPublicPositions,
    crypto,
    crypto_monitor: cryptoMonitor,
    allocation_history: allocationHistory,

    roundtables,
    stats,
    crypto_portfolio_history: cryptoPortfolioHistory,
    crypto_timeseries: cryptoTimeseries,
    gold_tracker: goldTracker,
    gold_timeseries: goldTimeseries,
    analytics_history: analyticsHistory,
    capital_mobility_risk: capitalMobilityRisk,
  };

  await writeSanitizedOutput(output);
  console.log(
    `   ${stats.active_positions} positions, ${stats.markets} markets, ${stats.tracked_rules} rules, ${stats.upcoming_events} events, ${regime.history_60d.length}-day regime history, ${roundtables.length} roundtables, ${allocationHistory.history.length}-month allocation history, health=${healthScore ?? "n/a"}, β=${portfolioBeta ?? "n/a"}`
  );
}

main().catch((err) => {
  console.error("❌ Build failed:", err);
  process.exit(1);
});
