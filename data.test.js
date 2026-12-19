import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, summarize, insights } from "./data.js";
import { readFileSync } from "node:fs";
const raw = JSON.parse(
  readFileSync(new URL("./service-usage.json", import.meta.url)),
);
const d = clean(raw);
test("deduplicates and quarantines ambiguous records", () => {
  assert.equal(d.rows.length, 238);
  assert.equal(
    d.rows.filter(
      (r) => r.service === "payments-api" && r.date === "2026-10-19",
    ).length,
    0,
  );
});
test("missing latency and negative cost remain unavailable", () => {
  assert.equal(d.rows.filter((r) => r.p95_ms === null).length, 2);
  assert.equal(d.rows.filter((r) => r.cost_usd === null).length, 1);
});
test("error rate is weighted by requests", () => {
  assert.equal(
    summarize([
      { requests: 100, errors: 10, p95_ms: null, cost_usd: null },
      { requests: 900, errors: 0, p95_ms: null, cost_usd: null },
    ]).rate,
    1,
  );
});
test("detects search degradation", () => {
  assert.equal(insights(d.rows, "2026-10-30")[0].service, "search");
});
