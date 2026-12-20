import { useEffect, useState } from "react";
import {
  X,
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  KeyRound,
} from "lucide-react";
import { getHazardMeta } from "../domain";
import { inspectHazardEvent, type DeepInspectResult } from "../services/deepInspector";
import type { HazardEvent } from "../types/hazard";

interface DeepInspectModalProps {
  event: HazardEvent;
  snapshotDataUrl: string | null;
  onClose: () => void;
}

const VERDICT_STYLE: Record<
  DeepInspectResult["verdict"],
  { label: string; classes: string }
> = {
  CONFIRMED_HAZARD: {
    label: "CONFIRMED HAZARD",
    classes: "border-red-500/50 bg-red-500/15 text-red-200",
  },
  NEEDS_MANUAL_CHECK: {
    label: "MANUAL CHECK REQUIRED",
    classes: "border-amber-500/50 bg-amber-500/15 text-amber-200",
  },
  LOW_RISK_MONITOR: {
    label: "LOW-RISK MONITOR",
    classes: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
  },
};

export function DeepInspectModal({ event, snapshotDataUrl, onClose }: DeepInspectModalProps) {
  const meta = getHazardMeta(event.hazardClass);
  const [apiKey, setApiKey] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<DeepInspectResult | null>(null);

  const runInspection = async (keyOverride?: string) => {
    setLoading(true);
    try {
      const out = await inspectHazardEvent(event, snapshotDataUrl, keyOverride);
      setResult(out);
    } catch {
      const fallback = await inspectHazardEvent(event, snapshotDataUrl, "");
      setResult(fallback);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runInspection();
  }, [event.eventId]);

  const verdictUi = result ? VERDICT_STYLE[result.verdict] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Deep Hazard Inspection"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--color-steel-700)] bg-[var(--color-steel-900)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-steel-800)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Hybrid Deep Inspect</h2>
              <p className="text-[11px] text-zinc-400">
                {meta.displayName} · {event.rawLabel} · {Math.round(event.confidence * 100)}% conf
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspection modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-[var(--color-steel-800)] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Captured Frame Preview */}
          {snapshotDataUrl && (
            <div className="overflow-hidden rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-950)]">
              <img
                src={snapshotDataUrl}
                alt="Captured hazard inspection snapshot"
                className="max-h-48 w-full object-cover"
              />
            </div>
          )}

          {/* Analysis Output */}
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              Analyzing hazard risk &amp; safety protocol…
            </div>
          ) : (
            result &&
            verdictUi && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wider ${verdictUi.classes}`}
                  >
                    {result.verdict === "CONFIRMED_HAZARD" ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : result.verdict === "NEEDS_MANUAL_CHECK" ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {verdictUi.label}
                  </span>
                  <span className="rounded border border-[var(--color-steel-700)] bg-[var(--color-steel-950)] px-2 py-0.5 font-mono text-[10px] text-sky-300 uppercase">
                    Source: {result.source}
                  </span>
                </div>

                <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-4">
                  <p className="text-sm font-semibold text-white">{result.summary}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{result.reasoning}</p>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-semibold tracking-wider text-zinc-300 uppercase">
                    Recommended Operator Checklist
                  </h3>
                  <ul className="space-y-1.5">
                    {result.checklist.map((step, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)]/70 px-3 py-2 text-xs text-zinc-300"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )
          )}

          {/* Optional Gemini Flash Key Override */}
          <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-950)]/60 p-3.5">
            <button
              type="button"
              onClick={() => setShowKeyInput((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-medium text-sky-300"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" />
                Upgrade with Optional Gemini Flash API Key (Free Tier)
              </span>
              <span className="text-[10px] text-zinc-500">{showKeyInput ? "Hide" : "Configure"}</span>
            </button>
            {showKeyInput && (
              <div className="mt-2.5 flex gap-2">
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIza... (kept in browser memory only)"
                  className="flex-1 rounded-lg border border-[var(--color-steel-700)] bg-[var(--color-steel-900)] px-3 py-1.5 text-xs text-zinc-200 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!apiKey.trim() || loading}
                  onClick={() => void runInspection(apiKey)}
                  className="rounded-lg border border-sky-500/50 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 disabled:opacity-40"
                >
                  Verify
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
