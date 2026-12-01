import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  Filter,
  Info,
  LayoutDashboard,
  LoaderCircle,
  Search,
  ShieldCheck,
  TriangleAlert,
  X,
} from "lucide-react";
import type { Dashboard } from "../domain/usage";
import "./styles.css";
const number = (v: number | null) =>
  v === null
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(v);
const compact = (v: number | null) =>
  v === null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(v);
const money = (v: number | null) =>
  v === null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
      }).format(v);
const pct = (v: number | null) =>
  v === null ? "—" : `${(v * 100).toFixed(2)}%`;
const dateLabel = (s: string) =>
  new Date(s + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
function Spark({
  values,
  color = "#4c8268",
}: {
  values: (number | null)[];
  color?: string;
}) {
  const nums = values.filter((v): v is number => v !== null);
  const max = Math.max(...nums, 0.001),
    min = Math.min(...nums, 0);
  let path = "";
  let gap = true;
  values.forEach((v, i) => {
    if (v === null) {
      gap = true;
      return;
    }
    path += `${gap ? "M" : "L"}${(i / Math.max(1, values.length - 1)) * 110},${28 - ((v - min) / (max - min || 1)) * 24} `;
    gap = false;
  });
  return (
    <svg viewBox="0 0 110 32" className="spark" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function Chart({
  data,
  latency = false,
}: {
  data: Dashboard;
  latency?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = data.series.map((s) =>
    latency ? s.p95 : s.errorRate === null ? null : s.errorRate * 100,
  );
  const nums = vals.filter((v): v is number => v !== null);
  const max = Math.max(...nums, latency ? 1 : 0.1) * 1.18;
  const W = 1000,
    H = 210,
    left = 50,
    right = 18,
    top = 15,
    bottom = 32;
  const x = (i: number) =>
      left + (i / Math.max(1, vals.length - 1)) * (W - left - right),
    y = (v: number) => top + (1 - v / max) * (H - top - bottom);
  let line = "",
    gap = true;
  vals.forEach((v, i) => {
    if (v === null) {
      gap = true;
      return;
    }
    line += `${gap ? "M" : "L"}${x(i)},${y(v)} `;
    gap = false;
  });
  const color = latency ? "#7776a4" : "#d1744e";
  const selected = hover === null ? null : data.series[hover];
  return (
    <div className="chart-wrap">
      <div className="chart-tooltip" aria-live="polite">
        {selected ? (
          <>
            <strong>{dateLabel(selected.date)}</strong>
            <span>
              {vals[hover!] === null
                ? "No data"
                : latency
                  ? `${number(vals[hover!])} ms`
                  : `${vals[hover!]!.toFixed(2)}% errors`}
            </span>
          </>
        ) : (
          <span>Hover to inspect daily values</span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          latency
            ? "Daily p95 latency in milliseconds; missing measurements are gaps."
            : "Daily request-weighted error rate in percent."
        }
        onMouseLeave={() => setHover(null)}
      >
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <line
              x1={left}
              x2={W - right}
              y1={y((max * i) / 3)}
              y2={y((max * i) / 3)}
              stroke="#e8ece9"
              strokeDasharray="3 4"
            />
            <text x={left - 12} y={y((max * i) / 3) + 4} textAnchor="end">
              {latency
                ? Math.round((max * i) / 3)
                : `${((max * i) / 3).toFixed(1)}%`}
            </text>
          </g>
        ))}
        <path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {vals.map((v, i) => (
          <g key={i}>
            {v !== null && (
              <circle
                cx={x(i)}
                cy={y(v)}
                r={hover === i ? 5 : 2.5}
                fill={color}
              />
            )}
            <rect
              x={x(i) - Math.max(8, (W - left - right) / vals.length / 2)}
              y={top}
              width={Math.max(16, (W - left - right) / vals.length)}
              height={H - top - bottom}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          </g>
        ))}
        {data.series
          .filter(
            (_, i) => i === 0 || i === data.series.length - 1 || i % 7 === 0,
          )
          .map((s) => (
            <text
              key={s.date}
              x={x(data.series.indexOf(s))}
              y={H - 7}
              textAnchor="middle"
            >
              {dateLabel(s.date)}
            </text>
          ))}
      </svg>
      <div className="chart-footer">
        <span>
          <i style={{ background: color }} />
          {latency
            ? "Daily p95 · not a period percentile"
            : "Errors ÷ requests · each day"}
        </span>
        <span>Missing data is shown as a gap</span>
      </div>
    </div>
  );
}
function App() {
  const initial = new URLSearchParams(location.search);
  const [service, setService] = useState(initial.get("service") ?? "");
  const [from, setFrom] = useState(initial.get("from") ?? "2026-10-01");
  const [to, setTo] = useState(initial.get("to") ?? "2026-10-30");
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [quality, setQuality] = useState(location.hash === "#quality");
  const [qualityNavigation, setQualityNavigation] = useState(
    location.hash === "#quality",
  );
  const [metric, setMetric] = useState<"errors" | "latency">("errors");
  // Wait for the expanded content (and any pending fetch) before scrolling.
  // Scrolling inside the click handler targets the collapsed document height.
  useEffect(() => {
    if (!qualityNavigation || !quality || !data || loading || error) return;
    const section = document.getElementById("quality");
    if (!section) return;
    section.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(
      null,
      "",
      location.pathname + location.search + "#quality",
    );
    setQualityNavigation(false);
  }, [qualityNavigation, quality, data, loading, error]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ from, to });
    if (service) params.set("service", service);
    history.replaceState(null, "", "?" + params);
    fetch("/api/dashboard?" + params, { signal: controller.signal })
      .then(async (r) => {
        if (!r.headers.get("content-type")?.includes("application/json")) {
          throw new Error(
            "The service is temporarily unavailable. Please try again.",
          );
        }
        const body = await r.json();
        if (!r.ok) throw new Error(body.message ?? "Could not load usage.");
        return body;
      })
      .then(setData)
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [service, from, to]);
  useEffect(() => {
    if (!service) setMetric("errors");
  }, [service]);
  function reset() {
    setService("");
    setFrom("2026-10-01");
    setTo("2026-10-30");
    setQuery("");
  }
  const selectService = (s: string) => {
    setService(s);
    setMetric("errors");
  };
  const summary = data?.summary;
  const partial = summary
    ? summary.rows < summary.expected || summary.costRows < summary.expected
    : false;
  const missing = summary ? summary.expected - summary.rows : 0;
  const exportCsv = () => {
    if (!data) return;
    const lines = [
      [
        "service",
        "requests",
        "error_rate",
        "cost_usd",
        "observed_days",
        "expected_days",
      ],
      ...data.servicesSummary.map((s) => [
        s.service,
        s.requests,
        s.errorRate,
        s.cost,
        s.rows,
        s.expected,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([lines.map((l) => l.join(",")).join("\n")], {
        type: "text/csv",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "morning-ops-summary.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Morning Ops home">
          <span className="brand-icon">
            <Activity size={22} />
          </span>
          <span>
            morning<span className="brand-light">ops</span>
            <small>THE DAILY OPERATIONS BRIEF</small>
          </span>
        </a>
        <div className="workspace">
          <span className="workspace-icon">P</span>
          <div>
            Production<small>Service workspace</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <a
          className={`nav-item ${!quality ? "active" : ""}`}
          href="#overview"
          onClick={() => {
            setQuality(false);
            setQualityNavigation(false);
          }}
        >
          <LayoutDashboard size={18} />
          Overview<span>8</span>
        </a>
        <button
          className={`nav-item ${quality ? "active" : ""}`}
          aria-controls="quality"
          aria-expanded={quality}
          onClick={() => {
            setQuality(true);
            setQualityNavigation(true);
          }}
        >
          <Database size={18} />
          Data quality{data && <span>{data.issues.length}</span>}
        </button>
        <div className="sidebar-note">
          <ShieldCheck size={20} />
          <strong>Clarity before action.</strong>
          <p>Every metric has a definition. Every gap stays visible.</p>
          <span>SNAPSHOT DATA · OCT 2026</span>
        </div>
        <div className="profile">
          <span>OP</span>
          <div>
            Operations lead<small>Morning review</small>
          </div>
          <span className="profile-dot" />
        </div>
      </aside>
      <main id="overview">
        <div className="topbar">
          <span>
            Workspace <ChevronRight size={14} /> <strong>Overview</strong>
          </span>
          <a
            href="https://github.com/Prasath30/morning-ops"
            target="_blank"
            rel="noreferrer"
          >
            View source <ExternalLink size={13} />
          </a>
        </div>
        <div className="content">
          <header className="page-header">
            <div>
              <div className="eyebrow">
                <span /> YOUR MORNING, IN FOCUS
              </div>
              <h1>
                Service overview<span>.</span>
              </h1>
              <p>
                A clear view of what’s running. And what needs a closer look.
              </p>
            </div>
            <button
              className="button secondary"
              onClick={exportCsv}
              disabled={!data || loading || !!error}
            >
              <Download size={16} />
              Export summary
            </button>
          </header>
          <div className="filterbar">
            <div className="filter-icon">
              <Filter size={17} />
            </div>
            <label className="service-select">
              <span>Service</span>
              <select
                value={service}
                onChange={(e) => selectService(e.target.value)}
                aria-label="Filter by service"
              >
                <option value="">All services</option>
                {(data?.services ?? []).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <div className="date-inputs">
              <label>
                <span>From</span>
                <input
                  aria-label="Start date"
                  type="date"
                  min="2026-10-01"
                  max="2026-10-30"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <span className="date-separator">–</span>
              <label>
                <span>To</span>
                <input
                  aria-label="End date"
                  type="date"
                  min="2026-10-01"
                  max="2026-10-30"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </div>
            <button className="reset" onClick={reset}>
              Reset filters
            </button>
            <span className="snapshot">
              <span />
              Data through Oct 30, 2026
            </span>
          </div>
          {loading && (
            <div className="loading" role="status">
              <LoaderCircle size={18} className="spin" />
              Updating your brief…
            </div>
          )}
          {error ? (
            <div className="error" role="alert">
              <TriangleAlert size={20} />
              <div>
                <strong>We couldn’t load this view</strong>
                <p>{error}</p>
                <button onClick={reset}>Reset filters</button>
              </div>
            </div>
          ) : (
            data && (
              <div className={loading ? "results refreshing" : "results"}>
                <section
                  className={
                    "attention " + (!data.insights.length ? "quiet" : "")
                  }
                  aria-label="Needs attention"
                >
                  <div className="attention-icon">
                    {data.insights.length ? (
                      <TriangleAlert size={21} />
                    ) : (
                      <Check size={21} />
                    )}
                  </div>
                  <div>
                    <div className="section-kicker">
                      {data.insights.length
                        ? "WORTH INVESTIGATING"
                        : "PERIOD CHECK"}
                    </div>
                    {data.insights.length ? (
                      data.insights.map((i) => (
                        <React.Fragment key={i.service}>
                          <h2>{i.service} is seeing more errors.</h2>
                          <p>
                            Error rate rose from{" "}
                            <strong>{pct(i.previousRate)}</strong> to{" "}
                            <strong>{pct(i.recentRate)}</strong>{" "}
                            <span className="inline-muted">
                              · {dateLabel(i.recentFrom)}–
                              {dateLabel(i.recentTo)} vs.{" "}
                              {dateLabel(i.previousFrom)}–
                              {dateLabel(i.previousTo)}
                            </span>
                          </p>
                        </React.Fragment>
                      ))
                    ) : (
                      <>
                        <h2>
                          {data.series.length < 14
                            ? "Choose at least 14 days to compare trends."
                            : "No service meets the deterioration rule in this view."}
                        </h2>
                        <p>
                          {data.series.length < 14
                            ? "The comparison needs two complete seven-day windows."
                            : "This check requires complete windows, ≥10k requests each, and increases of ≥0.5 pp and ≥50%. It is not a health guarantee."}
                        </p>
                      </>
                    )}
                  </div>
                  {data.insights[0] && (
                    <button
                      className="button attention-button"
                      onClick={() => {
                        selectService(data.insights[0].service);
                        document.getElementById("trend")?.scrollIntoView({
                          behavior: "smooth",
                          block: "center",
                        });
                      }}
                    >
                      Inspect {data.insights[0].service}
                      <ArrowUpRight size={16} />
                    </button>
                  )}
                </section>
                <div className="metric-grid">
                  <article className="metric-card">
                    <div className="metric-label">
                      Total requests{" "}
                      <span title="Sum of valid request counts. Missing records are excluded.">
                        <Info size={15} />
                      </span>
                    </div>
                    <div className="metric-value">
                      {compact(summary!.requests)}
                      <Spark values={data.series.map((s) => s.requests)} />
                    </div>
                    <div className="metric-sub">
                      {number(summary!.requests)} requests recorded
                    </div>
                    <div className="metric-bottom">
                      <span className="tag neutral">WORKLOAD</span>
                      <span>
                        {data.servicesSummary.length} service
                        {data.servicesSummary.length === 1 ? "" : "s"} in view
                      </span>
                    </div>
                  </article>
                  <article className="metric-card">
                    <div className="metric-label">
                      Error rate{" "}
                      <span title="Total errors divided by requests from records with both counts valid. Never an average of daily rates.">
                        <Info size={15} />
                      </span>
                    </div>
                    <div className="metric-value">
                      {pct(summary!.errorRate)}
                      <Spark
                        color="#c17c58"
                        values={data.series.map((s) => s.errorRate)}
                      />
                    </div>
                    <div className="metric-sub">
                      {number(summary!.errors)} errors · request-weighted
                    </div>
                    <div className="metric-bottom">
                      <span className="tag orange">RELIABILITY</span>
                      <span>
                        {summary!.errorRows}/{summary!.expected} valid daily
                        records
                      </span>
                    </div>
                  </article>
                  <article className="metric-card">
                    <div className="metric-label">
                      Recorded spend{" "}
                      <span title="Sum of nonnegative recorded costs. Negative costs require clarification and are excluded; total may be incomplete.">
                        <Info size={15} />
                      </span>
                    </div>
                    <div className="metric-value">
                      {money(summary!.cost)}
                      <Spark
                        color="#7d7ba6"
                        values={data.series.map((s) => s.cost)}
                      />
                    </div>
                    <div className="metric-sub">
                      USD ·{" "}
                      {partial
                        ? "partial total; see data quality"
                        : "complete for selected records"}
                    </div>
                    <div className="metric-bottom">
                      <span className="tag purple">COST</span>
                      <span>
                        {summary!.costRows}/{summary!.expected} valid daily
                        records
                      </span>
                    </div>
                  </article>
                </div>
                <section className="panel" id="trend">
                  <div className="panel-header">
                    <div>
                      <h2>
                        {service || "All services"}{" "}
                        <span className="heading-light">/ daily trend</span>
                      </h2>
                      <p>
                        {metric === "latency"
                          ? "Individual daily percentiles. A combined period p95 cannot be calculated from this dataset."
                          : "Understand the change over time, with traffic-weighted error rates."}
                      </p>
                    </div>
                    <div className="segmented">
                      <button
                        className={metric === "errors" ? "selected" : ""}
                        onClick={() => setMetric("errors")}
                      >
                        Error rate
                      </button>
                      <button
                        className={metric === "latency" ? "selected" : ""}
                        disabled={
                          !service ||
                          data.servicesSummary[0]?.regions.length !== 1
                        }
                        title={
                          !service
                            ? "Select one service to inspect daily p95 latency"
                            : "Daily p95 latency"
                        }
                        onClick={() => setMetric("latency")}
                      >
                        Daily p95
                      </button>
                    </div>
                  </div>
                  <Chart data={data} latency={metric === "latency"} />
                </section>
                <section className="panel service-panel">
                  <div className="panel-header">
                    <div>
                      <h2>
                        Services{" "}
                        <span className="count">
                          {data.servicesSummary.length}
                        </span>
                      </h2>
                      <p>
                        Investigate the signal. Select a service to see its
                        daily detail.
                      </p>
                    </div>
                    <label className="search">
                      <Search size={16} />
                      <input
                        placeholder="Find a service…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        aria-label="Search services"
                      />
                      {query && (
                        <button
                          onClick={() => setQuery("")}
                          aria-label="Clear search"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </label>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Service / region</th>
                          <th>Requests</th>
                          <th>Error rate</th>
                          <th>
                            7-day change{" "}
                            <span title="Latest seven days versus preceding seven; only complete windows qualify.">
                              <Info size={12} />
                            </span>
                          </th>
                          <th>Spend (USD)</th>
                          <th>Coverage</th>
                          <th>
                            <span className="sr-only">Inspect</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.servicesSummary
                          .filter((s) =>
                            s.service.includes(query.toLowerCase()),
                          )
                          .map((s) => (
                            <tr key={s.service}>
                              <td>
                                <button
                                  className="service-name"
                                  onClick={() => selectService(s.service)}
                                >
                                  <span
                                    className={
                                      "service-marker " +
                                      (s.worsening ? "warn" : "")
                                    }
                                  />
                                  <span>
                                    <strong>{s.service}</strong>
                                    <small>{s.regions.join(", ")}</small>
                                  </span>
                                  {s.worsening && (
                                    <span className="tag orange">
                                      Investigate
                                    </span>
                                  )}
                                </button>
                              </td>
                              <td>{compact(s.requests)}</td>
                              <td className={s.worsening ? "text-orange" : ""}>
                                {pct(s.errorRate)}
                              </td>
                              <td>
                                {s.change === null ? (
                                  <span
                                    className="muted"
                                    title="Needs two complete seven-day windows and sufficient traffic."
                                  >
                                    Unavailable
                                  </span>
                                ) : (
                                  <span
                                    className={
                                      s.worsening ? "text-orange" : "muted"
                                    }
                                  >
                                    {s.change > 0 ? "+" : ""}
                                    {(s.change * 100).toFixed(2)} pp
                                  </span>
                                )}
                              </td>
                              <td>
                                {money(s.cost)}
                                {s.costRows < s.expected && (
                                  <span
                                    className="partial-mark"
                                    title="Partial recorded spend"
                                  >
                                    *
                                  </span>
                                )}
                              </td>
                              <td>
                                <span
                                  className={
                                    "coverage " +
                                    (s.coverage < 1 ? "incomplete" : "")
                                  }
                                >
                                  {s.rows}/{s.expected}
                                </span>
                              </td>
                              <td>
                                <button
                                  className="inspect"
                                  onClick={() => {
                                    selectService(s.service);
                                    document
                                      .getElementById("trend")
                                      ?.scrollIntoView({ behavior: "smooth" });
                                  }}
                                  aria-label={`Inspect ${s.service}`}
                                >
                                  <ChevronRight size={17} />
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                    {!data.servicesSummary.some((s) =>
                      s.service.includes(query.toLowerCase()),
                    ) && (
                      <div className="empty">
                        No services match “{query}”.{" "}
                        <button onClick={() => setQuery("")}>
                          Clear search
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="table-footer">
                    <span>Sorted by investigation signal, then error rate</span>
                    <span>pp = percentage points · * partial spend</span>
                  </div>
                </section>
                <section
                  className="quality"
                  id="quality"
                  tabIndex={-1}
                  aria-label="Data quality"
                >
                  <button
                    className="quality-toggle"
                    onClick={() => setQuality(!quality)}
                    aria-expanded={quality}
                    aria-controls="quality-details"
                  >
                    <span className="quality-icon">
                      <Database size={18} />
                    </span>
                    <div>
                      <strong>
                        {data.issues.length
                          ? `${data.issues.length} data-quality notices`
                          : "No data-quality notices in this view"}
                      </strong>
                      <p>
                        {missing
                          ? `${missing} daily record${missing === 1 ? "" : "s"} missing or excluded. `
                          : ""}
                        Corrections and exclusions are visible. Missing values
                        are never treated as zero.
                      </p>
                    </div>
                    <span>{quality ? "Hide details" : "Review details"}</span>
                    <ChevronDown
                      size={17}
                      className={quality ? "rotated" : ""}
                    />
                  </button>
                  {quality && (
                    <div className="quality-details" id="quality-details">
                      <p className="quality-explainer">
                        Daily identity: date + normalized service + region.
                        Exact duplicates count once; conflicting groups are
                        excluded. Negative costs remain unresolved rather than
                        assumed to be credits. All original data is preserved.
                      </p>
                      {data.issues.map((i, n) => (
                        <div className="issue" key={n}>
                          <span className="issue-date">
                            {dateLabel(i.date)}
                          </span>
                          <strong>{i.service}</strong>
                          <span>{i.message}</span>
                          {i.row > 0 && <small>Source row {i.row}</small>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <footer className="footer">
                  <span>
                    <Activity size={14} />
                    morningops <span>·</span> Built for a clearer first ten
                    minutes.
                  </span>
                  <span>
                    Historical snapshot · Oct 1–30, 2026 · {data.sourceRows}{" "}
                    source rows
                  </span>
                </footer>
              </div>
            )
          )}
        </div>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
