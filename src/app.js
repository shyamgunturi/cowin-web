import { METRICS, compact, firstReached, fmt, fmtDate, gap, niceTicks, ranking, value, valueAsOf } from "./atlas.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const COLORS = ["#4cc9f0", "#f72585", "#ffd166", "#a7f432", "#9d7bff", "#ff8c42"];
const INCOME = ["High income", "Upper middle income", "Lower middle income", "Low income"];
const INCOME_C = ["#4cc9f0", "#9d7bff", "#ffd166", "#f72585"];

const data = await (await fetch("data/vaccinations.json")).json();
const D = data.meta.dates;
const state = { metric: "dose1", sel: ["World", "United Kingdom", "India", "High income", "Low income"], i: D.length - 1, kind: "country", order: "desc", q: "", showAll: false };

/* ---------- static bits ---------- */
$("src-link").href = data.meta.url;
$("range").textContent = `${fmtDate(data.meta.start)} – ${fmtDate(data.meta.end)} (final release)`;
$("n-countries").textContent = Object.values(data.locations).filter((l) => l.kind === "country").length;
$("metric").innerHTML = Object.entries(METRICS).map(([k, m]) => `<option value="${k}">${m.label}</option>`).join("");
$("loc-list").innerHTML = Object.keys(data.locations).sort().map((n) => `<option value="${esc(n)}">`).join("");
$("time").max = D.length - 1;
$("time").value = state.i;

function renderKPIs() {
  const w = data.locations.World.latest;
  const first50 = firstReached(data, "World", "dose1", 50);
  $("kpis").innerHTML = `
    <div class="kpi" style="--c:#4cc9f0"><small>World · at least one dose</small><b>${w.dose1[0].toFixed(1)}%</b><span>as of ${fmtDate(w.dose1[1])}</span><div class="meter"><i style="width:${w.dose1[0]}%"></i></div></div>
    <div class="kpi" style="--c:#9d7bff"><small>World · fully vaccinated</small><b>${w.full[0].toFixed(1)}%</b><span>primary course completed</span><div class="meter"><i style="width:${w.full[0]}%"></i></div></div>
    <div class="kpi" style="--c:#ffd166"><small>Doses given worldwide</small><b>${compact(w.total[0])}</b><span>including ${w.boost[0].toFixed(1)} boosters per 100 people</span></div>
    <div class="kpi" style="--c:#f72585"><small>Half the world reached</small><b>${first50 ? fmtDate(first50).replace(/^\d+ /, "") : "—"}</b><span>first week with ≥50% at least one dose</span></div>`;
}

