import { Cpu, Download, Loader2, CheckCircle2, AlertCircle, ScanLine } from "lucide-react";
import {
  EDGE_MODEL_OPTIONS,
  type BackendPreference,
  type EdgeEngineState,
  type EdgeModelId,
} from "../services/edgeVision";
import type { InferenceBackend } from "../types/hazard";

interface EdgeModelBarProps {
  modelId: EdgeModelId;
  onChangeModel: (id: EdgeModelId) => void;
  backendPref: BackendPreference;
  onChangeBackendPref: (pref: BackendPreference) => void;
  engineState: EdgeEngineState;
  backend: Exclude<InferenceBackend, "demo">;
  progressPct: number;
  progressText: string;
  errorText: string | null;
  lastLatencyMs: number | null;
  autoScan: boolean;
  onToggleAutoScan: () => void;
  onLoadModel: () => void;
  onScanNow: () => void;
  canScanNow: boolean;
}

export function EdgeModelBar({
  modelId,
  onChangeModel,
  backendPref,
  onChangeBackendPref,
  engineState,
  backend,
  progressPct,
  progressText,
  errorText,
  lastLatencyMs,
  autoScan,
  onToggleAutoScan,
  onLoadModel,
  onScanNow,
  canScanNow,
}: EdgeModelBarProps) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
            <Cpu className="h-4 w-4" />
            <span>In-Browser Edge AI</span>
          </div>

          <select
            value={modelId}
            disabled={engineState === "loading"}
            onChange={(e) => onChangeModel(e.target.value as EdgeModelId)}
            aria-label="Select browser detection model"
            className="rounded-lg border border-[var(--color-steel-700)] bg-[var(--color-steel-950)] px-2.5 py-1 text-xs text-zinc-200 focus:border-sky-500 focus:outline-none disabled:opacity-50"
          >
            {EDGE_MODEL_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label} · {opt.sizeNote}
              </option>
            ))}
          </select>

          <select
            value={backendPref}
            disabled={engineState === "loading"}
            onChange={(e) => onChangeBackendPref(e.target.value as BackendPreference)}
            aria-label="Select execution backend"
            className="rounded-lg border border-[var(--color-steel-700)] bg-[var(--color-steel-950)] px-2.5 py-1 text-xs text-zinc-200 focus:border-sky-500 focus:outline-none disabled:opacity-50"
          >
            <option value="wasm">WASM CPU (Fast on laptops)</option>
            <option value="webgpu">WebGPU (Dedicated GPU)</option>
            <option value="auto">Auto Detect</option>
          </select>

          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-sky-300 uppercase">
            {backend === "webgpu" ? "Active: WebGPU" : "Active: WASM"}
          </span>

          {engineState === "ready" && lastLatencyMs !== null && (
            <span className="text-[11px] text-zinc-400 tabular-nums">
              Last inference: <strong className="text-emerald-300">{lastLatencyMs} ms</strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {engineState !== "ready" ? (
            <button
              type="button"
              disabled={engineState === "loading"}
              onClick={onLoadModel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/30 disabled:opacity-60"
            >
              {engineState === "loading" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading… {progressPct}%
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Load Edge AI Model
                </>
              )}
            </button>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Ready
              </span>
              <button
                type="button"
                disabled={!canScanNow}
                onClick={onScanNow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-steel-700)] bg-[var(--color-steel-950)] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-[var(--color-steel-800)] disabled:opacity-40"
              >
                <ScanLine className="h-3.5 w-3.5 text-amber-400" />
                Scan Frame
              </button>
              <button
                type="button"
                onClick={onToggleAutoScan}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  autoScan
                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                    : "border-[var(--color-steel-700)] bg-[var(--color-steel-950)] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Auto-Scan: {autoScan ? "ON" : "OFF"}
              </button>
            </>
          )}
        </div>
      </div>

      {engineState === "loading" && (
        <div className="flex flex-col gap-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-steel-800)]">
            <div
              className="h-full bg-sky-400 transition-all duration-150"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-zinc-400">{progressText}</p>
        </div>
      )}

      {engineState === "error" && errorText && (
        <div className="flex items-center gap-2 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}

      <p className="text-[11px] text-zinc-500">
        Dual-runtime local AI: <code className="text-zinc-300">MediaPipe EfficientDet-Lite0</code>{" "}
        (15–35 FPS real-time CPU) + <code className="text-zinc-300">Transformers.js v4</code>{" "}
        (static accuracy). Zero frames leave your device; COCO-80 mappings are tagged{" "}
        <strong className="text-sky-300">PROXY</strong>.
      </p>
    </div>
  );
}
