import { useRef, useState } from "react";
import {
  Upload,
  CheckCircle2,
  Cpu,
  Database,
  Layers,
  Info,
  Terminal,
} from "lucide-react";
import { HAZARD_TAXONOMY } from "../../domain";
import type { HazardClass, InferenceBackend } from "../../types/hazard";

interface ClassMetric {
  className: string;
  precision: number;
  recall: number;
  map50: number;
}

interface BenchmarkReport {
  modelName: string;
  dataset: string;
  imageSize: number;
  evaluationSeconds?: number;
  summary: {
    precision: number;
    recall: number;
    map50: number;
    map50_95: number;
  };
  perClass: ClassMetric[];
  note?: string;
}

interface BenchmarkTabProps {
  activeBackend: InferenceBackend;
  lastLatencyMs: number | null;
  liveFps: number;
}

const DATASET_SOURCES = [
  {
    name: "ZeroWaste",
    focus: "Industrial conveyor-belt clutter, deformable soft plastics & tanglers",
    role: "Primary conveyor domain",
  },
  {
    name: "WaRP (Waste Recycling Plant)",
    focus: "28 recyclable classes captured inside real sorting facilities",
    role: "Packaging & clean stream",
  },
  {
    name: "TACO",
    focus: "Real-world litter & packaging with COCO instance masks",
    role: "Background robustness",
  },
  {
    name: "Roboflow Li-ion / E-Waste",
    focus: "Pouch cells, vapes, powerbanks, aerosol cans & cables",
    role: "Critical fire hazards",
  },
];

const RUNTIME_COMPARISON = [
  {
    engine: "MediaPipe EfficientDet-Lite0 (Active Default)",
    format: "TFLite INT8 (~4.4 MB)",
    strength: "Real-time CPU/laptop tracking (no GPU needed)",
    mapping: "COCO-80 PROXY",
  },
  {
    engine: "Transformers.js v4 · YOLOS-Tiny / DETR",
    format: "ONNX q8 (25–45 MB)",
    strength: "High-accuracy static frame inspection & WebGPU",
    mapping: "COCO-80 PROXY",
  },
  {
    engine: "PyroWatch YOLO11n-ONNX (ml/ Colab Pipeline)",
    format: "ONNX opset 17 (640px)",
    strength: "Production custom MRF classes (batteries, vapes, film)",
    mapping: "DIRECT (6-class)",
  },
];

const TAXONOMY_ORDER: HazardClass[] = [
  "li_ion_battery",
  "pressurized_can",
  "e_waste_device",
  "tangler_film",
  "wet_contaminant",
  "recyclable_clean",
];

function pct(val: number): string {
  return `${(val * 100).toFixed(1)}%`;
}

