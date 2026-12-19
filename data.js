export function clean(raw) {
  const rows = [],
    issues = [],
    seen = new Set(),
    keys = new Map();
  for (const r of raw) {
    if (
      !r ||
      typeof r.service !== "string" ||
      typeof r.region !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.date)
    ) {
      issues.push({ type: "Invalid identity", detail: "Row excluded" });
      continue;
    }
    const row = {
      date: r.date,
      service: r.service.trim().toLowerCase(),
      region: r.region.trim(),
      requests: r.requests,
      errors: r.errors,
      p95_ms: r.p95_ms,
      cost_usd: r.cost_usd,
    };
    const note = (type) =>
      issues.push({ type, detail: `${row.date} · ${row.service}` });
    if (row.service !== r.service) note("Normalized service name");
    const signature = JSON.stringify(row);
    if (seen.has(signature)) {
      note("Exact duplicate removed");
      continue;
    }
    seen.add(signature);
    const key = [row.date, row.service, row.region].join("|");
    if (keys.has(key)) {
      note("Conflicting identity: both rows excluded");
      keys.get(key).conflict = true;
      row.conflict = true;
    } else keys.set(key, row);
    for (const field of ["requests", "errors", "p95_ms", "cost_usd"]) {
      if (
        typeof row[field] !== "number" ||
        !Number.isFinite(row[field]) ||
        row[field] < 0 ||
        (["requests", "errors"].includes(field) &&
          !Number.isInteger(row[field]))
      ) {
        row[field] = null;
        note(`Unavailable ${field}`);
      }
    }
    if (
      row.errors !== null &&
      row.requests !== null &&
      row.errors > row.requests
    ) {
      row.errors = null;
      note("Errors exceed requests");
    }
    rows.push(row);
  }
  return {
    rows: rows
      .filter((r) => !r.conflict)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
      ),
    issues,
  };
}
export function summarize(rows) {
  const paired = rows.filter((r) => r.requests !== null && r.errors !== null);
  const sum = (rs, k) => rs.reduce((a, r) => a + (r[k] ?? 0), 0);
  const req = sum(paired, "requests");
  const latency = rows.filter((r) => r.p95_ms !== null);
  const costs = rows.filter((r) => r.cost_usd !== null);
  return {
    requests: rows.some((r) => r.requests !== null)
      ? sum(rows, "requests")
      : null,
    errors: paired.length ? sum(paired, "errors") : null,
    rate: req ? (100 * sum(paired, "errors")) / req : null,
    cost: costs.length ? sum(costs, "cost_usd") : null,
    latency: latency.length ? sum(latency, "p95_ms") / latency.length : null,
    count: rows.length,
  };
}
export function insights(rows, end) {
  const day = (n) =>
    new Date(Date.parse(end + "T00:00:00Z") - n * 86400000)
      .toISOString()
      .slice(0, 10);
  return [...new Set(rows.map((r) => r.service))]
    .flatMap((service) => {
      const own = rows.filter((r) => r.service === service);
      const recent = summarize(
        own.filter((r) => r.date >= day(6) && r.date <= end),
      );
      const prior = summarize(
        own.filter((r) => r.date >= day(13) && r.date < day(6)),
      );
      if (
        recent.count < 5 ||
        prior.count < 5 ||
        prior.rate === null ||
        recent.rate === null
      )
        return [];
      const delta = recent.rate - prior.rate;
      const latencyChange =
        prior.latency > 0 && recent.latency !== null
          ? (recent.latency / prior.latency - 1) * 100
          : null;
      return delta >= 0.25 || (latencyChange !== null && latencyChange >= 30)
        ? [{ service, recent, prior, delta, latencyChange }]
        : [];
    })
    .sort((a, b) => b.delta - a.delta);
}