/* ---------- chart ---------- */
const W = 760, H = 380, P = { l: 48, r: 16, t: 14, b: 30 };
let xs = null;
function renderChart() {
  const m = state.metric;
  const sel = state.sel.filter((n) => data.locations[n]?.series[m]);
  const max = Math.max(1, ...sel.flatMap((n) => data.locations[n].series[m].filter((v) => v !== null)));
  const ticks = niceTicks(m === "daily" ? max : Math.max(max, METRICS[m].pct ? 100 : max));
  const top = ticks[ticks.length - 1];
  const x = (i) => P.l + (i / (D.length - 1)) * (W - P.l - P.r);
  const y = (v) => H - P.b - (v / top) * (H - P.t - P.b);
  xs = x;
  const years = D.map((d, i) => [d, i]).filter(([d], i, arr) => i === 0 || d.slice(0, 4) !== arr[i - 1][0].slice(0, 4));
  const paths = sel.map((n) => {
    const s = data.locations[n].series[m];
    let d = "", pen = false;
    s.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
    return `<path class="series" d="${d}" stroke="${COLORS[state.sel.indexOf(n) % COLORS.length]}"/>`;
  }).join("");
  $("chart").setAttribute("viewBox", `0 0 ${W} ${H}`);
  $("chart").innerHTML = `
    ${ticks.map((t) => `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${P.l - 8}" y="${y(t) + 4}" text-anchor="end">${m === "daily" ? (t >= 1000 ? t / 1000 + "k" : t) : t}${METRICS[m].pct ? "%" : ""}</text>`).join("")}
    ${years.filter(([, i]) => i > 0).map(([d, i]) => `<line class="grid" x1="${x(i)}" x2="${x(i)}" y1="${H - P.b}" y2="${H - P.b + 5}"/><text x="${x(i)}" y="${H - 8}" text-anchor="middle">${d.slice(0, 4)}</text>`).join("")}
    ${paths}
    <line class="marker" x1="${x(state.i)}" x2="${x(state.i)}" y1="${P.t}" y2="${H - P.b}"/>
    ${sel.map((n) => { const v = value(data, n, m, state.i); return v === null ? "" : `<circle cx="${x(state.i)}" cy="${y(v)}" r="4.5" fill="${COLORS[state.sel.indexOf(n) % COLORS.length]}" stroke="#070b18" stroke-width="2"/>`; }).join("")}
    <rect id="hit" x="${P.l}" y="${P.t}" width="${W - P.l - P.r}" height="${H - P.t - P.b}" fill="transparent"/>`;
  const missing = state.sel.filter((n) => !data.locations[n]?.series[m]);
  $("chart-note").textContent = `${METRICS[m].label}, ${METRICS[m].unit}. Lines stop when a location stopped reporting.${missing.length ? ` No data for ${missing.join(", ")} on this measure.` : ""}`;
  $("chips").innerHTML = state.sel.map((n, k) => `<span class="chip"><i style="background:${COLORS[k % COLORS.length]}"></i>${esc(n)}<button data-rm="${esc(n)}" aria-label="Remove ${esc(n)}">✕</button></span>`).join("");
}

function showTip(evt) {
  const svg = $("chart"), r = svg.getBoundingClientRect();
  const px = ((evt.clientX - r.left) / r.width) * W;
  const i = Math.max(0, Math.min(D.length - 1, Math.round(((px - P.l) / (W - P.l - P.r)) * (D.length - 1))));
  const m = state.metric;
  const rows = state.sel.map((n, k) => [n, value(data, n, m, i), COLORS[k % COLORS.length]]).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
  const tip = $("tip");
  tip.innerHTML = `<b>${fmtDate(D[i])}</b>${rows.map(([n, v, c]) => `<div><span><i style="background:${c}"></i>${esc(n)}</span><span>${fmt(v, m)}</span></div>`).join("")}`;
  tip.hidden = false;
  const left = ((xs(i) / W) * r.width);
  tip.style.left = `${Math.min(left + 14, r.width - tip.offsetWidth - 4)}px`;
  tip.style.top = `10px`;
}
$("chart").addEventListener("mousemove", showTip);
$("chart").addEventListener("mouseleave", () => ($("tip").hidden = true));
$("chart").addEventListener("click", (e) => { const r = $("chart").getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; setTime(Math.round(((px - P.l) / (W - P.l - P.r)) * (D.length - 1))); });

/* ---------- gap ---------- */
function renderGap() {
  const m = state.metric === "daily" ? "dose1" : state.metric;
  // Compare both groups on the same date: the latest date on or before the selection where both reported.
  let g = gap(data, m, state.i, "High income", "Low income");
  if (g && g.aFrom !== g.bFrom) g = gap(data, m, Math.min(g.aFrom, g.bFrom), "High income", "Low income");
  const label = METRICS[m].short;
  $("gap").innerHTML = g ? `
    <div class="gap-big">
      <div><small>High-income countries · ${label}</small><b style="color:#4cc9f0">${fmt(g.a, m)}</b></div>
      <div><small>Low-income countries · ${label}</small><b style="color:#f72585">${fmt(g.b, m)}</b></div>
    </div>
    ${g.aFrom < state.i ? `<p class="note">Shown for ${fmtDate(D[g.aFrom])}, the latest date both groups reported.</p>` : ""}
    <p class="gap-line">On ${fmtDate(D[g.aFrom])}, people in high-income countries were <strong>${g.ratio ? g.ratio.toFixed(1) + "×" : "far"}</strong> as likely to have had this as people in low-income countries, a gap of <strong>${g.diff.toFixed(1)}${METRICS[m].pct ? " points" : " per 100"}</strong>.</p>`
    : `<p class="empty">No comparison available for ${fmtDate(D[state.i])}. Low-income countries had not started reporting yet, or had stopped.</p>`;
  const vals = INCOME.map((n) => valueAsOf(data, n, m, state.i)?.v ?? null);
  const top = METRICS[m].pct ? 100 : Math.max(1, ...vals.filter((v) => v !== null));
  $("income-bars").innerHTML = `<p class="note" style="margin:0 0 4px">World Bank income groups. Upper-middle income includes China, where coverage passed 90%, which is why it can top high income.</p>` + INCOME.map((n, k) => `<div class="bar"><span>${n}</span><span class="track"><i style="width:${((vals[k] ?? 0) / top) * 100}%;background:${INCOME_C[k]}"></i></span><span>${fmt(vals[k], m)}</span></div>`).join("");
}

/* ---------- ranking ---------- */
function renderRanking() {
  const m = state.metric;
  const rows = ranking(data, m, state.i, state);
  const shown = state.showAll ? rows : rows.slice(0, 15);
  const top = Math.max(1, ...rows.map((r) => r.v));
  $("rank-date").textContent = `${METRICS[m].short} · latest reported by ${fmtDate(D[state.i])} · ${rows.length} locations`;
  $("ranking").innerHTML = shown.length ? shown.map((r) => {
    return `<li data-loc="${esc(r.name)}" title="Add ${esc(r.name)} to the chart"><span class="rk">${r.rank}</span><span class="nm">${esc(r.name)}</span><span class="track"><i style="width:${(r.v / top) * 100}%"></i></span><span class="val">${fmt(r.v, m)}</span><span class="asof">${r.from < state.i ? "reported " + fmtDate(D[r.from]) : ""}</span></li>`;
  }).join("") : `<li class="empty">No locations match.</li>`;
  $("more").hidden = rows.length <= 15;
  $("more").textContent = state.showAll ? "Show top 15" : `Show all ${rows.length}`;
}

/* ---------- time ---------- */
function setTime(i) {
  state.i = Math.max(0, Math.min(D.length - 1, i));
  $("time").value = state.i;
  $("time-label").textContent = fmtDate(D[state.i]);
  renderChart(); renderGap(); renderRanking();
}
let timer = null;
$("play").addEventListener("click", () => {
  if (timer) { clearInterval(timer); timer = null; $("play").classList.remove("on"); $("play").textContent = "▶"; return; }
  if (state.i >= D.length - 1) setTime(0);
  $("play").classList.add("on"); $("play").textContent = "❚❚";
  timer = setInterval(() => { if (state.i >= D.length - 1) { $("play").click(); return; } setTime(state.i + 1); }, 90);
});
$("time").addEventListener("input", (e) => setTime(+e.target.value));

/* ---------- events ---------- */
$("metric").addEventListener("change", (e) => { state.metric = e.target.value; renderChart(); renderGap(); renderRanking(); });
$("kind").addEventListener("change", (e) => { state.kind = e.target.value; renderRanking(); });
$("order").addEventListener("change", (e) => { state.order = e.target.value; renderRanking(); });
$("q").addEventListener("input", (e) => { state.q = e.target.value; renderRanking(); });
$("more").addEventListener("click", () => { state.showAll = !state.showAll; renderRanking(); });
function addLoc(n) {
  if (!data.locations[n] || state.sel.includes(n)) return;
  state.sel = [...state.sel, n].slice(-6);
  renderChart();
}
$("add").addEventListener("change", (e) => { addLoc(e.target.value); e.target.value = ""; });
$("chips").addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (b) { state.sel = state.sel.filter((n) => n !== b.dataset.rm); renderChart(); } });
$("ranking").addEventListener("click", (e) => { const li = e.target.closest("[data-loc]"); if (li) addLoc(li.dataset.loc); });

renderKPIs();
setTime(state.i);
