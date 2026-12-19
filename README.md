# OpsPulse

A historical service-operations dashboard for the ID8NXT take-home. Node.js 18+ and browser JavaScript; no dependencies, database or build step.

## Run

`npm start` then open http://localhost:3000. `npm test` runs the data tests. PORT can override 3000.

## Design

The API GET /api/usage accepts service, from, to and q (service/region substring). Dates are inclusive. It returns filtered records, metrics, alerts and dataset-wide quality notes. The UI shows three KPIs, degradation alerts, daily error-rate chart, service summary and inspectable records. The original supplied JSON is unchanged.

## Data decisions

- Exact duplicate removed; names trimmed and lowercased. The October 19 Payments-API row conflicts with another payments-api record for the same date/region. Both are excluded rather than guessing that one belongs to web-gateway. This makes totals incomplete; the quality report explains why.
- Missing p95 and negative cost are unavailable, not zero. Negative cost could be a credit; confirm with the data owner before including it. Valid fields on these rows remain usable.
- Sort by date and service. Error rate is sum(errors)/sum(requests) on paired valid observations, not an average of daily percentages. Cost is known cost only. Mean daily p95 is not a true aggregate percentile.
- Alerts compare the last seven calendar days ending at the selected end date with the preceding seven, within the filters. Require at least five records in each window. Flag error rate increases of at least 0.25 percentage points or mean daily p95 increases of at least 30%. These are illustrative thresholds, not contractual SLAs. No alert does not guarantee health.

## What I would improve

Add explicit expected service/day coverage and a reconciliation workflow for conflicting identities, so incomplete data cannot silently distort decisions.

## Verification and AI assistance

ChatGPT generated the initial implementation and tests from the brief and supplied data. The candidate should review the code, run it locally, verify the UI, and accurately describe any further Codex use or changes before submitting. No employer code or credentials are included. The browser UI has not been manually verified in this environment.
