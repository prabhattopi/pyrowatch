import { useMemo, useState } from "react";
import {
  Database,
  Play,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
  BarChart3,
  Clock,
} from "lucide-react";
import { getHazardMeta } from "../../domain";
import {
  PRESET_SQL_QUERIES,
  duckDbAnalytics,
  exportEventsToCsv,
  type SqlQueryResult,
} from "../../services/duckdbAnalytics";
import type { HazardClass, HazardEvent, SessionMetrics } from "../../types/hazard";

interface AnalyticsTabProps {
  events: HazardEvent[];
  metrics: SessionMetrics;
}

function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AnalyticsTab({ events, metrics }: AnalyticsTabProps) {
  const [sql, setSql] = useState(PRESET_SQL_QUERIES[0]?.sql ?? "SELECT * FROM hazards LIMIT 20;");
  const [queryResult, setQueryResult] = useState<SqlQueryResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const classBreakdown = useMemo(() => {
    const counts = new Map<HazardClass, { count: number; cost: number }>();
    for (const ev of events) {
      const prev = counts.get(ev.hazardClass) ?? { count: 0, cost: 0 };
      counts.set(ev.hazardClass, {
        count: prev.count + 1,
        cost: prev.cost + ev.estimatedCostAvoidedUsd,
      });
    }
    return [...counts.entries()]
      .map(([hazardClass, data]) => ({ hazardClass, ...data }))
      .sort((a, b) => b.count - a.count);
  }, [events]);

  const maxCount = Math.max(1, classBreakdown[0]?.count ?? 1);
  const totalAlerts = Math.max(1, events.length);

  const handleRunSql = async (overrideSql?: string) => {
    const targetSql = overrideSql ?? sql;
    setRunning(true);
    setError(null);
    try {
      const res = await duckDbAnalytics.query(targetSql, events);
      setQueryResult(res);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to run query in DuckDB-WASM. Check internet access for WASM bundle.",
      );
    } finally {
      setRunning(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportEventsToCsv(events);
    triggerDownload(`pyrowatch-audit-${Date.now()}.csv`, csv, "text/csv;charset=utf-8");
  };

  const handleExportJson = () => {
    triggerDownload(
      `pyrowatch-audit-${Date.now()}.json`,
      JSON.stringify({ exportedAt: new Date().toISOString(), metrics, events }, null, 2),
      "application/json",
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header + Export Actions */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5">
        <div>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-bold text-white">In-Browser DuckDB-WASM SQL Analytics</h2>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Zero-backend OLAP ledger running directly inside your browser over{" "}
            <strong className="text-zinc-200 tabular-nums">{events.length}</strong> captured hazard
            events. Export audit logs anytime for compliance reporting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={events.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={events.length === 0}
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-40"
          >
            <FileJson className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </section>

      {/* Visual Breakdown Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <BarChart3 className="h-4 w-4 text-amber-400" />
              Hazard Distribution by Class
            </h3>
            <span className="text-[11px] text-zinc-400 tabular-nums">
              {events.length} total alerts
            </span>
          </div>

          {classBreakdown.length === 0 ? (
            <p className="py-12 text-center text-xs text-zinc-500">
              No hazards logged yet — run the Demo Belt or Webcam feed in Live Monitor!
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {classBreakdown.map((item) => {
                const meta = getHazardMeta(item.hazardClass);
                const pct = Math.round((item.count / maxCount) * 100);
                return (
                  <div key={item.hazardClass}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">{meta.displayName}</span>
                      <span className="text-zinc-400 tabular-nums">
                        {item.count} alerts ·{" "}
                        <strong className="text-emerald-400">
                          +${item.cost.toLocaleString()}
                        </strong>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-steel-800)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: meta.colorHex }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5">
          <h3 className="text-sm font-semibold text-white">Severity Mix &amp; Shift Impact</h3>

          <div className="mt-4 flex h-4 w-full overflow-hidden rounded-full bg-[var(--color-steel-800)]">
            {events.length > 0 && (
              <>
                <div
                  className="bg-red-500 transition-all"
                  style={{ width: `${(metrics.criticalEvents / totalAlerts) * 100}%` }}
                  title={`Critical: ${metrics.criticalEvents}`}
                />
                <div
                  className="bg-orange-500 transition-all"
                  style={{ width: `${(metrics.highEvents / totalAlerts) * 100}%` }}
                  title={`High: ${metrics.highEvents}`}
                />
                <div
                  className="bg-amber-400 transition-all"
                  style={{ width: `${(metrics.warningEvents / totalAlerts) * 100}%` }}
                  title={`Warning: ${metrics.warningEvents}`}
                />
              </>
            )}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg border border-red-500/25 bg-red-500/10 p-3">
              <p className="text-[11px] font-medium text-red-300">Critical</p>
              <p className="mt-1 text-xl font-bold text-white tabular-nums">
                {metrics.criticalEvents}
              </p>
            </div>
            <div className="rounded-lg border border-orange-500/25 bg-orange-500/10 p-3">
              <p className="text-[11px] font-medium text-orange-300">High</p>
              <p className="mt-1 text-xl font-bold text-white tabular-nums">
                {metrics.highEvents}
              </p>
            </div>
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3">
              <p className="text-[11px] font-medium text-amber-200">Warning</p>
              <p className="mt-1 text-xl font-bold text-white tabular-nums">
                {metrics.warningEvents}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-3">
              <span className="text-zinc-400">Hazards / 1,000 items</span>
              <p className="mt-1 text-lg font-bold text-amber-300 tabular-nums">
                {metrics.hazardsPerThousandItems}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-3">
              <span className="text-zinc-400">Downtime Baseline Avoided</span>
              <p className="mt-1 text-lg font-bold text-emerald-300 tabular-nums">
                {metrics.totalEstimatedDowntimeAvoidedMin} min
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Interactive DuckDB-WASM SQL Query Runner */}
      <section className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-white">
              Live SQL Console{" "}
              <code className="rounded bg-[var(--color-steel-950)] px-1.5 py-0.5 font-mono text-xs text-amber-300">
                hazards
              </code>
            </h3>
            {PRESET_SQL_QUERIES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setSql(preset.sql);
                  void handleRunSql(preset.sql);
                }}
                className="rounded-md border border-[var(--color-steel-700)] bg-[var(--color-steel-950)] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-amber-500/40 hover:text-amber-200"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunSql()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/20 px-4 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/30 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Running DuckDB…" : "Run SQL"}
          </button>
        </div>

        <textarea
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          rows={7}
          spellCheck={false}
          className="mt-3 w-full rounded-lg border border-[var(--color-steel-700)] bg-[var(--color-steel-950)] p-3 font-mono text-xs text-sky-200 focus:border-amber-400 focus:outline-none"
        />

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {queryResult && (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-400">
              <span className="tabular-nums">
                {queryResult.rows.length} row(s) returned via{" "}
                <strong className="text-amber-300">DuckDB-WASM</strong>
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums text-emerald-400">
                <Clock className="h-3 w-3" />
                {queryResult.executionMs} ms
              </span>
            </div>

            {queryResult.rows.length === 0 ? (
              <p className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] px-4 py-6 text-center text-xs text-zinc-500">
                Query returned 0 rows. Capture a few hazards in Live Monitor and run again!
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--color-steel-800)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--color-steel-950)] text-zinc-400">
                    <tr>
                      {queryResult.columns.map((col) => (
                        <th key={col} className="px-3 py-2 font-mono font-medium">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-steel-800)]/60 bg-[var(--color-steel-900)]">
                    {queryResult.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[var(--color-steel-850)]">
                        {queryResult.columns.map((col) => (
                          <td
                            key={col}
                            className="px-3 py-2 font-mono text-zinc-200 tabular-nums"
                          >
                            {row[col] === null ? "NULL" : String(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {!queryResult && !error && (
          <div className="mt-3 flex items-center gap-2 text-[11px] text-zinc-500">
            <Download className="h-3.5 w-3.5" />
            <span>
              Click <strong>Run SQL</strong> or any preset button above to spin up DuckDB-WASM
              lazily in your browser.
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
