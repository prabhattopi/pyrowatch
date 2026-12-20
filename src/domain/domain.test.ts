import { describe, expect, it } from "vitest";
import {
  AlertDeduplicator,
  DEFAULT_FACILITY_CONFIG,
  assessFrameRisk,
  computeBoxArea,
  computeDetectionRisk,
  computeIoU,
  createSessionMetrics,
  estimateAvoidedImpact,
  mapDetectionsToHazards,
  mapRawLabelToHazard,
} from "./index";
import type { HazardEvent } from "../types/hazard";

describe("hazardTaxonomy", () => {
  it("maps direct custom MRF labels accurately", () => {
    const res = mapRawLabelToHazard("  Vape ");
    expect(res.hazardClass).toBe("li_ion_battery");
    expect(res.mappingSource).toBe("direct");
  });

  it("maps COCO-80 proxy electronics honestly as proxy detections", () => {
    const phone = mapRawLabelToHazard("cell phone");
    expect(phone.hazardClass).toBe("li_ion_battery");
    expect(phone.mappingSource).toBe("proxy");

    const bag = mapRawLabelToHazard("backpack");
    expect(bag.hazardClass).toBe("tangler_film");
    expect(bag.mappingSource).toBe("proxy");
  });

  it("falls back safely for unknown labels", () => {
    const res = mapRawLabelToHazard("mystery object");
    expect(res.hazardClass).toBe("recyclable_clean");
    expect(res.mappingSource).toBe("fallback");
  });
});

describe("riskEngine", () => {
  const sampleBox = { xmin: 0.2, ymin: 0.2, xmax: 0.5, ymax: 0.5 };

  it("clamps box area and risk contribution within valid bounds", () => {
    expect(computeBoxArea({ xmin: 0.8, ymin: 0.2, xmax: 0.2, ymax: 0.8 })).toBe(0);
    expect(computeBoxArea(sampleBox)).toBeCloseTo(0.09, 5);

    const batteryRisk = computeDetectionRisk("li_ion_battery", 0.99, {
      xmin: 0,
      ymin: 0,
      xmax: 1,
      ymax: 1,
    });
    expect(batteryRisk).toBe(100);

    const cleanRisk = computeDetectionRisk("recyclable_clean", 0.95, sampleBox);
    expect(cleanRisk).toBe(0);
  });

  it("triggers EMERGENCY_STOP when a high-confidence Li-ion battery appears", () => {
    const mapped = mapDetectionsToHazards([
      { label: "li_ion_battery", score: 0.89, box: sampleBox },
    ]);
    const verdict = assessFrameRisk(mapped, DEFAULT_FACILITY_CONFIG);

    expect(verdict.maxSeverity).toBe("critical");
    expect(verdict.beltAction).toBe("EMERGENCY_STOP");
    expect(verdict.fireHazardIndex).toBeGreaterThanOrEqual(75);
    expect(verdict.hazardCount).toBe(1);
    expect(verdict.cleanCount).toBe(0);
    expect(verdict.recommendation).toContain("EMERGENCY STOP");
  });

  it("keeps belt running when only clean recyclables are present", () => {
    const mapped = mapDetectionsToHazards([
      { label: "bottle", score: 0.92, box: sampleBox },
      { label: "book", score: 0.85, box: { xmin: 0.6, ymin: 0.1, xmax: 0.8, ymax: 0.3 } },
    ]);
    const verdict = assessFrameRisk(mapped);

    expect(verdict.frameScore).toBe(0);
    expect(verdict.fireHazardIndex).toBe(0);
    expect(verdict.beltAction).toBe("RUN");
    expect(verdict.cleanCount).toBe(2);
    expect(verdict.hazardCount).toBe(0);
  });

  it("combines multiple secondary hazards via noisy-OR without exceeding 100", () => {
    const mapped = mapDetectionsToHazards([
      { label: "plastic bag", score: 0.85, box: sampleBox },
      { label: "cable", score: 0.8, box: { xmin: 0.5, ymin: 0.5, xmax: 0.8, ymax: 0.8 } },
    ]);
    const single = assessFrameRisk([mapped[0]!]);
    const both = assessFrameRisk(mapped);

    expect(both.frameScore).toBeGreaterThan(single.frameScore);
    expect(both.frameScore).toBeLessThanOrEqual(100);
    expect(both.fireHazardIndex).toBe(0);
  });

  it("calculates avoided impact and session metrics correctly", () => {
    const impact = estimateAvoidedImpact("li_ion_battery", DEFAULT_FACILITY_CONFIG);
    expect(impact.downtimeMin).toBe(12);
    expect(impact.costUsd).toBe(1800 + 12 * 185);

    const events: HazardEvent[] = [
      {
        eventId: "e1",
        timestampMs: 1000,
        hazardClass: "li_ion_battery",
        severity: "critical",
        rawLabel: "li_ion_battery",
        confidence: 0.9,
        riskScore: 92,
        mappingSource: "direct",
        estimatedCostAvoidedUsd: impact.costUsd,
        estimatedDowntimeAvoidedMin: impact.downtimeMin,
        recommendedAction: "EMERGENCY_STOP",
        box: sampleBox,
        backend: "demo",
      },
      {
        eventId: "e2",
        timestampMs: 2000,
        hazardClass: "tangler_film",
        severity: "warning",
        rawLabel: "plastic bag",
        confidence: 0.78,
        riskScore: 30,
        mappingSource: "direct",
        estimatedCostAvoidedUsd: 1430,
        estimatedDowntimeAvoidedMin: 6,
        recommendedAction: "MONITOR",
        box: sampleBox,
        backend: "demo",
      },
    ];

    const metrics = createSessionMetrics(events, 20);
    expect(metrics.totalEvents).toBe(2);
    expect(metrics.criticalEvents).toBe(1);
    expect(metrics.warningEvents).toBe(1);
    expect(metrics.contaminationRatePct).toBe(10);
    expect(metrics.hazardsPerThousandItems).toBe(100);
    expect(metrics.totalEstimatedDowntimeAvoidedMin).toBe(18);
  });
});

