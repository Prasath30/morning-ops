# Morning Ops

A morning operations brief for eight services. Start with an explainable reliability signal, inspect daily trends, and review data gaps before acting.

**Stack:** NestJS 11, React 19, TypeScript, Vite. A single repository and one local server in production. Deployed frontend assets and a NestJS-backed function share a Vercel origin.

## Run

Requires Node.js 22+ and npm. From a fresh clone:

```sh
./run.sh
```

Open http://localhost:3001. The command installs locked dependencies, builds, and starts the API and frontend. No secrets, database, or external dataset fetch is required. Internet is needed for the initial dependency installation. Optional Google Fonts have system fallbacks.

For development: `npm ci && npm run dev` (frontend http://localhost:5173; API port 3001). For checks: `npm run typecheck`, `npm test`, and `npm run build`.

## What to look at

- Search's error rate increases from roughly **0.84% to 2.70%** in the latest seven days versus the preceding seven days. Select search to inspect the evidence.
- Three summary numbers: request volume, request-weighted error rate, and recorded USD spend.
- Service filter, date range, service search, CSV summary export, daily error-rate chart, and single-service daily p95 chart.
- Expand data quality to see corrections, exclusions, and source row numbers.
- Filter state is shareable in the URL. Server validation returns useful errors for unsupported services or dates.

## Data handling

Source: https://hiring.safeai.global/datasets/service-usage.json, retrieved December 1, 2026. The unmodified snapshot has 241 rows for October 1–30, 2026. It is checked in so the app remains reproducible.

Assumption: each record is one daily aggregate for `(date, normalized service, region)`; dates are calendar buckets, not timestamps to translate into the viewer's timezone. A schema change to hourly records would require a new key and ingestion contract.

| Issue | Policy |
| --- | --- |
| Exact payments duplicate on Oct 12 | Keep one normalized identical record. |
| `Payments-API` on Oct 19 | Normalize casing. This collides with a different payments record; exclude both conflicting records and expose the issue. Do not guess which is correct. |
| Missing web-gateway record on Oct 19 | Mark missing; do not reinterpret the suspicious payments row as gateway traffic. |
| Null p95 for media-resize Oct 5 and auth-api Oct 15 | Keep other metrics; latency stays unavailable. |
| Negative search cost on Oct 9 | Exclude only that cost and mark spend partial. It may represent a credit; the source contract does not say. Do not take an absolute value. |

After duplicate and conflict handling, 238 canonical records remain out of 240 expected daily service/region buckets. There are 237 valid cost observations. Original source data remains untouched. Coverage is inferred from service/region combinations observed in this snapshot; production needs a service inventory and lifecycle dates.

Request/error counts must be finite nonnegative safe integers; latency and cost must be finite and nonnegative. Impossible dates and invalid identity fields are rejected. Errors greater than requests invalidate that row's error count. Nulls never become zero.

**Metric definitions**

- Requests: sum of valid observed counts; unavailable if none are valid.
- Error rate: sum of errors / sum of requests **over records where both counts are valid**; unavailable with zero denominator. Never an average of daily percentages.
- Spend: sum of supported nonnegative costs; partial when coverage or cost values are incomplete. A partial total is not a bill.
- Daily p95: displayed for a single service with a single observed region. These daily percentiles cannot be combined into a truthful period or cross-region p95. No such claim is made.

**Investigation rule**

Compare the latest seven calendar days ending at the selected end date with the preceding seven, both inside the selected range. Each window needs all expected records, valid request/error pairs, and at least 10,000 requests. Flag only an increase of at least 0.5 percentage points **and** 50% relative. These are provisional noise-reduction thresholds, not SLOs or a statistically established incident classifier. Missing coverage suppresses the comparison. No qualifying signal does not establish health. The app suggests investigation, not root cause or automated remediation.

## API

- `GET /api/health`: status and snapshot end date.
- `GET /api/services`: canonical service names and available dates.
- `GET /api/dashboard?service=search&from=2026-10-01&to=2026-10-30`: summaries, series, signals, coverage, and quality issues. Omit service for all services. Dates default to dataset bounds. Out-of-snapshot ranges return 400.

## Structure and decisions

- `src/domain/usage.ts`: framework-independent normalization, aggregation, coverage, and signal rules.
- `src/server/app.ts`: Nest module, controller, injected data provider, and HTTP validation. Snapshot normalization runs once per application instance, not per request.
- `src/web/`: React presentation; business calculations come from the API. In-flight requests are cancelled when filters change.
- `api/index.ts`: cached Nest bootstrap for Vercel; bootstrap failures can be retried.
- `tests/`: synthetic edge cases, actual snapshot assertions, and a real HTTP contract test.
- `docs/decisions.md`: trade-offs and triggers for revisiting them.

GitHub Actions runs types, tests, and production builds. Vercel builds static assets and deploys the API function. No credentials belong in source control.

## Limitations and next change

This is a historical snapshot, not live monitoring. There are no service-specific SLOs, authentication, incident integrations, or tenant boundaries. CSV exports observed totals and coverage, not reconstructed missing usage. Large datasets would outgrow the current in-memory scans.

**The first thing I would change:** establish a versioned ingestion contract with stable service identifiers, provenance, and explicit credit/correction semantics. That resolves ambiguity before adding more visualizations. Subsequent work would add idempotent ingestion, persisted canonical data, a source-of-truth service inventory, and measured query indexes. Multi-customer use requires authentication and tenant authorization before exposure.

## Use of Codex

Built with Codex following a user-reviewed plan. The user selected NestJS and requested a public GitHub repository and Vercel deployment. Codex inspected the supplied data, implemented the system, and ran the checks recorded in the delivery. Data policies and trade-offs are explicit so reviewers can assess and change them.
