import { ShieldAlert, Volume2, VolumeX, Cpu, BarChart3, Gauge, Activity } from "lucide-react";
import type { BeltAction, InferenceBackend } from "../types/hazard";

export type ActiveTab = "monitor" | "analytics" | "benchmarks";

interface TopBarProps {
  facilityName: string;
  beltAction: BeltAction;
  backend: InferenceBackend;
  fps: number;
  isHalted: boolean;
  muted: boolean;
  onToggleMute: () => void;
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
}

const ACTION_BADGE: Record<BeltAction, { label: string; classes: string }> = {
  RUN: {
    label: "LINE NOMINAL",
    classes: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  MONITOR: {
    label: "MONITORING",
    classes: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  PAUSE_INSPECT: {
    label: "PAUSE & INSPECT",
    classes: "border-orange-500/50 bg-orange-500/20 text-orange-200",
  },
  EMERGENCY_STOP: {
    label: "EMERGENCY STOP",
    classes: "border-red-500/70 bg-red-500/25 text-red-200 animate-pulse",
  },
};

const BACKEND_LABEL: Record<InferenceBackend, string> = {
  demo: "DEMO SIM",
  webgpu: "WEBGPU",
  wasm: "WASM CPU",
};

const TABS: { id: ActiveTab; label: string; icon: typeof Activity }[] = [
  { id: "monitor", label: "Live Monitor", icon: Activity },
  { id: "analytics", label: "SQL Analytics", icon: BarChart3 },
  { id: "benchmarks", label: "ML Benchmarks", icon: Gauge },
];

export function TopBar({
  facilityName,
  beltAction,
  backend,
  fps,
  isHalted,
  muted,
  onToggleMute,
  activeTab,
  onChangeTab,
}: TopBarProps) {
  const effectiveAction: BeltAction = isHalted ? "EMERGENCY_STOP" : beltAction;
  const badge = ACTION_BADGE[effectiveAction];

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-steel-800)] bg-[var(--color-steel-950)]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">
                Pyro<span className="text-amber-400">Watch</span>
              </span>
              <span className="hidden rounded border border-[var(--color-steel-700)] bg-[var(--color-steel-900)] px-1.5 py-0.5 text-[10px] font-medium tracking-wider text-zinc-400 uppercase sm:inline">
                {facilityName}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              Li-ion Battery &amp; Tangler Early-Warning Engine
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1 rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-1">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-amber-500/20 text-amber-300 shadow-inner"
                    : "text-zinc-400 hover:bg-[var(--color-steel-800)] hover:text-zinc-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wider ${badge.classes}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {badge.label}
          </span>

          <span className="hidden items-center gap-1.5 rounded-full border border-[var(--color-steel-700)] bg-[var(--color-steel-900)] px-2.5 py-1 text-[11px] font-medium text-sky-300 tabular-nums md:inline-flex">
            <Cpu className="h-3 w-3" />
            {BACKEND_LABEL[backend]} · {fps > 0 && fps < 1 ? `${fps.toFixed(1)} FPS` : `${Math.round(fps)} FPS`}
          </span>

          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? "Unmute industrial alarm (M)" : "Mute industrial alarm (M)"}
            aria-label={muted ? "Unmute alarm" : "Mute alarm"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              muted
                ? "border-[var(--color-steel-700)] bg-[var(--color-steel-900)] text-zinc-500 hover:text-zinc-200"
                : "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
            }`}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
