import { getHazardMeta } from "../domain";
import type { MappedDetection } from "../types/hazard";

interface DetectionOverlayProps {
  detections: MappedDetection[];
}

/**
 * Resolution-independent bounding-box overlay using normalized [0..1] coordinates.
 * Corner reticle brackets keep dense conveyor feeds readable under dark lighting.
 */
export function DetectionOverlay({ detections }: DetectionOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {detections.map((det) => {
        const meta = getHazardMeta(det.hazardClass);
        const left = `${det.box.xmin * 100}%`;
        const top = `${det.box.ymin * 100}%`;
        const width = `${Math.max(0.01, det.box.xmax - det.box.xmin) * 100}%`;
        const height = `${Math.max(0.01, det.box.ymax - det.box.ymin) * 100}%`;
        const isCritical = det.severity === "critical";
        const labelTop = det.box.ymin < 0.08 ? "top-1" : "-top-6";

        return (
          <div
            key={det.id}
            style={{
              left,
              top,
              width,
              height,
              borderColor: meta.colorHex,
              boxShadow: isCritical ? `0 0 18px ${meta.colorHex}55` : undefined,
            }}
            className={`absolute border transition-all duration-75 ${
              isCritical ? "bg-red-500/10" : "bg-transparent"
            }`}
          >
            {/* Corner reticles */}
            <span
              style={{ borderColor: meta.colorHex }}
              className="absolute -top-0.5 -left-0.5 h-2.5 w-2.5 border-t-2 border-l-2"
            />
            <span
              style={{ borderColor: meta.colorHex }}
              className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 border-t-2 border-r-2"
            />
            <span
              style={{ borderColor: meta.colorHex }}
              className="absolute -bottom-0.5 -left-0.5 h-2.5 w-2.5 border-b-2 border-l-2"
            />
            <span
              style={{ borderColor: meta.colorHex }}
              className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 border-r-2 border-b-2"
            />

            <div
              style={{ backgroundColor: meta.colorHex }}
              className={`absolute left-0 ${labelTop} flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide whitespace-nowrap text-zinc-950 shadow`}
            >
              <span>{meta.shortLabel}</span>
              <span className="tabular-nums opacity-85">{Math.round(det.confidence * 100)}%</span>
              {det.mappingSource === "proxy" && (
                <span className="rounded bg-black/25 px-1 text-[8px] font-semibold uppercase">
                  proxy
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
