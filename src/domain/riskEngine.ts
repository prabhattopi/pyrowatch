import type {
  BeltAction,
  BoundingBox,
  FacilityConfig,
  HazardClass,
  HazardEvent,
  MappedDetection,
  RawModelDetection,
  RiskAssessment,
  SessionMetrics,
  SeverityLevel,
} from "../types/hazard";
import {
  HAZARD_TAXONOMY,
  SEVERITY_RANK,
  isHazardClass,
  isIgnoredSceneLabel,
  mapRawLabelToHazard,
} from "./hazardTaxonomy";

export const DEFAULT_FACILITY_CONFIG: FacilityConfig = {
  facilityName: "MRF Intake Line #01",
  downtimeCostPerMinUsd: 185,
  monitorThreshold: 25,
  pauseThreshold: 55,
  emergencyStopThreshold: 75,
  dedupCooldownMs: 4500,
  dedupIouThreshold: 0.35,
};

const SEVERITY_MULTIPLIER: Record<SeverityLevel, number> = {
  safe: 0,
  warning: 0.85,
  high: 1.05,
  critical: 1.25,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function computeBoxArea(box: BoundingBox): number {
  const width = Math.max(0, clamp(box.xmax, 0, 1) - clamp(box.xmin, 0, 1));
  const height = Math.max(0, clamp(box.ymax, 0, 1) - clamp(box.ymin, 0, 1));
  return width * height;
}

/**
 * Computes a bounded [0, 100] risk contribution for a single detected item.
 * Larger objects carry slightly higher impact weight because larger batteries
 * (e.g., laptop packs) or big plastic films cause bigger fires or faster jams.
 */
export function computeDetectionRisk(
  hazardClass: HazardClass,
  confidence: number,
  box: BoundingBox,
): number {
  const meta = HAZARD_TAXONOMY[hazardClass];
  if (meta.baseRiskWeight <= 0) return 0;

  const safeConfidence = clamp(confidence, 0, 1);
  const area = computeBoxArea(box);
  // Area factor scales smoothly between 0.90 (small vape cell) and 1.20 (large pack/film)
  const areaFactor = 0.9 + Math.min(area * 1.5, 0.3);
  const raw = meta.baseRiskWeight * safeConfidence * areaFactor * SEVERITY_MULTIPLIER[meta.severity];

  return Math.round(clamp(raw, 0, 100));
}

export function mapDetectionsToHazards(
  detections: RawModelDetection[],
  idPrefix = "det",
): MappedDetection[] {
  return detections
    .filter((det) => !isIgnoredSceneLabel(det.label))
    .map((det, idx) => {
      const mapped = mapRawLabelToHazard(det.label);
      const meta = HAZARD_TAXONOMY[mapped.hazardClass];
      const riskContribution = computeDetectionRisk(mapped.hazardClass, det.score, det.box);

      return {
        id: `${idPrefix}-${idx}`,
        trackId: det.trackId,
        rawLabel: det.label,
        hazardClass: mapped.hazardClass,
        severity: meta.severity,
        confidence: clamp(det.score, 0, 1),
        box: {
          xmin: clamp(det.box.xmin, 0, 1),
          ymin: clamp(det.box.ymin, 0, 1),
          xmax: clamp(det.box.xmax, 0, 1),
          ymax: clamp(det.box.ymax, 0, 1),
        },
        mappingSource: mapped.mappingSource,
        riskContribution,
        note: mapped.note,
      };
    });
}

export function emptyClassCounts(): Record<HazardClass, number> {
  return {
    li_ion_battery: 0,
    pressurized_can: 0,
    e_waste_device: 0,
    tangler_film: 0,
    wet_contaminant: 0,
    recyclable_clean: 0,
  };
}

export function resolveBeltAction(
  frameScore: number,
  maxSeverity: SeverityLevel,
  config: FacilityConfig = DEFAULT_FACILITY_CONFIG,
): BeltAction {
  if (frameScore >= config.emergencyStopThreshold || (maxSeverity === "critical" && frameScore >= 60)) {
    return "EMERGENCY_STOP";
  }
  if (frameScore >= config.pauseThreshold || maxSeverity === "high") {
    return "PAUSE_INSPECT";
  }
  if (frameScore >= config.monitorThreshold || maxSeverity === "warning") {
    return "MONITOR";
  }
  return "RUN";
}

function buildRecommendation(beltAction: BeltAction, detections: MappedDetection[]): string {
  if (detections.length === 0 || beltAction === "RUN") {
    return "Stream nominal — no active hazards detected on intake belt.";
  }

  const top = [...detections].sort((a, b) => b.riskContribution - a.riskContribution)[0];
  if (!top) {
    return "Stream nominal — no active hazards detected on intake belt.";
  }

  const meta = HAZARD_TAXONOMY[top.hazardClass];
  if (beltAction === "EMERGENCY_STOP") {
    return `EMERGENCY STOP: ${meta.displayName} (${Math.round(top.confidence * 100)}%) — ${meta.operatorAction}.`;
  }
  if (beltAction === "PAUSE_INSPECT") {
    return `Pause intake belt: ${meta.displayName} flagged — ${meta.operatorAction}.`;
  }
  return `Monitor closely: ${meta.displayName} detected — ${meta.operatorAction}.`;
}

/**
 * Aggregates all mapped items in a frame into one actionable safety verdict.
 * Uses noisy-OR combination for secondary hazards so multiple threats amplify
 * risk realistically without exploding past 100.
 */
export function assessFrameRisk(
  detections: MappedDetection[],
  config: FacilityConfig = DEFAULT_FACILITY_CONFIG,
): RiskAssessment {
  const countsByClass = emptyClassCounts();
  let hazardCount = 0;
  let cleanCount = 0;
  let maxSeverity: SeverityLevel = "safe";
  let survivalProb = 1;
  let fireSurvivalProb = 1;

  for (const det of detections) {
    countsByClass[det.hazardClass] += 1;

    if (isHazardClass(det.hazardClass)) {
      hazardCount += 1;
      survivalProb *= 1 - det.riskContribution / 100;
    } else {
      cleanCount += 1;
    }

    if (
      det.hazardClass === "li_ion_battery" ||
      det.hazardClass === "pressurized_can" ||
      det.hazardClass === "e_waste_device"
    ) {
      fireSurvivalProb *= 1 - det.riskContribution / 100;
    }

    if (SEVERITY_RANK[det.severity] > SEVERITY_RANK[maxSeverity]) {
      maxSeverity = det.severity;
    }
  }

  const frameScore = Math.round(clamp((1 - survivalProb) * 100, 0, 100));
  const fireHazardIndex = Math.round(clamp((1 - fireSurvivalProb) * 100, 0, 100));
  const beltAction = resolveBeltAction(frameScore, maxSeverity, config);

  return {
    frameScore,
    fireHazardIndex,
    maxSeverity,
    beltAction,
    recommendation: buildRecommendation(beltAction, detections),
    hazardCount,
    cleanCount,
    countsByClass,
  };
}

export function estimateAvoidedImpact(
  hazardClass: HazardClass,
  config: FacilityConfig = DEFAULT_FACILITY_CONFIG,
): { costUsd: number; downtimeMin: number } {
  const meta = HAZARD_TAXONOMY[hazardClass];
  if (!isHazardClass(hazardClass)) {
    return { costUsd: 0, downtimeMin: 0 };
  }

  const downtimeMin = meta.defaultDowntimeAvoidedMin;
  // Combine direct hazard baseline + facility-specific line downtime rate
  const costUsd = Math.round(meta.defaultCostAvoidedUsd + downtimeMin * config.downtimeCostPerMinUsd);
  return { costUsd, downtimeMin };
}

export function createSessionMetrics(
  events: HazardEvent[],
  totalItemsEvaluated: number,
): SessionMetrics {
  let criticalEvents = 0;
  let highEvents = 0;
  let warningEvents = 0;
  let contaminationEvents = 0;
  let totalEstimatedCostAvoidedUsd = 0;
  let totalEstimatedDowntimeAvoidedMin = 0;

  for (const ev of events) {
    if (ev.severity === "critical") criticalEvents += 1;
    else if (ev.severity === "high") highEvents += 1;
    else if (ev.severity === "warning") warningEvents += 1;

    if (ev.hazardClass !== "recyclable_clean") {
      contaminationEvents += 1;
    }

    totalEstimatedCostAvoidedUsd += ev.estimatedCostAvoidedUsd;
    totalEstimatedDowntimeAvoidedMin += ev.estimatedDowntimeAvoidedMin;
  }

  const safeDenominator = Math.max(totalItemsEvaluated, contaminationEvents, 1);
  const contaminationRatePct =
    totalItemsEvaluated === 0 && contaminationEvents === 0
      ? 0
      : Number(((contaminationEvents / safeDenominator) * 100).toFixed(1));

  const hazardsPerThousandItems =
    totalItemsEvaluated === 0 && contaminationEvents === 0
      ? 0
      : Number(((contaminationEvents / safeDenominator) * 1000).toFixed(1));

  return {
    totalEvents: events.length,
    criticalEvents,
    highEvents,
    warningEvents,
    contaminationEvents,
    totalItemsEvaluated,
    contaminationRatePct,
    hazardsPerThousandItems,
    totalEstimatedCostAvoidedUsd: Math.round(totalEstimatedCostAvoidedUsd),
    totalEstimatedDowntimeAvoidedMin: Math.round(totalEstimatedDowntimeAvoidedMin),
  };
}
