# Engineering decisions

## NestJS, React, TypeScript

**Decision:** one repository, NestJS module/controller/provider, pure domain functions, React/Vite frontend.
**Reason:** explicit application structure without duplicating metric rules in the browser; the user requested NestJS after considering Fastify.
**Alternative:** a smaller Fastify service would reduce scaffolding. Python adds no necessary analytics capability for 241 rows.
**Revisit:** split deployment or packages only with independent team ownership or release needs.

## Immutable snapshot, validated at startup

**Decision:** retain the original JSON and derive canonical rows plus an issue report once per instance.
**Reason:** reproducibility, no runtime network dependency, auditable corrections. A database does not improve this static workload.
**Alternative:** import into SQL immediately; unnecessary setup for this size.
**Revisit:** recurring ingestion, growing history, or updates require durable storage, versioned batches, stable identities, and idempotency. Preserve this domain contract behind the provider.

## Exclude conflicts rather than choose a winner

**Decision:** collapse identical normalized records; exclude every record in a conflicting daily key. Preserve valid independent metrics for field-level defects.
**Reason:** neither arrival order nor resemblance to another service establishes correctness. Exclusions are visible and totals are partial.
**Alternative:** first/last-write wins, summation, or guessing a replacement identity; all introduce unsupported facts.
**Revisit:** a source contract supplies event IDs, revisions, timestamps, or an authoritative correction policy. Negative cost needs explicit credit semantics.

## Explainable investigation signal

**Decision:** two full seven-day windows, minimum traffic, and absolute plus relative error-rate thresholds. No LLM or opaque score.
**Reason:** reproducible output and inspectable evidence, without claiming root cause or established SLO violations.
**Alternative:** anomaly models need more history and evaluation; arbitrary green/red health badges would imply targets we do not have.
**Revisit:** validated service objectives and historical outcomes allow calibrated thresholds, seasonality, and notification policies.

## Vercel delivery

**Decision:** serve static Vite output and a NestJS-backed Node function on one origin. Cache application initialization per function instance.
**Reason:** user-requested hosting, a small read-only workload, no cross-origin setup or long-running jobs.
**Alternative:** a container running the exact local server suits long-running processes and private networking.
**Revisit:** ingestion workers, sustained load, regulatory needs, or measured cold-start/cost constraints. No reliance on local function persistence.
