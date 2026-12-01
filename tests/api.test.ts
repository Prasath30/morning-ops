import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server/app";
test("HTTP contract: health, filters, and actionable invalid-query errors", async () => {
  process.env.NODE_ENV = "test";
  const { app } = await createApp();
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl();
  try {
    const health = await fetch(base + "/api/health");
    assert.equal(health.status, 200);
    assert.equal((await health.json()).datasetThrough, "2026-10-30");
    const valid = await fetch(
      base + "/api/dashboard?service=search&from=2026-10-09&to=2026-10-09",
    );
    assert.equal(valid.status, 200);
    const body = await valid.json();
    assert.equal(body.summary.requests, 273809);
    assert.equal(body.summary.cost, null);
    for (const query of [
      "from=2026-02-30",
      "from=2026-10-20&to=2026-10-01",
      "service=unknown",
      "from=2025-01-01",
      "service=search&service=ledger",
    ]) {
      const r = await fetch(base + "/api/dashboard?" + query);
      assert.equal(r.status, 400, query);
      assert.equal(typeof (await r.json()).message, "string");
    }
    assert.equal((await fetch(base + "/api/not-found")).status, 404);
  } finally {
    await app.close();
  }
});
