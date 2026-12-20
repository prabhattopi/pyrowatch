import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Gauge, Info } from "lucide-react";
import {
  AlertDeduplicator,
  DEFAULT_FACILITY_CONFIG,
  TemporalBoxTracker,
  assessFrameRisk,
  createSessionMetrics,
  estimateAvoidedImpact,
  mapDetectionsToHazards,
} from "./domain";
import { soundAlarm } from "./services/soundAlarm";
import {
  detectBestBackend,
  edgeVision,
  type BackendPreference,
  type EdgeEngineState,
  type EdgeModelId,
} from "./services/edgeVision";
import {
  createInitialBeltItems,
  getDemoDetections,
  renderDemoBelt,
  spawnBeltItem,
  type BeltItem,
  type DemoItemKind,
} from "./features/scanner/demoBelt";
import { TopBar, type ActiveTab } from "./components/TopBar";
import { MetricStrip } from "./components/MetricStrip";
import { BeltViewport, type FeedSource } from "./components/BeltViewport";
import { EdgeModelBar } from "./components/EdgeModelBar";
import { AlertFeed } from "./components/AlertFeed";
import type { HazardEvent, InferenceBackend, MappedDetection } from "./types/hazard";

let nextEventCounter = 1;

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("monitor");
  const [feedSource, setFeedSource] = useState<FeedSource>("demo");
  const [isHalted, setIsHalted] = useState(false);
  const [muted, setMuted] = useState(true);
  const [beltSpeed, setBeltSpeed] = useState(1);
  const [minConfidence, setMinConfidence] = useState(0.35);
  const [fps, setFps] = useState(60);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Edge AI state — default to MediaPipe EfficientDet-Lite0 for silky real-time CPU tracking
  const [edgeModelId, setEdgeModelId] = useState<EdgeModelId>("mediapipe/efficientdet-lite0");
  const [backendPref, setBackendPref] = useState<BackendPreference>("wasm");
  const [edgeState, setEdgeState] = useState<EdgeEngineState>("idle");
  const [edgeBackend, setEdgeBackend] = useState<Exclude<InferenceBackend, "demo">>("wasm");
  const [edgeProgressPct, setEdgeProgressPct] = useState(0);
  const [edgeProgressText, setEdgeProgressText] = useState("");
  const [edgeErrorText, setEdgeErrorText] = useState<string | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [autoScan, setAutoScan] = useState(true);

  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);

  const [liveDetections, setLiveDetections] = useState<MappedDetection[]>([]);
  const [events, setEvents] = useState<HazardEvent[]>([]);
  const [totalItemsEvaluated, setTotalItemsEvaluated] = useState(0);
  const [inspectBanner, setInspectBanner] = useState<HazardEvent | null>(null);

  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inferenceBusyRef = useRef(false);

  const beltItemsRef = useRef<BeltItem[]>(createInitialBeltItems());
  const offsetPxRef = useRef(0);
  const spawnTimerRef = useRef(0);
  const lastUiSyncRef = useRef(0);
  const dedupRef = useRef(
    new AlertDeduplicator(
      DEFAULT_FACILITY_CONFIG.dedupCooldownMs,
      DEFAULT_FACILITY_CONFIG.dedupIouThreshold,
    ),
  );
  const trackerRef = useRef(new TemporalBoxTracker(650, 0.45, 0.25));
  const haltedRef = useRef(isHalted);
  const speedRef = useRef(beltSpeed);
  const mutedRef = useRef(muted);
  const minConfRef = useRef(minConfidence);

  useEffect(() => {
    haltedRef.current = isHalted;
  }, [isHalted]);
  useEffect(() => {
    speedRef.current = beltSpeed;
  }, [beltSpeed]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    minConfRef.current = minConfidence;
  }, [minConfidence]);

  // Detect WebGPU capability up front so the UI badge reflects real hardware
  useEffect(() => {
    void detectBestBackend().then((best) => setEdgeBackend(best));
  }, []);

  // Global keyboard shortcuts: Space = E-Stop/Resume, M = Mute/Unmute
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        setIsHalted((prev) => !prev);
      } else if (e.key.toLowerCase() === "m") {
        setMuted((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Clean up object URLs on unmount / replace
  useEffect(() => {
    return () => {
      if (uploadedImageUrl) URL.revokeObjectURL(uploadedImageUrl);
      if (uploadedVideoUrl) URL.revokeObjectURL(uploadedVideoUrl);
    };
  }, [uploadedImageUrl, uploadedVideoUrl]);

  // Helper to log deduplicated hazards consistently across Demo & Edge AI feeds
  const emitHazards = useCallback(
    (mapped: MappedDetection[], backendUsed: InferenceBackend) => {
      if (haltedRef.current) return;
      const wallNow = Date.now();
      const newHazards = dedupRef.current.filterNewHazards(mapped, wallNow);
      if (newHazards.length === 0) return;

      const frameVerdict = assessFrameRisk(mapped, DEFAULT_FACILITY_CONFIG);
      const built: HazardEvent[] = newHazards.map((det) => {
        const impact = estimateAvoidedImpact(det.hazardClass, DEFAULT_FACILITY_CONFIG);
        return {
          eventId: `evt-${nextEventCounter++}`,
          timestampMs: wallNow,
          hazardClass: det.hazardClass,
          severity: det.severity,
          rawLabel: det.rawLabel,
          confidence: det.confidence,
          riskScore: det.riskContribution,
          mappingSource: det.mappingSource,
          estimatedCostAvoidedUsd: impact.costUsd,
          estimatedDowntimeAvoidedMin: impact.downtimeMin,
          recommendedAction: frameVerdict.beltAction,
          box: det.box,
          backend: backendUsed,
        };
      });

      const worst = built.some((e) => e.severity === "critical")
        ? "critical"
        : built.some((e) => e.severity === "high")
          ? "high"
          : "warning";
      soundAlarm.trigger(worst, mutedRef.current);

      setEvents((prev) => [...built, ...prev].slice(0, 120));
    },
    [],
  );

  // Manage webcam lifecycle cleanly
  useEffect(() => {
    const stopStream = () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
    };

    if (feedSource !== "webcam") {
      stopStream();
      setCameraError(null);
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setLiveDetections([]);
    trackerRef.current.reset();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Browser does not support webcam capture. Use Demo Belt or Upload Feed.");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment", width: 1280, height: 720 }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        mediaStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.src = "";
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "Permission denied or camera busy.";
          setCameraError(msg);
        }
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [feedSource]);

  const handleLoadEdgeModel = useCallback(async () => {
    setEdgeState("loading");
    setEdgeErrorText(null);
    setEdgeProgressPct(0);
    setEdgeProgressText("Preparing runtime…");
    try {
      const usedBackend = await edgeVision.load(edgeModelId, backendPref, (pct, detail) => {
        setEdgeProgressPct(pct);
        setEdgeProgressText(detail);
      });
      setEdgeBackend(usedBackend);
      setEdgeState("ready");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not load detection model.";
      setEdgeErrorText(message);
      setEdgeState("error");
    }
  }, [backendPref, edgeModelId]);

  const runSingleEdgeInference = useCallback(async () => {
    if (!edgeVision.isReady || inferenceBusyRef.current) return;
    const isImage = feedSource === "upload" && uploadedImageUrl && !uploadedVideoUrl;
    const target = isImage ? imageRef.current : videoRef.current;
    if (!target) return;

    inferenceBusyRef.current = true;
    try {
      const { detections, latencyMs } = await edgeVision.detect(target, minConfRef.current);
      const rawMapped = mapDetectionsToHazards(detections, "edge");
      // Apply EMA smoothing + hold-over tracking on live streams to eliminate box flicker
      const stabilized = isImage
        ? rawMapped
        : trackerRef.current.update(rawMapped, performance.now());
      setLiveDetections(stabilized);
      setLastLatencyMs(latencyMs);
      if (latencyMs > 0) {
        setFps(1000 / latencyMs);
      }
      if (rawMapped.length > 0) {
        setTotalItemsEvaluated((prev) => prev + rawMapped.length);
      }
      emitHazards(stabilized, edgeVision.backend);
    } finally {
      inferenceBusyRef.current = false;
    }
  }, [emitHazards, feedSource, uploadedImageUrl, uploadedVideoUrl]);

  // Continuous non-overlapping inference loop for Webcam / Uploaded Video
  // Uses requestAnimationFrame + video.currentTime gating for instant MediaPipe tracking
  useEffect(() => {
    if (feedSource === "demo" || edgeState !== "ready" || !autoScan || isHalted) return;
    if (feedSource === "upload" && uploadedImageUrl && !uploadedVideoUrl) return;

    let stopped = false;
    let rafId = 0;
    let lastVideoTime = -1;

    const tick = () => {
      if (stopped) return;
      const video = videoRef.current;
      const hasNewFrame =
        video && video.readyState >= 2 && video.currentTime !== lastVideoTime;

      if (hasNewFrame && !inferenceBusyRef.current) {
        lastVideoTime = video.currentTime;
        void runSingleEdgeInference();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
    };
  }, [
    autoScan,
    edgeState,
    feedSource,
    isHalted,
    runSingleEdgeInference,
    uploadedImageUrl,
    uploadedVideoUrl,
  ]);

  const assessment = useMemo(
    () => assessFrameRisk(liveDetections, DEFAULT_FACILITY_CONFIG),
    [liveDetections],
  );

  const metrics = useMemo(
    () => createSessionMetrics(events, totalItemsEvaluated),
    [events, totalItemsEvaluated],
  );

  // Main Demo Belt animation + real-time domain risk pipeline loop
  useEffect(() => {
    if (feedSource !== "demo") return;

    let rafId = 0;
    let prevTime = performance.now();
    let fpsAccum = 0;
    let fpsFrames = 0;

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      fpsAccum += dtSec;
      fpsFrames += 1;
      if (fpsAccum >= 0.5) {
        setFps(fpsFrames / fpsAccum);
        fpsAccum = 0;
        fpsFrames = 0;
      }

      const canvas = demoCanvasRef.current;
      const ctx = canvas?.getContext("2d");

      if (!haltedRef.current) {
        const pxPerSec = 135 * speedRef.current;
        offsetPxRef.current += pxPerSec * dtSec;

        spawnTimerRef.current += dtSec * speedRef.current;
        if (spawnTimerRef.current >= 2.05) {
          spawnTimerRef.current = 0;
          beltItemsRef.current.push(spawnBeltItem());
        }

        let newlyCounted = 0;
        for (const item of beltItemsRef.current) {
          item.x += (pxPerSec / 960) * dtSec;
          // Sync item counting with the exact optical scan-zone entry (x >= 0.04)
          // so Contamination Rate accurately reflects hazards / total items scanned!
          if (!item.counted && item.x >= 0.04) {
            item.counted = true;
            newlyCounted += 1;
          }
        }
        beltItemsRef.current = beltItemsRef.current.filter((item) => item.x < 1.14);

        if (newlyCounted > 0) {
          setTotalItemsEvaluated((prev) => prev + newlyCounted);
        }
      }

      if (ctx && canvas) {
        renderDemoBelt(
          ctx,
          canvas.width,
          canvas.height,
          offsetPxRef.current,
          beltItemsRef.current,
          haltedRef.current,
        );
      }

      // Sync detections & deduplicated alerts at ~12 Hz to keep React UI snappy
      if (now - lastUiSyncRef.current >= 80) {
        lastUiSyncRef.current = now;
        const raw = getDemoDetections(beltItemsRef.current, minConfRef.current);
        const mapped = mapDetectionsToHazards(raw, "demo");
        setLiveDetections(mapped);
        emitHazards(mapped, "demo");
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [emitHazards, feedSource]);

  const handleInjectHazard = useCallback((kind: DemoItemKind) => {
    beltItemsRef.current.push(spawnBeltItem(kind, 0.06));
  }, []);

  const handleUploadFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    setLiveDetections([]);
    if (file.type.startsWith("video/")) {
      setUploadedImageUrl(null);
      setUploadedVideoUrl(url);
    } else {
      setUploadedVideoUrl(null);
      setUploadedImageUrl(url);
    }
    setFeedSource("upload");
  }, []);

  const handleResetSession = useCallback(() => {
    dedupRef.current.reset();
    trackerRef.current.reset();
    beltItemsRef.current = createInitialBeltItems();
    setEvents([]);
    setTotalItemsEvaluated(0);
    setInspectBanner(null);
    setIsHalted(false);
    setLastLatencyMs(null);
  }, []);

  const activeBackend: InferenceBackend = feedSource === "demo" ? "demo" : edgeBackend;
  const canScanNow =
    edgeState === "ready" &&
    (feedSource === "webcam" || (feedSource === "upload" && Boolean(uploadedImageUrl || uploadedVideoUrl)));

  return (
    <div className="min-h-screen bg-[var(--color-steel-950)] text-zinc-100">
      <TopBar
        facilityName={DEFAULT_FACILITY_CONFIG.facilityName}
        beltAction={assessment.beltAction}
        backend={activeBackend}
        fps={fps}
        isHalted={isHalted}
        muted={muted}
        onToggleMute={() => setMuted((prev) => !prev)}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
      />

      <main className="mx-auto flex max-w-[1440px] flex-col gap-5 px-4 py-5 sm:px-6">
        {activeTab === "monitor" && (
          <>
            <MetricStrip assessment={assessment} metrics={metrics} />

            {feedSource !== "demo" && (
              <EdgeModelBar
                modelId={edgeModelId}
                onChangeModel={(id) => {
                  setEdgeModelId(id);
                  if (edgeState === "ready" && edgeVision.currentModelId !== id) {
                    setEdgeState("idle");
                  }
                }}
                backendPref={backendPref}
                onChangeBackendPref={(pref) => {
                  setBackendPref(pref);
                  if (edgeState === "ready" && edgeVision.currentPreference !== pref) {
                    setEdgeState("idle");
                  }
                }}
                engineState={edgeState}
                backend={edgeBackend}
                progressPct={edgeProgressPct}
                progressText={edgeProgressText}
                errorText={edgeErrorText}
                lastLatencyMs={lastLatencyMs}
                autoScan={autoScan}
                onToggleAutoScan={() => setAutoScan((prev) => !prev)}
                onLoadModel={() => void handleLoadEdgeModel()}
                onScanNow={() => void runSingleEdgeInference()}
                canScanNow={canScanNow}
              />
            )}

            {inspectBanner && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-xs text-sky-200">
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 shrink-0" />
                  <span>
                    Selected <strong>{inspectBanner.rawLabel}</strong> (risk{" "}
                    {inspectBanner.riskScore}). Hybrid multimodal <strong>Deep Inspect</strong>{" "}
                    verifier connects here in <strong>Phase 7</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectBanner(null)}
                  className="text-sky-300 underline hover:text-white"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
              <BeltViewport
                feedSource={feedSource}
                onChangeFeedSource={setFeedSource}
                demoCanvasRef={demoCanvasRef}
                videoRef={videoRef}
                imageRef={imageRef}
                uploadedImageUrl={uploadedImageUrl}
                uploadedVideoUrl={uploadedVideoUrl}
                onUploadFile={handleUploadFile}
                onImageLoaded={() => {
                  if (edgeState === "ready") {
                    void runSingleEdgeInference();
                  }
                }}
                detections={liveDetections}
                assessment={assessment}
                isHalted={isHalted}
                onToggleHalt={() => setIsHalted((prev) => !prev)}
                onResetSession={handleResetSession}
                beltSpeed={beltSpeed}
                onChangeBeltSpeed={setBeltSpeed}
                minConfidence={minConfidence}
                onChangeMinConfidence={setMinConfidence}
                onInjectHazard={handleInjectHazard}
                cameraError={cameraError}
                edgeReady={edgeState === "ready"}
              />

              <AlertFeed
                events={events}
                onClear={() => setEvents([])}
                onInspectEvent={(ev) => setInspectBanner(ev)}
              />
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-steel-800)] pt-4 text-[11px] text-zinc-500">
              <span>
                *Avoided cost &amp; downtime figures are configurable planning baselines (line rate:
                ${DEFAULT_FACILITY_CONFIG.downtimeCostPerMinUsd}/min) for triage prioritization.
              </span>
              <span>
                Shortcuts:{" "}
                <kbd className="rounded bg-[var(--color-steel-800)] px-1.5 py-0.5 text-zinc-300">
                  Space
                </kbd>{" "}
                E-Stop ·{" "}
                <kbd className="rounded bg-[var(--color-steel-800)] px-1.5 py-0.5 text-zinc-300">
                  M
                </kbd>{" "}
                Mute Alarm
              </span>
            </footer>
          </>
        )}

        {activeTab === "analytics" && (
          <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] px-6 py-20 text-center">
            <BarChart3 className="h-10 w-10 text-amber-400" />
            <h2 className="text-xl font-bold text-white">DuckDB-WASM SQL Analytics Lab</h2>
            <p className="max-w-lg text-sm text-zinc-400">
              Coming in <strong className="text-amber-300">Phase 6</strong>: live in-browser SQL
              queries over your hazard event stream, contamination trend charts, and 1-click CSV /
              JSON audit export.
            </p>
            <span className="mt-2 rounded-full border border-[var(--color-steel-700)] bg-[var(--color-steel-950)] px-3 py-1 text-xs text-zinc-300 tabular-nums">
              {events.length} session events buffered for SQL ingestion
            </span>
          </section>
        )}

        {activeTab === "benchmarks" && (
          <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)] px-6 py-20 text-center">
            <Gauge className="h-10 w-10 text-sky-400" />
            <h2 className="text-xl font-bold text-white">ML Training &amp; Benchmark Lab</h2>
            <p className="max-w-lg text-sm text-zinc-400">
              Coming in <strong className="text-sky-300">Phase 5</strong>: reproducible Google Colab
              YOLO→ONNX pipeline for ZeroWaste / WaRP / TACO / Li-ion battery datasets, plus real
              precision, recall, mAP, and latency benchmarks.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