export function BenchmarkTab({ activeBackend, lastLatencyMs, liveFps }: BenchmarkTabProps) {
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const crossOriginIsolated =
    typeof window !== "undefined" ? Boolean(window.crossOriginIsolated) : false;
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency ?? 0 : 0;

  const handleJsonUpload = (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BenchmarkReport;
        if (!parsed.summary || !Array.isArray(parsed.perClass)) {
          throw new Error("Missing `summary` or `perClass` fields from ml/evaluate.py output.");
        }
        setReport(parsed);
      } catch (err: unknown) {
        setUploadError(err instanceof Error ? err.message : "Invalid metrics.json file.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Live Browser Telemetry Row */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-4">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Cpu className="h-4 w-4 text-sky-400" />
            Active Runtime
          </div>
          <p className="mt-2 text-xl font-bold text-white uppercase">{activeBackend}</p>
          <p className="mt-1 text-[11px] text-zinc-500">
            {cores > 0 ? `${cores} logical CPU cores` : "Browser runtime"}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-4">
          <p className="text-xs text-zinc-400">Measured Inference Latency</p>
          <p className="mt-2 text-xl font-bold text-emerald-300 tabular-nums">
            {lastLatencyMs !== null ? `${lastLatencyMs} ms` : "Run Webcam/Upload"}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Real device measurement (no synthetic numbers)
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-4">
          <p className="text-xs text-zinc-400">Live Throughput</p>
          <p className="mt-2 text-xl font-bold text-white tabular-nums">
            {liveFps > 0 && liveFps < 1 ? liveFps.toFixed(1) : Math.round(liveFps)} FPS
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Current active feed rate</p>
        </div>

        <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-4">
          <p className="text-xs text-zinc-400">SharedArrayBuffer Isolation</p>
          <p
            className={`mt-2 flex items-center gap-1.5 text-xl font-bold ${
              crossOriginIsolated ? "text-emerald-300" : "text-amber-300"
            }`}
          >
            <CheckCircle2 className="h-5 w-5" />
            {crossOriginIsolated ? "ENABLED" : "LIMITED"}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Required for multi-threaded WASM &amp; DuckDB</p>
        </div>
      </section>

      {/* Colab Validation Report Importer (Zero Fake Metrics!) */}
      <section className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-steel-800)] pb-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Custom YOLO11n Validation Report{" "}
              <code className="rounded bg-[var(--color-steel-950)] px-1.5 py-0.5 font-mono text-xs text-sky-300">
                metrics.json
              </code>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Run <code className="text-sky-300">ml/train_pyrowatch_yolo.ipynb</code> on free Google
              Colab T4 GPU, then upload the exported <code className="text-zinc-200">metrics.json</code>{" "}
              to inspect real Precision, Recall &amp; mAP@50.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => handleJsonUpload(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload metrics.json
            </button>
          </div>
        </div>

        {uploadError && (
          <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {uploadError}
          </p>
        )}

        {report ? (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-3">
                <span className="text-[11px] text-zinc-400">Precision</span>
                <p className="mt-1 text-lg font-bold text-white tabular-nums">
                  {pct(report.summary.precision)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-3">
                <span className="text-[11px] text-zinc-400">Recall (Critical Safety)</span>
                <p className="mt-1 text-lg font-bold text-emerald-300 tabular-nums">
                  {pct(report.summary.recall)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-3">
                <span className="text-[11px] text-zinc-400">mAP@50</span>
                <p className="mt-1 text-lg font-bold text-amber-300 tabular-nums">
                  {pct(report.summary.map50)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-3">
                <span className="text-[11px] text-zinc-400">mAP@50-95</span>
                <p className="mt-1 text-lg font-bold text-sky-300 tabular-nums">
                  {pct(report.summary.map50_95)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-steel-800)] text-zinc-400">
                    <th className="py-2 pr-4 font-medium">Class</th>
                    <th className="py-2 pr-4 font-medium">Precision</th>
                    <th className="py-2 pr-4 font-medium">Recall</th>
                    <th className="py-2 font-medium">mAP@50</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-steel-800)]/60">
                  {report.perClass.map((row) => (
                    <tr key={row.className}>
                      <td className="py-2 pr-4 font-mono text-zinc-200">{row.className}</td>
                      <td className="py-2 pr-4 tabular-nums text-zinc-300">{pct(row.precision)}</td>
                      <td className="py-2 pr-4 tabular-nums text-emerald-300">{pct(row.recall)}</td>
                      <td className="py-2 tabular-nums text-amber-300">{pct(row.map50)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-amber-500/25 bg-amber-500/5 p-4 text-xs text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold">Honest Benchmarking Policy: No Fabricated Numbers</p>
              <p className="mt-1 text-amber-200/80">
                PyroWatch intentionally avoids hardcoded fake accuracy charts. Real browser latency
                is measured live above; upload the validation JSON from{" "}
                <code className="text-amber-100">python ml/evaluate.py</code> or the Colab notebook
                to populate mAP, Precision &amp; Recall bars here.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Architecture Comparison + Dataset Sources */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Layers className="h-4 w-4 text-amber-400" />
            Inference Runtime Matrix
          </div>
          <div className="mt-3 space-y-2.5">
            {RUNTIME_COMPARISON.map((row) => (
              <div
                key={row.engine}
                className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100">{row.engine}</span>
                  <span className="rounded border border-[var(--color-steel-700)] bg-[var(--color-steel-900)] px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                    {row.mapping}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">{row.strength}</p>
                <p className="mt-1 font-mono text-[10px] text-zinc-500">{row.format}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Database className="h-4 w-4 text-emerald-400" />
            Recommended Open-Source Training Datasets
          </div>
          <div className="mt-3 space-y-2.5">
            {DATASET_SOURCES.map((ds) => (
              <div
                key={ds.name}
                className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100">{ds.name}</span>
                  <span className="text-[10px] font-medium text-emerald-400">{ds.role}</span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">{ds.focus}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 6-Class Taxonomy Matrix */}
      <section className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            6-Class Hazard Taxonomy{" "}
            <span className="font-normal text-zinc-400">
              (<code className="text-zinc-300">ml/data_template.yaml</code> ↔{" "}
              <code className="text-zinc-300">hazardTaxonomy.ts</code>)
            </span>
          </h2>
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400">
            <Terminal className="h-3.5 w-3.5" />
            python ml/evaluate.py
          </span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-steel-800)] text-zinc-400">
                <th className="py-2 pr-4 font-medium">ID</th>
                <th className="py-2 pr-4 font-medium">YOLO Label</th>
                <th className="py-2 pr-4 font-medium">Severity</th>
                <th className="py-2 pr-4 font-medium">Base Risk</th>
                <th className="py-2 font-medium">Primary MRF Hazard Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-steel-800)]/60">
              {TAXONOMY_ORDER.map((cls, idx) => {
                const meta = HAZARD_TAXONOMY[cls];
                return (
                  <tr key={cls}>
                    <td className="py-2 pr-4 font-mono text-zinc-500">{idx}</td>
                    <td className="py-2 pr-4 font-mono text-zinc-200">{cls}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClasses}`}
                      >
                        {meta.severity}
                      </span>
                    </td>
                    <td className="py-2 pr-4 tabular-nums text-zinc-300">{meta.baseRiskWeight}</td>
                    <td className="py-2 text-zinc-400">{meta.rationale}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
