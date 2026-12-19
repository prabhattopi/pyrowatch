import { ShieldAlert, Cpu, Database, Activity } from "lucide-react";

const STATUS_PILLS = [
  { label: "Phase 1", value: "Foundation Ready", icon: Activity },
  { label: "Edge Engine", value: "Phase 4 (WebGPU)", icon: Cpu },
  { label: "SQL Analytics", value: "Phase 6 (DuckDB-WASM)", icon: Database },
];

export default function App() {
  return (
    <main className="min-h-screen bg-[var(--color-steel-950)] text-zinc-100">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-16">
        <header className="flex flex-col gap-4 border-b border-[var(--color-steel-800)] pb-8">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium tracking-wide text-amber-300 uppercase">
            <ShieldAlert className="h-3.5 w-3.5" />
            Arbiter Hacks V1 · Rethinking Waste
          </div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Pyro<span className="text-amber-400">Watch</span>
          </h1>
          <p className="max-w-2xl text-base text-zinc-400 sm:text-lg">
            Real-time, privacy-first Edge-AI early-warning engine for detecting hidden{" "}
            <strong className="text-zinc-200">lithium-ion batteries</strong>,{" "}
            <strong className="text-zinc-200">e-waste hazards</strong>, and{" "}
            <strong className="text-zinc-200">machinery tanglers</strong> on single-stream recycling
            intake lines.
          </p>
        </header>

        <section className="grid gap-4 sm:grid-cols-3">
          {STATUS_PILLS.map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] p-5"
            >
              <div className="flex items-center gap-2 text-xs font-medium tracking-wider text-zinc-400 uppercase">
                <Icon className="h-4 w-4 text-amber-400" />
                {label}
              </div>
              <p className="mt-2 text-lg font-semibold text-zinc-100">{value}</p>
            </div>
          ))}
        </section>

        <footer className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-5 py-4 text-sm text-emerald-300">
          Phase 1 scaffold is live. Verify typecheck, lint, test, and build — then commit and move
          to Phase 2 (Hazard Domain Model &amp; Risk Engine).
        </footer>
      </div>
    </main>
  );
}
