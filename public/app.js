const $ = (id) => document.getElementById(id);
const fmt = (n) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
const pct = (n) => (n == null ? "—" : n.toFixed(2) + "%");
const usd = (n) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(n);
const esc = (v) =>
  String(v ?? "—").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let bounds,
  seq = 0;
function rate(rows) {
  const valid = rows.filter((r) => r.requests != null && r.errors != null);
  const n = valid.reduce((s, r) => s + r.requests, 0);
  return n ? (100 * valid.reduce((s, r) => s + r.errors, 0)) / n : null;
}
function chart(rows, from, to) {
  const days = [];
  for (
    let t = Date.parse(from);
    t <= Date.parse(to) && days.length < 370;
    t += 86400000
  ) {
    const d = new Date(t).toISOString().slice(0, 10);
    days.push({ d, v: rate(rows.filter((r) => r.date === d)) });
  }
  if (!days.some((d) => d.v !== null))
    return "<p>No error-rate data in this range.</p>";
  const max = Math.max(0.1, ...days.map((d) => d.v ?? 0));
  const x = (i) => 65 + (i * 850) / Math.max(1, days.length - 1),
    y = (v) => 175 - (v / max) * 145;
  let path = "",
    open = false;
  days.forEach((d, i) => {
    if (d.v === null) {
      open = false;
      return;
    }
    path += `${open ? "L" : "M"}${x(i)} ${y(d.v)} `;
    open = true;
  });
  return `<svg viewBox="0 0 950 215" role="img" aria-label="Daily error rate trend">${[0, 0.5, 1].map((f) => `<line x1="65" x2="915" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#dce4ed"/><text x="5" y="${y(max * f) + 4}" font-size="12" fill="#52647a">${pct(max * f)}</text>`).join("")}<path d="${path}" fill="none" stroke="#2458bf" stroke-width="3"/>${days.map((d, i) => (d.v === null ? "" : `<circle cx="${x(i)}" cy="${y(d.v)}" r="3" fill="#2458bf"><title>${d.d}: ${pct(d.v)}</title></circle>`)).join("")}<text x="65" y="205" font-size="12" fill="#52647a">${days[0].d}</text><text x="915" y="205" text-anchor="end" font-size="12" fill="#52647a">${days.at(-1).d}</text></svg>`;
}
async function load() {
  const ticket = ++seq;
  $("status").textContent = "Loading…";
  try {
    const p = new URLSearchParams();
    for (const k of ["service", "from", "to", "q"])
      if ($(k).value) p.set(k, $(k).value);
    const response = await fetch("/api/usage?" + p);
    const d = await response.json();
    if (ticket !== seq) return;
    if (!response.ok) throw Error(d.error);
    if (!bounds) {
      bounds = d;
      for (const s of d.services) {
        const o = document.createElement("option");
        o.value = s;
        o.textContent = s;
        $("service").append(o);
      }
      for (const k of ["from", "to"]) {
        $(k).min = d.min;
        $(k).max = d.max;
      }
      $("from").value = d.min;
      $("to").value = d.max;
    }
    const m = d.summary;
    $("status").textContent =
      `${d.rows.length} records · ${$("from").value} to ${$("to").value}`;
    $("metrics").innerHTML = [
      ["Total requests", fmt(m.requests), "Known request volume"],
      ["Error rate", pct(m.rate), fmt(m.errors) + " known errors"],
      ["Known cost", usd(m.cost), "Invalid costs excluded"],
    ]
      .map(
        ([a, b, c]) =>
          `<div class="metric"><small>${a}</small><strong>${b}</strong><p>${c}</p></div>`,
      )
      .join("");
    $("alerts").innerHTML = d.alerts.length
      ? d.alerts
          .map(
            (a) =>
              `<div class="alert"><strong>${esc(a.service)} · Investigate degradation</strong><p>Error rate ${pct(a.prior.rate)} → ${pct(a.recent.rate)} (${a.delta.toFixed(2)} percentage points); mean daily p95 change ${pct(a.latencyChange)}.</p>Review recent deployments, error logs and upstream dependencies.</div>`,
          )
          .join("")
      : "<p>No threshold breaches detected, or insufficient comparison data. This does not establish healthy service status.</p>";
    $("chart").innerHTML = chart(d.rows, $("from").value, $("to").value);
    const groups = Object.groupBy
      ? Object.groupBy(d.rows, (r) => r.service)
      : d.rows.reduce(
          (a, r) => ((a[r.service] ??= []).push(r), a),
          Object.create(null),
        );
    $("services").innerHTML = Object.entries(groups)
      .sort((a, b) => (rate(b[1]) ?? -1) - (rate(a[1]) ?? -1))
      .map(([s, rs]) => {
        const lat = rs.filter((r) => r.p95_ms != null),
          cost = rs.filter((r) => r.cost_usd != null);
        return `<tr><td>${esc(s)}</td><td>${fmt(rs.reduce((a, r) => a + (r.requests ?? 0), 0))}</td><td>${pct(rate(rs))}</td><td>${fmt(lat.length ? lat.reduce((a, r) => a + r.p95_ms, 0) / lat.length : null)}</td><td>${usd(cost.length ? cost.reduce((a, r) => a + r.cost_usd, 0) : null)}</td></tr>`;
      })
      .join("");
    $("quality").innerHTML =
      `<p>${d.rawCount} input rows · ${d.cleanCount} retained rows</p>` +
      d.issues.map((i) => `<p>${esc(i.type)} — ${esc(i.detail)}</p>`).join("");
    $("records").innerHTML = d.rows
      .map(
        (r) =>
          `<tr>${[r.date, r.service, r.region, fmt(r.requests), fmt(r.errors), fmt(r.p95_ms), usd(r.cost_usd)].map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`,
      )
      .join("");
  } catch (e) {
    if (ticket === seq) {
      $("status").textContent = e.message;
      for (const k of [
        "metrics",
        "alerts",
        "chart",
        "services",
        "records",
        "quality",
      ])
        $(k).replaceChildren();
    }
  }
}
$("filters").addEventListener("submit", (e) => {
  e.preventDefault();
  load();
});
$("reset").addEventListener("click", () => {
  if (!bounds) return;
  $("from").value = bounds.min;
  $("to").value = bounds.max;
  $("service").value = "";
  $("q").value = "";
  load();
});
load();
