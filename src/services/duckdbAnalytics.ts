import type { HazardEvent } from "../types/hazard";

export interface SqlQueryResult {
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  executionMs: number;
  engine: "duckdb-wasm";
}

interface DuckDbConnection {
  query: (sql: string) => Promise<{
    schema: { fields: Array<{ name: string }> };
    toArray: () => Array<{ toJSON: () => Record<string, unknown> }>;
  }>;
  close: () => Promise<void>;
}

interface DuckDbInstance {
  connect: () => Promise<DuckDbConnection>;
  registerFileText: (name: string, text: string) => Promise<void>;
  terminate: () => Promise<void>;
}

function normalizeCell(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") {
    return value;
  }
  return String(value);
}

/**
 * Lazy-initialized in-browser DuckDB-WASM analytical engine.
 * Loads official jsDelivr WASM bundles so Cloudflare Pages stays lightweight.
 * All SQL queries run 100% client-side with zero backend database!
 */
class DuckDbAnalyticsService {
  private db: DuckDbInstance | null = null;
  private conn: DuckDbConnection | null = null;
  private worker: Worker | null = null;
  private initPromise: Promise<void> | null = null;
  private lastSyncedSignature = "";

  get isReady(): boolean {
    return this.conn !== null;
  }

  async init(): Promise<void> {
    if (this.conn) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const duckdb = await import("@duckdb/duckdb-wasm");
      const bundles = duckdb.getJsDelivrBundles();
      const bundle = await duckdb.selectBundle(bundles);

      const workerUrl = URL.createObjectURL(
        new Blob([`importScripts("${bundle.mainWorker}");`], { type: "text/javascript" }),
      );

      this.worker = new Worker(workerUrl);
      const logger = new duckdb.VoidLogger();
      const instance = new duckdb.AsyncDuckDB(logger, this.worker);
      await instance.instantiate(bundle.mainModule, bundle.pthreadWorker);
      URL.revokeObjectURL(workerUrl);

      this.db = instance as unknown as DuckDbInstance;
      this.conn = await this.db.connect();

      await this.conn.query(`
        CREATE TABLE IF NOT EXISTS hazards (
          event_id VARCHAR,
          timestamp_ms DOUBLE,
          hazard_class VARCHAR,
          severity VARCHAR,
          raw_label VARCHAR,
          confidence DOUBLE,
          risk_score DOUBLE,
          mapping_source VARCHAR,
          cost_avoided_usd DOUBLE,
          downtime_min DOUBLE,
          recommended_action VARCHAR,
          backend VARCHAR
        );
      `);
    })();

    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  async syncEvents(events: HazardEvent[]): Promise<void> {
    await this.init();
    if (!this.db || !this.conn) return;

    const sig = `${events.length}:${events[0]?.eventId ?? "empty"}:${events[events.length - 1]?.eventId ?? "empty"}`;
    if (sig === this.lastSyncedSignature) return;

    await this.conn.query("DELETE FROM hazards;");
    if (events.length > 0) {
      const payload = events.map((ev) => ({
        event_id: ev.eventId,
        timestamp_ms: ev.timestampMs,
        hazard_class: ev.hazardClass,
        severity: ev.severity,
        raw_label: ev.rawLabel,
        confidence: Number(ev.confidence.toFixed(4)),
        risk_score: ev.riskScore,
        mapping_source: ev.mappingSource,
        cost_avoided_usd: ev.estimatedCostAvoidedUsd,
        downtime_min: ev.estimatedDowntimeAvoidedMin,
        recommended_action: ev.recommendedAction,
        backend: ev.backend,
      }));
      await this.db.registerFileText("hazards.json", JSON.stringify(payload));
      await this.conn.query(
        "INSERT INTO hazards SELECT * FROM read_json_auto('hazards.json');",
      );
    }

    this.lastSyncedSignature = sig;
  }

  async query(sql: string, events: HazardEvent[]): Promise<SqlQueryResult> {
    await this.syncEvents(events);
    if (!this.conn) {
      throw new Error("DuckDB-WASM connection failed to initialize.");
    }

    const started = performance.now();
    const arrow = await this.conn.query(sql);
    const executionMs = Number((performance.now() - started).toFixed(2));

    const columns = arrow.schema.fields.map((f) => f.name);
    const rows = arrow.toArray().map((rowObj) => {
      const raw = rowObj.toJSON();
      const normalized: Record<string, string | number | boolean | null> = {};
      for (const col of columns) {
        normalized[col] = normalizeCell(raw[col]);
      }
      return normalized;
    });

    return {
      columns,
      rows,
      executionMs,
      engine: "duckdb-wasm",
    };
  }
}

export const duckDbAnalytics = new DuckDbAnalyticsService();

export const PRESET_SQL_QUERIES = [
  {
    id: "by-class",
    label: "Hazards by Class",
    sql: `SELECT
  hazard_class,
  severity,
  COUNT(*) AS alerts,
  ROUND(AVG(confidence) * 100, 1) AS avg_conf_pct,
  ROUND(AVG(risk_score), 1) AS avg_risk,
  CAST(SUM(cost_avoided_usd) AS INTEGER) AS est_cost_avoided_usd
FROM hazards
GROUP BY hazard_class, severity
ORDER BY alerts DESC, est_cost_avoided_usd DESC;`,
  },
  {
    id: "critical-only",
    label: "Critical Fire Risks",
    sql: `SELECT
  event_id,
  hazard_class,
  raw_label,
  ROUND(confidence * 100, 1) AS conf_pct,
  risk_score,
  mapping_source,
  recommended_action
FROM hazards
WHERE severity = 'critical'
ORDER BY timestamp_ms DESC
LIMIT 25;`,
  },
  {
    id: "by-backend",
    label: "Source & Backend Audit",
    sql: `SELECT
  backend,
  mapping_source,
  COUNT(*) AS event_count,
  ROUND(AVG(risk_score), 1) AS avg_risk,
  CAST(SUM(downtime_min) AS INTEGER) AS downtime_min_saved
FROM hazards
GROUP BY backend, mapping_source
ORDER BY event_count DESC;`,
  },
];

export function exportEventsToCsv(events: HazardEvent[]): string {
  const header = [
    "event_id",
    "iso_timestamp",
    "hazard_class",
    "severity",
    "raw_label",
    "confidence",
    "risk_score",
    "mapping_source",
    "estimated_cost_avoided_usd",
    "estimated_downtime_avoided_min",
    "recommended_action",
    "backend",
  ];
  const escape = (val: string | number) => {
    const s = String(val);
    return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = events.map((ev) =>
    [
      ev.eventId,
      new Date(ev.timestampMs).toISOString(),
      ev.hazardClass,
      ev.severity,
      ev.rawLabel,
      ev.confidence.toFixed(4),
      ev.riskScore,
      ev.mappingSource,
      ev.estimatedCostAvoidedUsd,
      ev.estimatedDowntimeAvoidedMin,
      ev.recommendedAction,
      ev.backend,
    ]
      .map(escape)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n");
}
