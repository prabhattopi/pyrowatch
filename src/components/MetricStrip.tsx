import { Flame, Gauge, ShieldCheck, AlertTriangle } from "lucide-react";
import type { RiskAssessment, SessionMetrics } from "../types/hazard";

interface MetricStripProps {
  assessment: RiskAssessment;
  metrics: SessionMetrics;
}

function getScoreBarColor(score: number): string {
  if (score >= 75) return "bg-red-500";
  if (score >= 55) return "bg-orange-500";
  if (score >= 25) return "bg-amber-400";
  return "bg-emerald-500";
}

export function MetricStrip({ assessment, metrics }: MetricStripProps) {
  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-4">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Frame Risk Score</span>
          <Gauge className="h-4 w-4 text-amber-400" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl font-bold text-white">{assessment.frameScore}</span>
          <span className="text-xs text-zinc-500">/ 100</span>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-steel-800)]">
          <div
            className={`h-full transition-all duration-150 ${getScoreBarColor(assessment.frameScore)}`}
            style={{ width: `${assessment.frameScore}%` }}
          />
        </div>
      </div>

      <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-4">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Fire Hazard Index</span>
          <Flame className="h-4 w-4 text-red-400" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl font-bold text-white">{assessment.fireHazardIndex}</span>
          <span className="text-xs text-zinc-500">/ 100</span>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-steel-800)]">
          <div
            className={`h-full transition-all duration-150 ${getScoreBarColor(assessment.fireHazardIndex)}`}
            style={{ width: `${assessment.fireHazardIndex}%` }}
          />
        </div>
      </div>

      <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-4">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Contamination Rate</span>
          <AlertTriangle className="h-4 w-4 text-amber-400" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl font-bold text-white">{metrics.contaminationRatePct}%</span>
          <span className="text-xs text-zinc-500">{metrics.totalEvents} alerts</span>
        </div>
        <p className="mt-2 text-[11px] text-zinc-500 tabular-nums">
          {metrics.criticalEvents} critical · {metrics.highEvents} high · {metrics.warningEvents}{" "}
          warn
        </p>
      </div>

      <div className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-4">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Est. Risk Avoided*</span>
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl font-bold text-emerald-300">
            ${metrics.totalEstimatedCostAvoidedUsd.toLocaleString()}
          </span>
        </div>
        <p className="mt-2 text-[11px] text-zinc-500 tabular-nums">
          ~{metrics.totalEstimatedDowntimeAvoidedMin} min downtime baseline
        </p>
      </div>
    </section>
  );
}
