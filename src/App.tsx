import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Gauge, Info } from "lucide-react";
import {
  AlertDeduplicator,
  DEFAULT_FACILITY_CONFIG,
  assessFrameRisk,
  createSessionMetrics,
  estimateAvoidedImpact,
  mapDetectionsToHazards,
} from "./domain";
import { soundAlarm } from "./services/soundAlarm";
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
import { AlertFeed } from "./components/AlertFeed";
import type { HazardEvent, MappedDetection } from "./types/hazard";

let nextEventCounter = 1;

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("monitor");
  const [feedSource, setFeedSource] = useState<FeedSource>("demo");
  const [isHalted, setIsHalted] = useState(false);
  const [muted, setMuted] = useState(true);
  const [beltSpeed, setBeltSpeed] = useState(1);
  const [minConfidence, setMinConfidence] = useState(0.5);
  const [fps, setFps] = useState(60);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);

  const [liveDetections, setLiveDetections] = useState<MappedDetection[]>([]);
  const [events, setEvents] = useState<HazardEvent[]>([]);
  const [totalItemsEvaluated, setTotalItemsEvaluated] = useState(0);
  const [inspectBanner, setInspectBanner] = useState<HazardEvent | null>(null);

  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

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
          if (!item.counted && item.x >= 0.52) {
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

        if (!haltedRef.current) {
          const wallNow = Date.now();
          const newHazards = dedupRef.current.filterNewHazards(mapped, wallNow);
          if (newHazards.length > 0) {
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
                backend: "demo",
              };
            });

            const worst = built.some((e) => e.severity === "critical")
              ? "critical"
              : built.some((e) => e.severity === "high")
                ? "high"
                : "warning";
            soundAlarm.trigger(worst, mutedRef.current);

            setEvents((prev) => [...built, ...prev].slice(0, 120));
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [feedSource]);

  const handleInjectHazard = useCallback((kind: DemoItemKind) => {
    beltItemsRef.current.push(spawnBeltItem(kind, 0.08));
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
    beltItemsRef.current = createInitialBeltItems();
    setEvents([]);
    setTotalItemsEvaluated(0);
    setInspectBanner(null);
    setIsHalted(false);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--color-steel-950)] text-zinc-100">
      <TopBar
        facilityName={DEFAULT_FACILITY_CONFIG.facilityName}
        beltAction={assessment.beltAction}
        backend="demo"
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
                uploadedImageUrl={uploadedImageUrl}
                uploadedVideoUrl={uploadedVideoUrl}
                onUploadFile={handleUploadFile}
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
                Shortcuts: <kbd className="rounded bg-[var(--color-steel-800)] px-1.5 py-0.5 text-zinc-300">Space</kbd>{" "}
                E-Stop · <kbd className="rounded bg-[var(--color-steel-800)] px-1.5 py-0.5 text-zinc-300">M</kbd>{" "}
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
