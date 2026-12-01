export type Metric = "requests" | "errors" | "p95_ms" | "cost_usd";
export type Row = {
  date: string;
  service: string;
  region: string;
  requests: number | null;
  errors: number | null;
  p95_ms: number | null;
  cost_usd: number | null;
};
export type Issue = {
  code: string;
  date: string;
  service: string;
  message: string;
  row: number;
};
export const DAY = 86400000;
export const shift = (date: string, days: number) =>
  new Date(Date.parse(date + "T00:00:00Z") + days * DAY)
    .toISOString()
    .slice(0, 10);
export function validDate(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !Number.isNaN(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
const numeric = (v: unknown, integer = false): v is number =>
  typeof v === "number" &&
  Number.isFinite(v) &&
  v >= 0 &&
  (!integer || Number.isSafeInteger(v));
export function normalize(input: unknown) {
  if (!Array.isArray(input)) throw new Error("Dataset must be an array");
  const issues: Issue[] = [];
  const groups = new Map<string, { row: Row; index: number }[]>();
  const services = new Set<string>();
  const dates: string[] = [];
  const regions = new Map<string, Set<string>>();
  input.forEach((raw: Record<string, unknown>, index: number) => {
    const issue = (
      code: string,
      message: string,
      service = String(raw?.service ?? "unknown"),
      date = String(raw?.date ?? ""),
    ) => issues.push({ code, message, service, date, row: index + 1 });
    if (
      !raw ||
      !validDate(raw.date) ||
      typeof raw.service !== "string" ||
      !raw.service.trim() ||
      typeof raw.region !== "string" ||
      !raw.region.trim()
    ) {
      issue(
        "invalid_record",
        "Record has an invalid identity or calendar date.",
      );
      return;
    }
    const service = raw.service.trim().toLowerCase(),
      date = raw.date,
      region = raw.region.trim();
    services.add(service);
    dates.push(date);
    if (!regions.has(service)) regions.set(service, new Set());
    regions.get(service)!.add(region);
    if (raw.service !== service)
      issue(
        "normalized_service",
        `Normalized service name “${raw.service}” to “${service}”.`,
        service,
        date,
      );
    const row: Row = {
      date,
      service,
      region,
      requests: null,
      errors: null,
      p95_ms: null,
      cost_usd: null,
    };
    for (const k of ["requests", "errors", "p95_ms", "cost_usd"] as Metric[]) {
      if (numeric(raw[k], k === "requests" || k === "errors"))
        row[k] = raw[k] as number;
      else
        issue(
          "invalid_" + k,
          `${k}: ${raw[k] === null ? "missing value" : String(raw[k])}; excluded from this metric.`,
          service,
          date,
        );
    }
    if (
      row.requests !== null &&
      row.errors !== null &&
      row.errors > row.requests
    ) {
      row.errors = null;
      issue(
        "invalid_errors",
        "Errors exceed requests; error rate unavailable.",
        service,
        date,
      );
    }
    const key = [date, service, region].join("|");
    const group = groups.get(key) ?? [];
    if (group.some((x) => JSON.stringify(x.row) === JSON.stringify(row))) {
      issue("duplicate", "Exact duplicate counted once.", service, date);
      return;
    }
    group.push({ row, index });
    groups.set(key, group);
  });
  const records: Row[] = [];
  for (const group of groups.values()) {
    if (group.length > 1) {
      const r = group[0].row;
      issues.push({
        code: "conflict",
        date: r.date,
        service: r.service,
        row: group[0].index + 1,
        message: `${group.length} conflicting records for the same service, region and day; all excluded.`,
      });
    } else records.push(group[0].row);
  }
  const sortedDates = dates.sort();
  if (!sortedDates.length) throw new Error("Dataset has no valid dates");
  const bounds = { from: sortedDates[0], to: sortedDates.at(-1)! };
  // Coverage is relative to the supplied snapshot; no daily values are fabricated.
  for (const service of services)
    for (const region of regions.get(service)!)
      for (let date = bounds.from; date <= bounds.to; date = shift(date, 1)) {
        if (!groups.has([date, service, region].join("|")))
          issues.push({
            code: "missing_day",
            date,
            service,
            row: 0,
            message: `No daily record for ${region}; missing is not zero.`,
          });
      }
  return {
    records,
    issues,
    services: [...services].sort(),
    bounds,
    regions: Object.fromEntries([...regions].map(([s, r]) => [s, [...r]])),
    sourceRows: input.length,
  };
}
export type Dataset = ReturnType<typeof normalize>;
export function aggregate(rows: Row[]) {
  const sum = (key: Metric) => rows.reduce((s, r) => s + (r[key] ?? 0), 0);
  const paired = rows.filter((r) => r.requests !== null && r.errors !== null);
  const denominator = paired.reduce((s, r) => s + r.requests!, 0);
  return {
    requests: rows.some((r) => r.requests !== null) ? sum("requests") : null,
    errors: paired.length ? paired.reduce((s, r) => s + r.errors!, 0) : null,
    errorRate: denominator
      ? paired.reduce((s, r) => s + r.errors!, 0) / denominator
      : null,
    cost: rows.some((r) => r.cost_usd !== null) ? sum("cost_usd") : null,
    rows: rows.length,
    requestRows: rows.filter((r) => r.requests !== null).length,
    errorRows: paired.length,
    costRows: rows.filter((r) => r.cost_usd !== null).length,
  };
}
export function dashboard(
  data: Dataset,
  filter: { service?: string; from: string; to: string },
) {
  const { from, to, service } = filter;
  const names = service ? [service] : data.services;
  const selected = data.records.filter(
    (r) => names.includes(r.service) && r.date >= from && r.date <= to,
  );
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
  const previousFrom = shift(to, -13),
    previousTo = shift(to, -7),
    recentFrom = shift(to, -6);
  const comparisons = names
    .map((name) => {
      const rows = selected.filter((r) => r.service === name);
      const expected = days * data.regions[name].length;
      const prev = rows.filter(
          (r) => r.date >= previousFrom && r.date <= previousTo,
        ),
        recent = rows.filter((r) => r.date >= recentFrom);
      const a = aggregate(prev),
        b = aggregate(recent),
        weekExpected = 7 * data.regions[name].length;
      const eligible =
        previousFrom >= from &&
        prev.length === weekExpected &&
        recent.length === weekExpected &&
        a.errorRows === weekExpected &&
        b.errorRows === weekExpected &&
        (a.requests ?? 0) >= 10000 &&
        (b.requests ?? 0) >= 10000 &&
        a.errorRate !== null &&
        b.errorRate !== null;
      const change = eligible ? b.errorRate! - a.errorRate! : null;
      return {
        service: name,
        ...aggregate(rows),
        expected,
        coverage: expected ? rows.length / expected : 0,
        regions: data.regions[name],
        change,
        previousRate: eligible ? a.errorRate : null,
        recentRate: eligible ? b.errorRate : null,
        worsening:
          eligible && change! >= 0.005 && b.errorRate! >= a.errorRate! * 1.5,
      };
    })
    .sort(
      (a, b) =>
        Number(b.worsening) - Number(a.worsening) ||
        (b.errorRate ?? -1) - (a.errorRate ?? -1),
    );
  const series = [];
  for (let date = from; date <= to; date = shift(date, 1)) {
    const rows = selected.filter((r) => r.date === date);
    const latencies = rows.filter((r) => r.p95_ms !== null);
    series.push({
      date,
      ...aggregate(rows),
      p95:
        service && data.regions[service].length === 1 && latencies.length === 1
          ? latencies[0].p95_ms
          : null,
    });
  }
  const expected = days * names.reduce((n, s) => n + data.regions[s].length, 0);
  return {
    filter,
    bounds: data.bounds,
    services: data.services,
    summary: { ...aggregate(selected), expected },
    series,
    servicesSummary: comparisons,
    insights: comparisons
      .filter((x) => x.worsening)
      .map((x) => ({
        service: x.service,
        previousRate: x.previousRate!,
        recentRate: x.recentRate!,
        change: x.change!,
        previousFrom,
        previousTo,
        recentFrom,
        recentTo: to,
      })),
    issues: data.issues.filter(
      (i) => names.includes(i.service) && i.date >= from && i.date <= to,
    ),
    sourceRows: data.sourceRows,
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
