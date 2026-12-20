import type { HazardClass, HazardMeta, MappingSource, SeverityLevel } from "../types/hazard";

export const SEVERITY_RANK: Record<SeverityLevel, number> = {
  safe: 0,
  warning: 1,
  high: 2,
  critical: 3,
};

/**
 * Industry-informed MRF hazard taxonomy.
 * NOTE: Dollar & downtime estimates are configurable planning baselines for
 * operator triage prioritization — not guaranteed savings claims.
 */
export const HAZARD_TAXONOMY: Record<HazardClass, HazardMeta> = {
  li_ion_battery: {
    hazardClass: "li_ion_battery",
    displayName: "Lithium-Ion Battery",
    shortLabel: "LI-ION",
    severity: "critical",
    colorHex: "#ef4444",
    badgeClasses: "bg-red-500/20 text-red-300 border-red-500/40",
    baseRiskWeight: 82,
    defaultCostAvoidedUsd: 1800,
    defaultDowntimeAvoidedMin: 12,
    operatorAction: "HALT BELT & divert to fire-safe containment drum",
    rationale: "Mechanical crushing or baling can puncture cells and trigger thermal runaway.",
  },
  pressurized_can: {
    hazardClass: "pressurized_can",
    displayName: "Pressurized Container",
    shortLabel: "PRESSURE",
    severity: "critical",
    colorHex: "#dc2626",
    badgeClasses: "bg-rose-500/20 text-rose-300 border-rose-500/40",
    baseRiskWeight: 74,
    defaultCostAvoidedUsd: 1200,
    defaultDowntimeAvoidedMin: 8,
    operatorAction: "HALT BELT & isolate canister before shredder/baler",
    rationale: "Aerosol, butane, or propane tanks can rupture explosively inside compactors.",
  },
  e_waste_device: {
    hazardClass: "e_waste_device",
    displayName: "Hidden E-Waste Device",
    shortLabel: "E-WASTE",
    severity: "high",
    colorHex: "#f97316",
    badgeClasses: "bg-orange-500/20 text-orange-300 border-orange-500/40",
    baseRiskWeight: 58,
    defaultCostAvoidedUsd: 650,
    defaultDowntimeAvoidedMin: 4,
    operatorAction: "Pause & manually inspect for embedded rechargeable cell",
    rationale: "Phones, laptops, vapes, and small electronics frequently hide Li-ion batteries.",
  },
  tangler_film: {
    hazardClass: "tangler_film",
    displayName: "Tangler / Plastic Film",
    shortLabel: "TANGLER",
    severity: "warning",
    colorHex: "#f59e0b",
    badgeClasses: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    baseRiskWeight: 38,
    defaultCostAvoidedUsd: 320,
    defaultDowntimeAvoidedMin: 6,
    operatorAction: "Pull film/cord manually before rotating disk screen",
    rationale: "Bags, shrink wrap, and cables wrap around shafts and stall sorting lines.",
  },
  wet_contaminant: {
    hazardClass: "wet_contaminant",
    displayName: "Residue / Soft Contaminant",
    shortLabel: "CONTAM",
    severity: "warning",
    colorHex: "#eab308",
    badgeClasses: "bg-yellow-500/20 text-yellow-200 border-yellow-500/40",
    baseRiskWeight: 26,
    defaultCostAvoidedUsd: 110,
    defaultDowntimeAvoidedMin: 1,
    operatorAction: "Flag load segment to protect clean paper/plastic bale quality",
    rationale: "Food-soiled packaging and liquids degrade commodity value and cause bale rejections.",
  },
  recyclable_clean: {
    hazardClass: "recyclable_clean",
    displayName: "Recyclable Material",
    shortLabel: "CLEAN",
    severity: "safe",
    colorHex: "#10b981",
    badgeClasses: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    baseRiskWeight: 0,
    defaultCostAvoidedUsd: 0,
    defaultDowntimeAvoidedMin: 0,
    operatorAction: "Allow normal passage down recovery stream",
    rationale: "Standard single-stream recyclable item with no immediate safety hazard.",
  },
};

export interface LabelMappingResult {
  hazardClass: HazardClass;
  mappingSource: MappingSource;
  note: string;
}

/** Direct labels emitted by custom MRF/YOLO models (Phase 5 pipeline) */
const DIRECT_LABEL_MAP: Record<string, { hazardClass: HazardClass; note: string }> = {
  li_ion_battery: {
    hazardClass: "li_ion_battery",
    note: "Direct battery-class detection from hazard model.",
  },
  battery: {
    hazardClass: "li_ion_battery",
    note: "Direct battery-class detection.",
  },
  "lithium battery": {
    hazardClass: "li_ion_battery",
    note: "Direct lithium battery detection.",
  },
  powerbank: {
    hazardClass: "li_ion_battery",
    note: "Portable power bank contains high-energy Li-ion cells.",
  },
  vape: {
    hazardClass: "li_ion_battery",
    note: "Disposable vape contains an unshielded Li-ion cell.",
  },
  pressurized_can: {
    hazardClass: "pressurized_can",
    note: "Direct pressurized container hazard detection.",
  },
  "aerosol can": {
    hazardClass: "pressurized_can",
    note: "Pressurized aerosol canister poses compactor rupture risk.",
  },
  "propane tank": {
    hazardClass: "pressurized_can",
    note: "Compressed gas cylinder poses severe explosion hazard.",
  },
  e_waste_device: {
    hazardClass: "e_waste_device",
    note: "Direct e-waste device detection.",
  },
  pcb: {
    hazardClass: "e_waste_device",
    note: "Printed circuit board belongs in e-waste stream.",
  },
  tangler_film: {
    hazardClass: "tangler_film",
    note: "Direct tangler/film detection.",
  },
  "plastic bag": {
    hazardClass: "tangler_film",
    note: "Soft plastic film wraps around rotating MRF sorting shafts.",
  },
  cable: {
    hazardClass: "tangler_film",
    note: "Loose cord/wire acts as a high-torque equipment tangler.",
  },
  wet_contaminant: {
    hazardClass: "wet_contaminant",
    note: "Direct wet/food contamination detection.",
  },
  recyclable_clean: {
    hazardClass: "recyclable_clean",
    note: "Direct clean recyclable detection.",
  },
};

