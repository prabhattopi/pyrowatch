import type { BoundingBox, HazardClass, MappedDetection } from "../types/hazard";
import { computeIoU } from "./alertDeduplicator";

interface TrackState {
  trackId: string;
  hazardClass: HazardClass;
  rawLabel: string;
  box: BoundingBox;
  confidence: number;
  riskContribution: number;
  severity: MappedDetection["severity"];
  mappingSource: MappedDetection["mappingSource"];
  note: string;
  lastSeenMs: number;
  hits: number;
}

function lerp(a: number, b: number, alpha: number): number {
  return a + (b - a) * alpha;
}

function smoothBox(prev: BoundingBox, next: BoundingBox, alpha: number): BoundingBox {
  return {
    xmin: lerp(prev.xmin, next.xmin, alpha),
    ymin: lerp(prev.ymin, next.ymin, alpha),
    xmax: lerp(prev.xmax, next.xmax, alpha),
    ymax: lerp(prev.ymax, next.ymax, alpha),
  };
}

/**
 * Lightweight industrial-style temporal tracker (EMA smoothing + short TTL hold-over).
 * Eliminates single-frame bounding-box flicker when detector confidence oscillates near
 * the threshold on live CPU/webcam streams, and assigns stable `trackId`s for deduplication.
 */
export class TemporalBoxTracker {
  private tracks: TrackState[] = [];
  private nextId = 1;
  private readonly holdMs: number;
  private readonly emaAlpha: number;
  private readonly matchIou: number;

  constructor(holdMs = 550, emaAlpha = 0.45, matchIou = 0.25) {
    this.holdMs = holdMs;
    this.emaAlpha = emaAlpha;
    this.matchIou = matchIou;
  }

  update(detections: MappedDetection[], nowMs: number): MappedDetection[] {
    const matchedTrackIds = new Set<string>();

    for (const det of detections) {
      let bestTrack: TrackState | null = null;
      let bestIou = this.matchIou;

      for (const tr of this.tracks) {
        if (matchedTrackIds.has(tr.trackId)) continue;
        // Match same hazard class first, allowing slight label flicker (e.g. cell phone / remote)
        if (tr.hazardClass !== det.hazardClass) continue;
        const iou = computeIoU(tr.box, det.box);
        if (iou >= bestIou) {
          bestIou = iou;
          bestTrack = tr;
        }
      }

      if (bestTrack) {
        matchedTrackIds.add(bestTrack.trackId);
        bestTrack.box = smoothBox(bestTrack.box, det.box, this.emaAlpha);
        bestTrack.confidence = lerp(bestTrack.confidence, det.confidence, this.emaAlpha);
        bestTrack.riskContribution = Math.round(
          lerp(bestTrack.riskContribution, det.riskContribution, this.emaAlpha),
        );
        bestTrack.rawLabel = det.rawLabel;
        bestTrack.lastSeenMs = nowMs;
        bestTrack.hits += 1;
      } else {
        const trackId = `trk-${this.nextId++}`;
        matchedTrackIds.add(trackId);
        this.tracks.push({
          trackId,
          hazardClass: det.hazardClass,
          rawLabel: det.rawLabel,
          box: det.box,
          confidence: det.confidence,
          riskContribution: det.riskContribution,
          severity: det.severity,
          mappingSource: det.mappingSource,
          note: det.note,
          lastSeenMs: nowMs,
          hits: 1,
        });
      }
    }

    // Prune tracks that have not been refreshed within the hold-over window
    this.tracks = this.tracks.filter((tr) => nowMs - tr.lastSeenMs <= this.holdMs);

    return this.tracks.map((tr) => ({
      id: tr.trackId,
      trackId: tr.trackId,
      rawLabel: tr.rawLabel,
      hazardClass: tr.hazardClass,
      severity: tr.severity,
      confidence: tr.confidence,
      box: tr.box,
      mappingSource: tr.mappingSource,
      riskContribution: tr.riskContribution,
      note: tr.note,
    }));
  }

  reset(): void {
    this.tracks = [];
  }
}
