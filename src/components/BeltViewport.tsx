import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Upload,
  Play,
  Square,
  RotateCcw,
  Film,
  Zap,
  AlertOctagon,
  Sliders,
} from "lucide-react";
import { DetectionOverlay } from "./DetectionOverlay";
import type { MappedDetection, RiskAssessment } from "../types/hazard";
import type { DemoItemKind } from "../features/scanner/demoBelt";

export type FeedSource = "demo" | "webcam" | "upload";

interface BeltViewportProps {
  feedSource: FeedSource;
  onChangeFeedSource: (source: FeedSource) => void;
  demoCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  imageRef: React.RefObject<HTMLImageElement | null>;
  uploadedImageUrl: string | null;
  uploadedVideoUrl: string | null;
  onUploadFile: (file: File) => void;
  onImageLoaded?: () => void;
  detections: MappedDetection[];
  assessment: RiskAssessment;
  isHalted: boolean;
  onToggleHalt: () => void;
  onResetSession: () => void;
  beltSpeed: number;
  onChangeBeltSpeed: (speed: number) => void;
  minConfidence: number;
  onChangeMinConfidence: (val: number) => void;
  onInjectHazard: (kind: DemoItemKind) => void;
  cameraError: string | null;
  edgeReady: boolean;
}

const QUICK_INJECT: { label: string; kind: DemoItemKind; tone: string }[] = [
  {
    label: "+ Li-ion Cell",
    kind: "li_ion_pouch",
    tone: "border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25",
  },
  {
    label: "+ Vape Stick",
    kind: "vape_stick",
    tone: "border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/20",
  },
  {
    label: "+ Aerosol Can",
    kind: "aerosol_can",
    tone: "border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25",
  },
  {
    label: "+ Tangler Film",
    kind: "plastic_bag",
    tone: "border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25",
  },
  {
    label: "+ Powerbank",
    kind: "powerbank",
    tone: "border-orange-500/40 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25",
  },
];

