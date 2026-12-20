import type { RawModelDetection } from "../../types/hazard";

export type DemoItemKind =
  | "cardboard"
  | "bottle"
  | "soda_can"
  | "li_ion_pouch"
  | "vape_stick"
  | "powerbank"
  | "aerosol_can"
  | "plastic_bag"
  | "cable_coil"
  | "pizza_greasy";

export interface BeltItem {
  id: number;
  kind: DemoItemKind;
  label: string;
  confidence: number;
  /** Normalized center X (0..1, wraps/removes past right edge) */
  x: number;
  /** Normalized center Y within belt surface (0.20..0.80) */
  y: number;
  width: number;
  height: number;
  angle: number;
  counted: boolean;
}

const ITEM_SPECS: Record<
  DemoItemKind,
  { label: string; width: number; height: number; baseConf: number }
> = {
  cardboard: { label: "recyclable_clean", width: 0.115, height: 0.175, baseConf: 0.94 },
  bottle: { label: "bottle", width: 0.058, height: 0.155, baseConf: 0.92 },
  soda_can: { label: "recyclable_clean", width: 0.052, height: 0.105, baseConf: 0.93 },
  li_ion_pouch: { label: "li_ion_battery", width: 0.09, height: 0.13, baseConf: 0.94 },
  vape_stick: { label: "vape", width: 0.036, height: 0.135, baseConf: 0.89 },
  powerbank: { label: "powerbank", width: 0.088, height: 0.145, baseConf: 0.91 },
  aerosol_can: { label: "aerosol can", width: 0.052, height: 0.155, baseConf: 0.92 },
  plastic_bag: { label: "plastic bag", width: 0.125, height: 0.16, baseConf: 0.86 },
  cable_coil: { label: "cable", width: 0.095, height: 0.14, baseConf: 0.84 },
  pizza_greasy: { label: "wet_contaminant", width: 0.115, height: 0.145, baseConf: 0.88 },
};

const WEIGHTED_POOL: DemoItemKind[] = [
  "cardboard",
  "cardboard",
  "bottle",
  "bottle",
  "bottle",
  "soda_can",
  "soda_can",
  "plastic_bag",
  "pizza_greasy",
  "cable_coil",
  "vape_stick",
  "li_ion_pouch",
  "aerosol_can",
  "powerbank",
];

let nextItemId = 1;

export function spawnBeltItem(kind?: DemoItemKind, startX = -0.1): BeltItem {
  const chosen =
    kind ?? WEIGHTED_POOL[Math.floor(Math.random() * WEIGHTED_POOL.length)] ?? "bottle";
  const spec = ITEM_SPECS[chosen];
  const jitter = (Math.random() - 0.5) * 0.07;

  return {
    id: nextItemId++,
    kind: chosen,
    label: spec.label,
    confidence: Math.min(0.99, Math.max(0.76, spec.baseConf + jitter)),
    x: startX,
    y: 0.24 + Math.random() * 0.52,
    width: spec.width,
    height: spec.height,
    angle: (Math.random() - 0.5) * 0.55,
    counted: false,
  };
}

export function createInitialBeltItems(): BeltItem[] {
  return [
    spawnBeltItem("bottle", 0.22),
    spawnBeltItem("cardboard", 0.44),
    spawnBeltItem("plastic_bag", 0.66),
    spawnBeltItem("soda_can", 0.85),
  ];
}

export function getDemoDetections(items: BeltItem[], minConfidence: number): RawModelDetection[] {
  const detections: RawModelDetection[] = [];
  for (const item of items) {
    if (item.confidence < minConfidence) continue;
    // Only emit detections inside the active optical scan zone (visible belt)
    if (item.x < 0.04 || item.x > 0.96) continue;
    const halfW = item.width / 2;
    const halfH = item.height / 2;
    detections.push({
      trackId: `belt-item-${item.id}`,
      label: item.label,
      score: item.confidence,
      box: {
        xmin: Math.max(0, item.x - halfW),
        ymin: Math.max(0, item.y - halfH),
        xmax: Math.min(1, item.x + halfW),
        ymax: Math.min(1, item.y + halfH),
      },
    });
  }
  return detections;
}