/**
 * Proxy mapping for standard COCO-80 open-source browser models so live webcam
 * demos work out-of-the-box before loading a custom fine-tuned MRF YOLO model.
 * Marked explicitly as `proxy` for full engineering transparency.
 */
const COCO_PROXY_MAP: Record<string, { hazardClass: HazardClass; note: string }> = {
  "cell phone": {
    hazardClass: "li_ion_battery",
    note: "COCO proxy: smartphones contain pouch Li-ion batteries (high fire risk if crushed).",
  },
  laptop: {
    hazardClass: "li_ion_battery",
    note: "COCO proxy: laptops contain multi-cell Li-ion battery packs.",
  },
  remote: {
    hazardClass: "e_waste_device",
    note: "COCO proxy: handheld electronics often conceal AA/Li-ion cells.",
  },
  keyboard: {
    hazardClass: "e_waste_device",
    note: "COCO proxy: e-waste peripheral; wireless units may contain Li-ion cells.",
  },
  mouse: {
    hazardClass: "e_waste_device",
    note: "COCO proxy: e-waste peripheral; rechargeable units hide batteries.",
  },
  tv: {
    hazardClass: "e_waste_device",
    note: "COCO proxy: display electronics require dedicated e-waste routing.",
  },
  toaster: {
    hazardClass: "e_waste_device",
    note: "COCO proxy: small appliance hazard for standard recycling crushers.",
  },
  hair_drier: {
    hazardClass: "e_waste_device",
    note: "COCO proxy: motorized appliance with tangled power cord risk.",
  },
  "hair drier": {
    hazardClass: "e_waste_device",
    note: "COCO proxy: motorized appliance with tangled power cord risk.",
  },
  handbag: {
    hazardClass: "tangler_film",
    note: "COCO proxy: straps/soft material behave as tanglers on disk screens.",
  },
  backpack: {
    hazardClass: "tangler_film",
    note: "COCO proxy: straps and soft fabric jam sorting conveyors.",
  },
  tie: {
    hazardClass: "tangler_film",
    note: "COCO proxy: narrow flexible strip poses roller entanglement risk.",
  },
  scissors: {
    hazardClass: "e_waste_device",
    note: "COCO proxy: rigid sharp metal contaminant on sorting belt.",
  },
  umbrella: {
    hazardClass: "tangler_film",
    note: "COCO proxy: ribs and fabric jam conveyor sorting shafts.",
  },
  pizza: {
    hazardClass: "wet_contaminant",
    note: "COCO proxy: grease/food residue contaminates paper recycling bales.",
  },
  sandwich: {
    hazardClass: "wet_contaminant",
    note: "COCO proxy: food waste spoils clean fiber streams.",
  },
  banana: {
    hazardClass: "wet_contaminant",
    note: "COCO proxy: organic wet waste belongs in compost stream.",
  },
  bottle: {
    hazardClass: "recyclable_clean",
    note: "COCO proxy: standard container stream (verify empty & capped).",
  },
  cup: {
    hazardClass: "wet_contaminant",
    note: "COCO proxy: disposable cups often contain plastic lining or liquid residue.",
  },
  "wine glass": {
    hazardClass: "recyclable_clean",
    note: "COCO proxy: glass container recovery stream.",
  },
  book: {
    hazardClass: "recyclable_clean",
    note: "COCO proxy: clean paper/fiber recovery stream.",
  },
  bowl: {
    hazardClass: "recyclable_clean",
    note: "COCO proxy: rigid container candidate; verify material resin code.",
  },
};

/**
 * Human / room-background COCO labels ignored during live camera inspection
 * so operators and walls aren't falsely boxed as "CLEAN recyclable" waste.
 */
const IGNORED_SCENE_LABELS = new Set([
  "person",
  "chair",
  "couch",
  "bed",
  "dining table",
  "toilet",
  "sink",
  "refrigerator",
  "clock",
  "vase",
  "potted plant",
  "bench",
  "car",
  "bus",
  "truck",
]);

export function isIgnoredSceneLabel(rawLabel: string): boolean {
  return IGNORED_SCENE_LABELS.has(normalizeLabel(rawLabel));
}

export function normalizeLabel(rawLabel: string): string {
  return rawLabel.trim().toLowerCase().replace(/\s+/g, " ");
}

export function mapRawLabelToHazard(rawLabel: string): LabelMappingResult {
  const normalized = normalizeLabel(rawLabel);

  const direct = DIRECT_LABEL_MAP[normalized];
  if (direct) {
    return {
      hazardClass: direct.hazardClass,
      mappingSource: "direct",
      note: direct.note,
    };
  }

  const proxy = COCO_PROXY_MAP[normalized];
  if (proxy) {
    return {
      hazardClass: proxy.hazardClass,
      mappingSource: "proxy",
      note: proxy.note,
    };
  }

  return {
    hazardClass: "recyclable_clean",
    mappingSource: "fallback",
    note: `Unmapped class "${rawLabel}" treated as non-hazard unless flagged by deep inspect.`,
  };
}

export function isHazardClass(hazardClass: HazardClass): boolean {
  return hazardClass !== "recyclable_clean";
}

export function getHazardMeta(hazardClass: HazardClass): HazardMeta {
  return HAZARD_TAXONOMY[hazardClass];
}
