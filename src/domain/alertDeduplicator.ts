import type { BoundingBox, HazardClass, MappedDetection } from "../types/hazard";
import { isHazardClass } from "./hazardTaxonomy";

/**
 * Computes Intersection over Union (IoU) between two normalized bounding boxes.
 * Returns a value in [0, 1].
 */
export function computeIoU(a: BoundingBox, b: BoundingBox): number {
  const interXMin = Math.max(a.xmin, b.xmin);
  const interYMin = Math.max(a.ymin, b.ymin);
  const interXMax = Math.min(a.xmax, b.xmax);
  const interYMax = Math.min(a.ymax, b.ymax);

  const interWidth = Math.max(0, interXMax - interXMin);
  const interHeight = Math.max(0, interYMax - interYMin);
  const interArea = interWidth * interHeight;

  if (interArea === 0) return 0;

  const areaA = Math.max(0, a.xmax - a.xmin) * Math.max(0, a.ymax - a.ymin);
  const areaB = Math.max(0, b.xmax - b.xmin) * Math.max(0, b.ymax - b.ymin);
  const unionArea = areaA + areaB - interArea;

  if (unionArea <= 0) return 0;
  return interArea / unionArea;
}

interface RecentAlertRecord {
  trackId?: string;
  hazardClass: HazardClass;
  box: BoundingBox;
  timestampMs: number;
}

/**
 * Prevents alert storms when the same hazard lingers across consecutive frames
 * or translates along a moving conveyor belt.
 * Tracks recent emissions by persistent `trackId` (if available) or by
 * `(hazardClass + bounding box IoU)` inside a cooldown window.
 */
export class AlertDeduplicator {
  private readonly records: RecentAlertRecord[] = [];
  private readonly seenTrackIds = new Set<string>();
  private readonly cooldownMs: number;
  private readonly iouThreshold: number;

  constructor(cooldownMs = 4500, iouThreshold = 0.35) {
    this.cooldownMs = cooldownMs;
    this.iouThreshold = iouThreshold;
  }

  private pruneExpired(nowMs: number): void {
    const cutoff = nowMs - this.cooldownMs;
    while (this.records.length > 0 && (this.records[0]?.timestampMs ?? 0) <= cutoff) {
      this.records.shift();
    }
  }

  shouldEmit(detection: MappedDetection, nowMs: number): boolean {
    if (!isHazardClass(detection.hazardClass)) return false;

    // Persistent tracker ID guarantees exactly 1 alert per physical belt item
    if (detection.trackId) {
      if (this.seenTrackIds.has(detection.trackId)) return false;
      this.seenTrackIds.add(detection.trackId);
      return true;
    }

    this.pruneExpired(nowMs);

    const isDuplicate = this.records.some(
      (rec) =>
        rec.hazardClass === detection.hazardClass &&
        computeIoU(rec.box, detection.box) >= this.iouThreshold,
    );

    if (isDuplicate) return false;

    this.records.push({
      hazardClass: detection.hazardClass,
      box: detection.box,
      timestampMs: nowMs,
    });
    return true;
  }

  filterNewHazards(detections: MappedDetection[], nowMs: number): MappedDetection[] {
    return detections.filter((det) => this.shouldEmit(det, nowMs));
  }

  reset(): void {
    this.records.length = 0;
    this.seenTrackIds.clear();
  }

  get activeCount(): number {
    return this.records.length + this.seenTrackIds.size;
  }
}
