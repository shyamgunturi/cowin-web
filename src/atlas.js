// Pure data helpers for Dose Atlas. The dataset shape is produced by scripts/build_data.py.

export const METRICS = {
  dose1: { label: "At least one dose", unit: "% of population", short: "≥1 dose", pct: true },
  full:  { label: "Fully vaccinated (primary course)", unit: "% of population", short: "Full", pct: true },
  boost: { label: "Boosters given", unit: "per 100 people", short: "Boosters", pct: false },
  daily: { label: "Daily doses (7-day average)", unit: "per million people", short: "Daily", pct: false },
};

export const value = (data, name, metric, i) => data.locations[name]?.series[metric]?.[i] ?? null;

/** Most recent reported value on or before index i, with the index it came from (for "as of" labels). */
export function valueAsOf(data, name, metric, i) {
  const s = data.locations[name]?.series[metric];
  if (!s) return null;
  for (let k = Math.min(i, s.length - 1); k >= 0; k--) if (s[k] !== null) return { v: s[k], i: k };
  return null;
}

/** Index of the last grid date on or before an ISO date. */
export function indexOnOrBefore(dates, iso) {
  let lo = 0, hi = dates.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= iso) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

/** Ranked list of locations for a metric at a date index. */
export function ranking(data, metric, i, { kind = "country", q = "", order = "desc" } = {}) {
  const needle = q.trim().toLowerCase();
  const rows = [];
  for (const [name, loc] of Object.entries(data.locations)) {
    if (kind !== "all" && loc.kind !== kind) continue;
    if (needle && !name.toLowerCase().includes(needle)) continue;
    const hit = valueAsOf(data, name, metric, i);
    if (hit) rows.push({ name, v: hit.v, from: hit.i });
  }
  rows.sort((a, b) => (order === "desc" ? b.v - a.v : a.v - b.v) || a.name.localeCompare(b.name));
  return rows.map((r, k) => ({ ...r, rank: k + 1 }));
}

/** Gap between two locations (a − b) and the ratio a/b. */
export function gap(data, metric, i, a, b) {
  const A = valueAsOf(data, a, metric, i), B = valueAsOf(data, b, metric, i);
  if (!A || !B) return null;
  return { a: A.v, b: B.v, aFrom: A.i, bFrom: B.i, diff: A.v - B.v, ratio: B.v > 0 ? A.v / B.v : null };
}

/** First date a location reached a threshold for a metric, or null. */
export function firstReached(data, name, metric, threshold) {
  const s = data.locations[name]?.series[metric];
  if (!s) return null;
  const i = s.findIndex((v) => v !== null && v >= threshold);
  return i < 0 ? null : data.meta.dates[i];
}

/** Rounded axis ticks covering [0, max]. */
export function niceTicks(max, count = 5) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const ticks = [];
  for (let t = 0; t <= max + step * 1e-9; t += step) ticks.push(+t.toFixed(10));
  if (ticks[ticks.length - 1] < max) ticks.push(+(ticks[ticks.length - 1] + step).toFixed(10));
  return ticks;
}

export function fmt(v, metric) {
  if (v === null || v === undefined) return "—";
  if (metric === "daily") return Math.round(v).toLocaleString("en-GB");
  return metric && METRICS[metric]?.pct ? `${v.toFixed(1)}%` : v.toFixed(1);
}

export const fmtDate = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function compact(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + " bn";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + " m";
  return n.toLocaleString("en-GB");
}
