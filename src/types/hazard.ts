export type HazardClass =
  | "li_ion_battery"
  | "e_waste_device"
  | "tangler_film"
  | "pressurized_can"
  | "wet_contaminant"
  | "recyclable_clean";

export type SeverityLevel = "critical" | "high" | "warning" | "safe";

export type BeltAction = "RUN" | "MONITOR" | "PAUSE_INSPECT" | "EMERGENCY_STOP";

export type MappingSource = "direct" | "proxy" | "fallback";

export type InferenceBackend = "webgpu" | "wasm" | "demo";

/**
 * Normalized bounding box in [0, 1] relative coordinates so boxes stay aligned
 * across any canvas/video resolution or device pixel ratio.
 */
export interface BoundingBox {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}

export interface RawModelDetection {
  label: string;
  score: number;
  box: BoundingBox;
  /** Optional persistent object ID (from tracker or conveyor simulator) */
  trackId?: string;
}

export interface MappedDetection {
  id: string;
  trackId?: string;
  rawLabel: string;
  hazardClass: HazardClass;
  severity: SeverityLevel;
  confidence: number;
  box: BoundingBox;
  mappingSource: MappingSource;
  riskContribution: number;
  note: string;
}

export interface HazardEvent {
  eventId: string;
  timestampMs: number;
  hazardClass: HazardClass;
  severity: SeverityLevel;
  rawLabel: string;
  confidence: number;
  riskScore: number;
  mappingSource: MappingSource;
  estimatedCostAvoidedUsd: number;
  estimatedDowntimeAvoidedMin: number;
  recommendedAction: BeltAction;
  box: BoundingBox;
  backend: InferenceBackend;
  verifiedByCloud?: boolean;
  cloudVerdict?: string;
}

export interface HazardMeta {
  hazardClass: HazardClass;
  displayName: string;
  shortLabel: string;
  severity: SeverityLevel;
  colorHex: string;
  badgeClasses: string;
  baseRiskWeight: number;
  defaultCostAvoidedUsd: number;
  defaultDowntimeAvoidedMin: number;
  operatorAction: string;
  rationale: string;
}

export interface RiskAssessment {
  frameScore: number;
  fireHazardIndex: number;
  maxSeverity: SeverityLevel;
  beltAction: BeltAction;
  recommendation: string;
  hazardCount: number;
  cleanCount: number;
  countsByClass: Record<HazardClass, number>;
}

export interface FacilityConfig {
  facilityName: string;
  downtimeCostPerMinUsd: number;
  /** Thresholds (0–100) that control operator alert states */
  monitorThreshold: number;
  pauseThreshold: number;
  emergencyStopThreshold: number;
  /** Cooldown window in ms before the same object region can emit a new event */
  dedupCooldownMs: number;
  /** Minimum IoU overlap to consider two boxes the same physical item on the belt */
  dedupIouThreshold: number;
}

export interface SessionMetrics {
  totalEvents: number;
  criticalEvents: number;
  highEvents: number;
  warningEvents: number;
  contaminationEvents: number;
  totalItemsEvaluated: number;
  contaminationRatePct: number;
  hazardsPerThousandItems: number;
  totalEstimatedCostAvoidedUsd: number;
  totalEstimatedDowntimeAvoidedMin: number;
}