describe("AlertDeduplicator", () => {
  it("computes IoU accurately for identical, disjoint, and partial boxes", () => {
    const boxA = { xmin: 0, ymin: 0, xmax: 0.5, ymax: 0.5 };
    const boxB = { xmin: 0.6, ymin: 0.6, xmax: 1, ymax: 1 };
    const boxC = { xmin: 0.25, ymin: 0.25, xmax: 0.75, ymax: 0.75 };

    expect(computeIoU(boxA, boxA)).toBeCloseTo(1, 5);
    expect(computeIoU(boxA, boxB)).toBe(0);
    expect(computeIoU(boxA, boxC)).toBeCloseTo(0.0625 / 0.4375, 4);
  });

  it("suppresses duplicate hazard alerts inside cooldown window and allows after expiry", () => {
    const dedup = new AlertDeduplicator(3000, 0.35);
    const [battery] = mapDetectionsToHazards([
      { label: "li_ion_battery", score: 0.91, box: { xmin: 0.2, ymin: 0.2, xmax: 0.4, ymax: 0.4 } },
    ]);
    const [bottle] = mapDetectionsToHazards([
      { label: "bottle", score: 0.95, box: { xmin: 0.2, ymin: 0.2, xmax: 0.4, ymax: 0.4 } },
    ]);

    // Clean recyclable never emits a hazard alert
    expect(dedup.shouldEmit(bottle!, 1000)).toBe(false);

    // First battery sighting emits
    expect(dedup.shouldEmit(battery!, 1000)).toBe(true);
    // Same region inside 3s cooldown is suppressed
    expect(dedup.shouldEmit(battery!, 2500)).toBe(false);

    // Moved battery (non-overlapping region) emits immediately
    const [movedBattery] = mapDetectionsToHazards([
      { label: "li_ion_battery", score: 0.88, box: { xmin: 0.6, ymin: 0.6, xmax: 0.8, ymax: 0.8 } },
    ]);
    expect(dedup.shouldEmit(movedBattery!, 2600)).toBe(true);

    // Original region after cooldown expires emits again
    expect(dedup.shouldEmit(battery!, 4500)).toBe(true);
  });
});
