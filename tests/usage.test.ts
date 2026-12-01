import { test } from "node:test";
import assert from "node:assert/strict";
import raw from "../data/service-usage.json";
import {
  aggregate,
  dashboard,
  normalize,
  validDate,
} from "../src/domain/usage";
const row = {
  date: "2026-10-01",
  service: "search",
  region: "ap-south-1",
  requests: 100,
  errors: 10,
  p95_ms: 50,
  cost_usd: 10,
};
test("deduplicates identical rows and excludes conflicting normalized daily keys", () => {
  const data = normalize([
    row,
    { ...row },
    { ...row, service: "Search", requests: 200 },
  ]);
  assert.equal(data.records.length, 0);
  assert.ok(data.issues.some((i) => i.code === "duplicate"));
  assert.ok(data.issues.some((i) => i.code === "conflict"));
  assert.equal(data.services.length, 1);
});
test("error rate is traffic weighted and zero requests are not a zero error rate", () => {
  const data = normalize([
    row,
    { ...row, date: "2026-10-02", requests: 900, errors: 9 },
  ]);
  assert.equal(aggregate(data.records).errorRate, 19 / 1000);
  assert.equal(aggregate([{ ...row, requests: 0, errors: 0 }]).errorRate, null);
  assert.equal(aggregate([]).requests, null);
});
test("invalid metrics preserve independent valid fields, and missing dates are not filled with zeros", () => {
  const data = normalize([
    { ...row, p95_ms: null, cost_usd: -10 },
    { ...row, date: "2026-10-03" },
  ]);
  assert.equal(data.records[0].cost_usd, null);
  assert.equal(data.records[0].p95_ms, null);
  assert.equal(data.records[0].requests, 100);
  const d = dashboard(data, { from: "2026-10-01", to: "2026-10-03" });
  assert.equal(d.summary.requests, 200);
  assert.equal(d.summary.cost, 10);
  assert.equal(d.summary.costRows, 1);
  assert.equal(d.series[1].requests, null);
  assert.equal(d.series[1].errorRate, null);
  assert.equal(d.summary.expected, 3);
});
test("real snapshot has documented defects and detects search degradation", () => {
  const data = normalize(raw);
  assert.equal(data.sourceRows, 241);
  assert.equal(data.services.length, 8);
  assert.equal(data.records.length, 238);
  assert.equal(data.issues.filter((i) => i.code === "duplicate").length, 1);
  assert.equal(data.issues.filter((i) => i.code === "conflict").length, 1);
  assert.equal(data.issues.filter((i) => i.code === "missing_day").length, 1);
  const d = dashboard(data, { ...data.bounds });
  assert.deepEqual(
    d.insights.map((i) => i.service),
    ["search"],
  );
  assert.ok(
    d.insights[0].previousRate > 0.008 && d.insights[0].previousRate < 0.009,
  );
  assert.ok(
    d.insights[0].recentRate > 0.026 && d.insights[0].recentRate < 0.028,
  );
  assert.equal(d.summary.expected, 240);
  assert.equal(d.summary.costRows, 237);
});
test("service and date filters apply consistently; short ranges do not produce trend claims", () => {
  const data = normalize(raw);
  const d = dashboard(data, {
    service: "search",
    from: "2026-10-09",
    to: "2026-10-09",
  });
  assert.equal(d.servicesSummary.length, 1);
  assert.equal(d.summary.requests, 273809);
  assert.equal(d.summary.cost, null);
  assert.equal(d.summary.expected, 1);
  assert.equal(d.series.length, 1);
  assert.equal(d.insights.length, 0);
  assert.ok(
    d.issues.every((i) => i.service === "search" && i.date === "2026-10-09"),
  );
  assert.equal(d.series[0].p95, 248);
});
test("calendar validation rejects impossible dates", () => {
  assert.equal(validDate("2026-02-30"), false);
  assert.equal(validDate("2026-10-30"), true);
  assert.equal(validDate("2026-1-1"), false);
});
test("cannot reconstruct combined percentiles across services", () => {
  const data = normalize(raw);
  assert.ok(
    dashboard(data, { ...data.bounds }).series.every((s) => s.p95 === null),
  );
});
