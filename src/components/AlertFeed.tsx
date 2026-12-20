import { useState } from "react";
import { ShieldAlert, Sparkles, Clock, Trash2 } from "lucide-react";
import { getHazardMeta } from "../domain";
import type { HazardEvent, SeverityLevel } from "../types/hazard";

interface AlertFeedProps {
  events: HazardEvent[];
  onClear: () => void;
  onInspectEvent: (event: HazardEvent) => void;
}

type FilterValue = "all" | Exclude<SeverityLevel, "safe">;

function formatClock(timestampMs: number): string {
  return new Date(timestampMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function AlertFeed({ events, onClear, onInspectEvent }: AlertFeedProps) {
  const [filter, setFilter] = useState<FilterValue>("all");

  const filtered =
    filter === "all" ? events : events.filter((ev) => ev.severity === filter);

  return (
    <aside className="flex h-[560px] flex-col rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)]">
      <div className="flex items-center justify-between border-b border-[var(--color-steel-800)] px-4 py-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-zinc-100">Deduplicated Hazard Feed</h2>
          <span className="rounded-full bg-[var(--color-steel-800)] px-2 py-0.5 text-[10px] font-semibold text-zinc-300 tabular-nums">
            {events.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClear}
          disabled={events.length === 0}
          title="Clear alert history"
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-[var(--color-steel-800)] hover:text-zinc-200 disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear
        </button>
      </div>

      <div className="flex items-center gap-1 border-b border-[var(--color-steel-800)] px-3 py-2">
        {(["all", "critical", "high", "warning"] as const).map((level) => (
          <button
            key={level}
            type="button"
            onClick={() => setFilter(level)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition ${
              filter === level
                ? "bg-[var(--color-steel-700)] text-white"
                : "text-zinc-400 hover:bg-[var(--color-steel-800)] hover:text-zinc-200"
            }`}
          >
            {level}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {filtered.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-xs text-zinc-500">
            <ShieldAlert className="h-7 w-7 opacity-30" />
            <p>No {filter === "all" ? "hazard" : filter} events logged yet.</p>
            <p className="text-[11px] text-zinc-600">
              Use the demo belt hazard injectors or webcam feed to trigger live alerts.
            </p>
          </div>
        ) : (
          filtered.map((ev) => {
            const meta = getHazardMeta(ev.hazardClass);
            return (
              <article
                key={ev.eventId}
                className="rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)]/75 p-3 transition hover:border-[var(--color-steel-700)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${meta.badgeClasses}`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="text-xs font-semibold text-zinc-100">
                        {meta.displayName}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400 tabular-nums">
                      <Clock className="h-3 w-3" />
                      {formatClock(ev.timestampMs)} · {Math.round(ev.confidence * 100)}% conf · risk{" "}
                      <strong className="text-zinc-200">{ev.riskScore}</strong>
                      {ev.mappingSource === "proxy" && (
                        <span className="rounded bg-sky-500/15 px-1 text-[9px] text-sky-300 uppercase">
                          proxy
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-emerald-400 tabular-nums">
                    +${ev.estimatedCostAvoidedUsd.toLocaleString()}
                  </span>
                </div>

                <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
                  {meta.operatorAction}
                </p>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] tracking-wide text-zinc-500 uppercase">
                    label: {ev.rawLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => onInspectEvent(ev)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--color-steel-700)] bg-[var(--color-steel-900)] px-2 py-1 text-[10px] font-medium text-sky-300 transition hover:border-sky-500/40 hover:bg-sky-500/10"
                  >
                    <Sparkles className="h-3 w-3" />
                    Deep Inspect
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}