function drawItemShape(ctx: CanvasRenderingContext2D, item: BeltItem, w: number, h: number): void {
  const cx = item.x * w;
  const cy = item.y * h;
  const iw = item.width * w;
  const ih = item.height * h;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(item.angle);

  // Drop shadow on rubber belt
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 6;

  switch (item.kind) {
    case "cardboard": {
      ctx.fillStyle = "#9d7651";
      ctx.fillRect(-iw / 2, -ih / 2, iw, ih);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#6c4e32";
      ctx.lineWidth = 2;
      ctx.strokeRect(-iw / 2, -ih / 2, iw, ih);
      // Packing tape stripe
      ctx.fillStyle = "#c9a87a";
      ctx.fillRect(-iw / 2, -ih * 0.1, iw, ih * 0.2);
      break;
    }
    case "bottle": {
      ctx.fillStyle = "rgba(125, 211, 252, 0.55)";
      ctx.beginPath();
      ctx.roundRect(-iw / 2, -ih * 0.36, iw, ih * 0.86, 8);
      ctx.fill();
      ctx.strokeStyle = "rgba(224, 242, 254, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Label wrap & cap
      ctx.fillStyle = "#0284c7";
      ctx.fillRect(-iw * 0.48, -ih * 0.04, iw * 0.96, ih * 0.24);
      ctx.fillStyle = "#0ea5e9";
      ctx.fillRect(-iw * 0.26, -ih * 0.5, iw * 0.52, ih * 0.15);
      break;
    }
    case "soda_can": {
      const grad = ctx.createLinearGradient(-iw / 2, 0, iw / 2, 0);
      grad.addColorStop(0, "#94a3b8");
      grad.addColorStop(0.45, "#e2e8f0");
      grad.addColorStop(1, "#64748b");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-iw / 2, -ih / 2, iw, ih, 6);
      ctx.fill();
      ctx.fillStyle = "#0f766e";
      ctx.fillRect(-iw * 0.48, -ih * 0.18, iw * 0.96, ih * 0.34);
      break;
    }
    case "li_ion_pouch": {
      // Swollen silver-foil Li-ion pouch cell with copper/gold tabs & warning glyph
      const foil = ctx.createLinearGradient(-iw / 2, -ih / 2, iw / 2, ih / 2);
      foil.addColorStop(0, "#cbd5e1");
      foil.addColorStop(0.4, "#f1f5f9");
      foil.addColorStop(1, "#64748b");
      ctx.fillStyle = foil;
      ctx.beginPath();
      ctx.roundRect(-iw / 2, -ih * 0.38, iw, ih * 0.84, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2;
      ctx.stroke();
      // Battery tabs
      ctx.fillStyle = "#d97706";
      ctx.fillRect(-iw * 0.3, -ih * 0.5, iw * 0.16, ih * 0.14);
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(iw * 0.14, -ih * 0.5, iw * 0.16, ih * 0.14);
      // Warning band
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(-iw * 0.34, -ih * 0.08, iw * 0.68, ih * 0.24);
      ctx.fillStyle = "#fef2f2";
      ctx.font = `bold ${Math.max(8, Math.round(ih * 0.16))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Li+", 0, ih * 0.04);
      break;
    }
    case "vape_stick": {
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.roundRect(-iw / 2, -ih / 2, iw, ih, 8);
      ctx.fill();
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(-iw / 2, -ih * 0.18, iw, ih * 0.52);
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(0, ih * 0.38, Math.max(2, iw * 0.16), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "powerbank": {
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.roundRect(-iw / 2, -ih / 2, iw, ih, 9);
      ctx.fill();
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // LED charge bar
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i < 3 ? "#22c55e" : "#475569";
        ctx.fillRect(-iw * 0.3 + i * (iw * 0.16), -ih * 0.32, iw * 0.1, ih * 0.07);
      }
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(-iw * 0.18, ih * 0.22, iw * 0.36, ih * 0.1);
      break;
    }
    case "aerosol_can": {
      const grad = ctx.createLinearGradient(-iw / 2, 0, iw / 2, 0);
      grad.addColorStop(0, "#7f1d1d");
      grad.addColorStop(0.5, "#ef4444");
      grad.addColorStop(1, "#7f1d1d");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-iw / 2, -ih * 0.34, iw, ih * 0.84, 5);
      ctx.fill();
      // Nozzle cap
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(-iw * 0.32, -ih * 0.5, iw * 0.64, ih * 0.18);
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(-iw * 0.45, -ih * 0.08, iw * 0.9, ih * 0.18);
      break;
    }
    case "plastic_bag": {
      ctx.fillStyle = "rgba(241, 245, 249, 0.36)";
      ctx.strokeStyle = "rgba(251, 191, 36, 0.72)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-iw * 0.45, -ih * 0.25);
      ctx.bezierCurveTo(-iw * 0.2, -ih * 0.55, iw * 0.35, -ih * 0.48, iw * 0.46, -ih * 0.1);
      ctx.bezierCurveTo(iw * 0.52, ih * 0.28, iw * 0.12, ih * 0.52, -iw * 0.28, ih * 0.42);
      ctx.bezierCurveTo(-iw * 0.56, ih * 0.32, -iw * 0.52, 0, -iw * 0.45, -ih * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "cable_coil": {
      ctx.shadowBlur = 4;
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3.2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(
          (i - 1) * iw * 0.1,
          (i - 1) * ih * 0.06,
          iw * 0.36,
          ih * 0.28,
          i * 0.45,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      break;
    }
    case "pizza_greasy": {
      ctx.fillStyle = "#b58b60";
      ctx.fillRect(-iw / 2, -ih / 2, iw, ih);
      ctx.fillStyle = "rgba(113, 63, 18, 0.58)";
      ctx.beginPath();
      ctx.ellipse(-iw * 0.08, ih * 0.05, iw * 0.28, ih * 0.25, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(234, 179, 8, 0.4)";
      ctx.beginPath();
      ctx.arc(iw * 0.14, -ih * 0.12, iw * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

export function renderDemoBelt(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  offsetPx: number,
  items: BeltItem[],
  paused: boolean,
): void {
  // Background industrial hall frame
  ctx.fillStyle = "#0b0e14";
  ctx.fillRect(0, 0, width, height);

  const railHeight = Math.round(height * 0.1);

  // Conveyor rubber surface
  const beltGrad = ctx.createLinearGradient(0, railHeight, 0, height - railHeight);
  beltGrad.addColorStop(0, "#171c24");
  beltGrad.addColorStop(0.5, "#1f2631");
  beltGrad.addColorStop(1, "#141820");
  ctx.fillStyle = beltGrad;
  ctx.fillRect(0, railHeight, width, height - railHeight * 2);

  // Moving rubber chevron ribs
  const spacing = 64;
  const shift = ((offsetPx % spacing) + spacing) % spacing;
  ctx.strokeStyle = "rgba(148, 163, 184, 0.11)";
  ctx.lineWidth = 4;
  for (let x = -spacing; x < width + spacing; x += spacing) {
    const px = x + shift;
    ctx.beginPath();
    ctx.moveTo(px - 22, railHeight + 4);
    ctx.lineTo(px + 22, height / 2);
    ctx.lineTo(px - 22, height - railHeight - 4);
    ctx.stroke();
  }

  // Steel guide rails with yellow/black safety stripes
  const drawRail = (y: number) => {
    ctx.fillStyle = "#262f3f";
    ctx.fillRect(0, y, width, railHeight);
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, y === 0 ? railHeight - 4 : y, width, 4);
  };
  drawRail(0);
  drawRail(height - railHeight);

  // Subtle camera zone guide lines
  ctx.strokeStyle = paused ? "rgba(239, 68, 68, 0.25)" : "rgba(56, 189, 248, 0.16)";
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width * 0.04, railHeight);
  ctx.lineTo(width * 0.04, height - railHeight);
  ctx.moveTo(width * 0.96, railHeight);
  ctx.lineTo(width * 0.96, height - railHeight);
  ctx.stroke();
  ctx.setLineDash([]);

  // Render moving items on belt
  for (const item of items) {
    drawItemShape(ctx, item, width, height);
  }

  // Optical scanner bar sweeping gently across center
  const scanX = width * 0.52;
  const beamGrad = ctx.createLinearGradient(scanX - 36, 0, scanX + 36, 0);
  const beamRgb = paused ? "239, 68, 68" : "245, 158, 11";
  beamGrad.addColorStop(0, `rgba(${beamRgb}, 0)`);
  beamGrad.addColorStop(0.5, `rgba(${beamRgb}, 0.22)`);
  beamGrad.addColorStop(1, `rgba(${beamRgb}, 0)`);
  ctx.fillStyle = beamGrad;
  ctx.fillRect(scanX - 36, railHeight, 72, height - railHeight * 2);

  // Overhead rail HUD label
  ctx.fillStyle = "rgba(226, 232, 240, 0.58)";
  ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("CAM-01 · OVERHEAD INTAKE CONVEYOR · SIMULATED MRF FEED", 16, Math.max(18, railHeight * 0.6));
  ctx.fillText(
    paused ? "BELT STATE: HALTED / E-STOP" : "BELT SPEED: NOMINAL FLOW →",
    width - 230,
    Math.max(18, railHeight * 0.6),
  );
}