export function BeltViewport({
  feedSource,
  onChangeFeedSource,
  demoCanvasRef,
  videoRef,
  imageRef,
  uploadedImageUrl,
  uploadedVideoUrl,
  onUploadFile,
  onImageLoaded,
  detections,
  assessment,
  isHalted,
  onToggleHalt,
  onResetSession,
  beltSpeed,
  onChangeBeltSpeed,
  minConfidence,
  onChangeMinConfidence,
  onInjectHazard,
  cameraError,
  edgeReady,
}: BeltViewportProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Sync video element when switching uploaded video or webcam
  useEffect(() => {
    const video = videoRef.current;
    if (!video || feedSource !== "upload" || !uploadedVideoUrl) return;
    video.srcObject = null;
    video.src = uploadedVideoUrl;
    video.loop = true;
    void video.play().catch(() => {
      /* Autoplay may wait for user interaction */
    });
  }, [feedSource, uploadedVideoUrl, videoRef]);

  const handleFileChange = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    onUploadFile(file);
  };

  return (
    <section className="flex flex-col overflow-hidden rounded-xl border border-[var(--color-steel-800)] bg-[var(--color-steel-900)]">
      {/* Feed Source Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-steel-800)] px-4 py-2.5">
        <div className="flex items-center gap-1 rounded-lg border border-[var(--color-steel-800)] bg-[var(--color-steel-950)] p-1">
          <button
            type="button"
            onClick={() => onChangeFeedSource("demo")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              feedSource === "demo"
                ? "bg-amber-500/20 text-amber-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            Demo Belt
          </button>
          <button
            type="button"
            onClick={() => onChangeFeedSource("webcam")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              feedSource === "webcam"
                ? "bg-sky-500/20 text-sky-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Webcam
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeFeedSource("upload");
              if (!uploadedImageUrl && !uploadedVideoUrl) {
                fileInputRef.current?.click();
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              feedSource === "upload"
                ? "bg-emerald-500/20 text-emerald-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Feed
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={(e) => handleFileChange(e.target.files)}
            className="hidden"
          />
        </div>

        <div className="flex items-center gap-2 text-[11px] text-zinc-400">
          <Sliders className="h-3.5 w-3.5 text-zinc-500" />
          <label htmlFor="conf-slider" className="whitespace-nowrap">
            Min Conf: <strong className="text-zinc-200 tabular-nums">{Math.round(minConfidence * 100)}%</strong>
          </label>
          <input
            id="conf-slider"
            type="range"
            min={0.2}
            max={0.95}
            step={0.05}
            value={minConfidence}
            onChange={(e) => onChangeMinConfidence(Number(e.target.value))}
            className="h-1.5 w-20 accent-amber-400"
          />
        </div>
      </div>

      {/* Main Feed Surface */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFileChange(e.dataTransfer.files);
        }}
        className={`relative aspect-video w-full overflow-hidden bg-[var(--color-steel-950)] ${
          isDragging ? "ring-2 ring-amber-400 ring-inset" : ""
        }`}
      >
        {/* Demo Conveyor Canvas */}
        <canvas
          ref={demoCanvasRef}
          width={960}
          height={540}
          className={`h-full w-full object-cover ${feedSource === "demo" ? "block" : "hidden"}`}
        />

        {/* Webcam / Uploaded Video */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${
            feedSource === "webcam" || (feedSource === "upload" && uploadedVideoUrl)
              ? "block"
              : "hidden"
          }`}
        />

        {/* Uploaded Static Image */}
        {feedSource === "upload" && uploadedImageUrl && !uploadedVideoUrl && (
          <img
            ref={imageRef}
            src={uploadedImageUrl}
            onLoad={onImageLoaded}
            alt="Uploaded waste inspection frame"
            className="h-full w-full object-contain"
          />
        )}

        {/* Empty Upload Prompt */}
        {feedSource === "upload" && !uploadedImageUrl && !uploadedVideoUrl && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <Upload className="h-10 w-10 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-300">
              Drop a conveyor video (MP4/WebM) or frame photo (JPG/PNG)
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              Choose Media File
            </button>
          </div>
        )}

        {/* Webcam Error Fallback */}
        {feedSource === "webcam" && cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/90 p-6 text-center">
            <Camera className="h-8 w-8 text-amber-400" />
            <p className="text-sm font-semibold text-zinc-100">Camera unavailable</p>
            <p className="max-w-sm text-xs text-zinc-400">{cameraError}</p>
            <button
              type="button"
              onClick={() => onChangeFeedSource("demo")}
              className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
            >
              Return to Demo Belt
            </button>
          </div>
        )}

        {/* Live Bounding-Box Overlay */}
        <DetectionOverlay detections={detections} />

        {/* Emergency Stop Overlay Banner */}
        {isHalted && (
          <div className="pointer-events-none absolute inset-x-4 top-4 flex items-center justify-center gap-2 rounded-lg border border-red-500/70 bg-red-950/85 px-4 py-2 text-xs font-bold tracking-wider text-red-200 uppercase backdrop-blur">
            <AlertOctagon className="h-4 w-4 animate-pulse" />
            Conveyor Halted — Operator E-Stop Active (Press Space to Resume)
          </div>
        )}
      </div>

      {/* Live Operator Recommendation Bar */}
      <div
        className={`flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs ${
          assessment.beltAction === "EMERGENCY_STOP" || isHalted
            ? "border-red-500/40 bg-red-500/10 text-red-200"
            : assessment.beltAction === "PAUSE_INSPECT"
              ? "border-orange-500/35 bg-orange-500/10 text-orange-200"
              : assessment.beltAction === "MONITOR"
                ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                : "border-[var(--color-steel-800)] bg-[var(--color-steel-950)]/60 text-emerald-300"
        }`}
      >
        <span className="truncate font-medium">{assessment.recommendation}</span>
        <span className="shrink-0 text-[11px] text-zinc-400 tabular-nums">
          {detections.length} objects in frame
        </span>
      </div>

      {/* Transport & Hazard Injector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-steel-800)] bg-[var(--color-steel-950)]/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleHalt}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold tracking-wide uppercase transition ${
              isHalted
                ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                : "border-red-500/60 bg-red-500/20 text-red-200 hover:bg-red-500/30"
            }`}
          >
            {isHalted ? <Play className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
            {isHalted ? "Resume Belt" : "E-Stop (Space)"}
          </button>

          <button
            type="button"
            onClick={onResetSession}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-steel-700)] bg-[var(--color-steel-900)] px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-[var(--color-steel-800)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          {feedSource === "demo" && (
            <div className="hidden items-center gap-1.5 pl-2 text-[11px] text-zinc-400 sm:flex">
              <span>Speed:</span>
              {[0.6, 1, 1.8].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onChangeBeltSpeed(spd)}
                  className={`rounded px-2 py-1 font-medium tabular-nums transition ${
                    beltSpeed === spd
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-[var(--color-steel-900)] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          )}
        </div>

        {feedSource === "demo" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              <Zap className="h-3 w-3 text-amber-400" />
              Test Drop:
            </span>
            {QUICK_INJECT.map((btn) => (
              <button
                key={btn.kind}
                type="button"
                onClick={() => onInjectHazard(btn.kind)}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${btn.tone}`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="text-[11px] text-zinc-400">
            {edgeReady ? (
              <span>
                Live <strong className="text-emerald-300">Edge AI active</strong> — detections run
                locally in your browser.
              </span>
            ) : (
              <span>
                Click <strong className="text-sky-300">Load Edge AI Model</strong> above to run
                real-time detection locally.
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
