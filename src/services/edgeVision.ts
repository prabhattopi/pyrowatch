import type { InferenceBackend, RawModelDetection } from "../types/hazard";

export type EdgeModelId =
  | "mediapipe/efficientdet-lite0"
  | "Xenova/yolos-tiny"
  | "Xenova/detr-resnet-50";

export type BackendPreference = "auto" | "wasm" | "webgpu";

export interface EdgeModelOption {
  id: EdgeModelId;
  runtime: "mediapipe" | "transformers";
  label: string;
  sizeNote: string;
  speedNote: string;
  description: string;
}

export const EDGE_MODEL_OPTIONS: EdgeModelOption[] = [
  {
    id: "mediapipe/efficientdet-lite0",
    runtime: "mediapipe",
    label: "EfficientDet-Lite0 (Real-Time)",
    sizeNote: "~4.4 MB",
    speedNote: "15–35 FPS CPU",
    description:
      "Google AI Edge INT8 CNN (320×320 XNNPACK). Best for buttery-smooth live webcam tracking with zero GPU needed.",
  },
  {
    id: "Xenova/yolos-tiny",
    runtime: "transformers",
    label: "YOLOS-Tiny (Transformers.js ViT)",
    sizeNote: "~25 MB",
    speedNote: "Static / GPU",
    description: "Vision Transformer via Hugging Face Transformers.js v4 (best with GPU or photo uploads).",
  },
  {
    id: "Xenova/detr-resnet-50",
    runtime: "transformers",
    label: "DETR-ResNet50 (High Accuracy)",
    sizeNote: "~45 MB",
    speedNote: "Static Photos",
    description: "Highest recall for complex, cluttered uploaded conveyor inspection frames.",
  },
];

export type EdgeEngineState = "idle" | "loading" | "ready" | "error";

export interface EdgeProgressEvent {
  status: string;
  file?: string;
  progress?: number;
}

interface MediaPipeDetectionResult {
  detections: Array<{
    categories: Array<{ categoryName: string; score: number }>;
    boundingBox?: { originX: number; originY: number; width: number; height: number };
  }>;
}

interface MediaPipeDetector {
  detect: (source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement) => MediaPipeDetectionResult;
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number,
  ) => MediaPipeDetectionResult;
  setOptions: (options: { scoreThreshold?: number; runningMode?: "IMAGE" | "VIDEO" }) => Promise<void>;
  close: () => void;
}

interface TransformersOutputItem {
  label: string;
  score: number;
  box: { xmin: number; ymin: number; xmax: number; ymax: number };
}

type TransformersDetectorFn = (
  input: unknown,
  options?: { threshold?: number; percentage?: boolean },
) => Promise<TransformersOutputItem[]>;

type RawImageStatic = {
  fromCanvas: (canvas: HTMLCanvasElement) => unknown;
};

const MEDIAPIPE_WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const EFFICIENTDET_INT8_URL =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/latest/efficientdet_lite0.tflite";

export async function detectBestBackend(): Promise<Exclude<InferenceBackend, "demo">> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) {
    return "wasm";
  }
  try {
    const gpu = navigator.gpu as { requestAdapter: () => Promise<unknown> };
    const adapter = await gpu.requestAdapter();
    return adapter ? "webgpu" : "wasm";
  } catch {
    return "wasm";
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function getSourceDimensions(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
): { width: number; height: number } | null {
  if (source instanceof HTMLVideoElement) {
    if (source.readyState < 2 || source.videoWidth === 0 || source.videoHeight === 0) return null;
    return { width: source.videoWidth, height: source.videoHeight };
  }
  if (source instanceof HTMLImageElement) {
    if (!source.complete || source.naturalWidth === 0 || source.naturalHeight === 0) return null;
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  if (source.width === 0 || source.height === 0) return null;
  return { width: source.width, height: source.height };
}

class EdgeVisionService {
  private mpDetector: MediaPipeDetector | null = null;
  private mpMode: "IMAGE" | "VIDEO" = "VIDEO";
  private lastThreshold = 0.4;

  private tfDetector: TransformersDetectorFn | null = null;
  private rawImageCtor: RawImageStatic | null = null;
  private scratchCanvas: HTMLCanvasElement | null = null;

  private loadedModelId: EdgeModelId | null = null;
  private activeBackend: Exclude<InferenceBackend, "demo"> = "wasm";
  private loadedPreference: BackendPreference = "wasm";
  private loadingPromise: Promise<Exclude<InferenceBackend, "demo">> | null = null;

  get backend(): Exclude<InferenceBackend, "demo"> {
    return this.activeBackend;
  }

  get currentModelId(): EdgeModelId | null {
    return this.loadedModelId;
  }

  get currentPreference(): BackendPreference {
    return this.loadedPreference;
  }

  get isMediaPipeActive(): boolean {
    return this.loadedModelId === "mediapipe/efficientdet-lite0" && this.mpDetector !== null;
  }

  get isReady(): boolean {
    return this.mpDetector !== null || this.tfDetector !== null;
  }

  private captureToRawImage(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    maxWidth = 384,
  ): unknown | null {
    const dims = getSourceDimensions(source);
    if (!dims || !this.rawImageCtor) return null;

    const scale = dims.width > maxWidth ? maxWidth / dims.width : 1;
    const targetW = Math.max(1, Math.round(dims.width * scale));
    const targetH = Math.max(1, Math.round(dims.height * scale));

    if (!this.scratchCanvas) {
      this.scratchCanvas = document.createElement("canvas");
    }
    if (this.scratchCanvas.width !== targetW) this.scratchCanvas.width = targetW;
    if (this.scratchCanvas.height !== targetH) this.scratchCanvas.height = targetH;

    const ctx = this.scratchCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(source, 0, 0, targetW, targetH);
    return this.rawImageCtor.fromCanvas(this.scratchCanvas);
  }

  async load(
    modelId: EdgeModelId,
    preference: BackendPreference = "wasm",
    onProgress?: (pct: number, detail: string) => void,
  ): Promise<Exclude<InferenceBackend, "demo">> {
    if (
      this.isReady &&
      this.loadedModelId === modelId &&
      this.loadedPreference === preference
    ) {
      return this.activeBackend;
    }

    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = (async () => {
      if (modelId === "mediapipe/efficientdet-lite0") {
        onProgress?.(15, "Loading Google AI Edge MediaPipe runtime…");
        const mp = await import("@mediapipe/tasks-vision");
        const vision = await mp.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

        const wantGpu =
          preference === "webgpu" ||
          (preference === "auto" && (await detectBestBackend()) === "webgpu");

        const createWithDelegate = async (delegate: "GPU" | "CPU") => {
          onProgress?.(55, `Loading EfficientDet-Lite0 INT8 (~4.4 MB) on ${delegate}…`);
          const detector = await mp.ObjectDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: EFFICIENTDET_INT8_URL,
              delegate,
            },
            runningMode: "VIDEO",
            scoreThreshold: 0.35,
            maxResults: 12,
          });
          return detector as unknown as MediaPipeDetector;
        };

        if (this.mpDetector) {
          this.mpDetector.close();
          this.mpDetector = null;
        }
        this.tfDetector = null;

        try {
          this.mpDetector = await createWithDelegate(wantGpu ? "GPU" : "CPU");
          this.activeBackend = wantGpu ? "webgpu" : "wasm";
        } catch {
          // Graceful fallback to CPU XNNPACK delegate
          this.mpDetector = await createWithDelegate("CPU");
          this.activeBackend = "wasm";
        }

        this.mpMode = "VIDEO";
        this.loadedModelId = modelId;
        this.loadedPreference = preference;
        onProgress?.(100, `EfficientDet-Lite0 ready (${this.activeBackend.toUpperCase()})`);
        return this.activeBackend;
      }

      // Transformers.js v4 fallback / high-accuracy static inspection engine
      const transformers = await import("@huggingface/transformers");
      this.rawImageCtor = transformers.RawImage as unknown as RawImageStatic;
      if (transformers.env) {
        transformers.env.allowLocalModels = false;
      }

      const preferred: Exclude<InferenceBackend, "demo"> =
        preference === "auto" ? await detectBestBackend() : preference;

      const progressCallback = (event: EdgeProgressEvent) => {
        if (!onProgress) return;
        const pct = typeof event.progress === "number" ? Math.round(event.progress) : 0;
        const label = event.file ? `Loading ${event.file.split("/").pop() ?? "model"}` : event.status;
        onProgress(pct, label);
      };

      const tryLoad = async (device: Exclude<InferenceBackend, "demo">) => {
        onProgress?.(5, `Initializing ${device.toUpperCase()} (q8 quantized) runtime…`);
        const pipe = await transformers.pipeline("object-detection", modelId, {
          device,
          dtype: "q8",
          progress_callback: progressCallback,
        });
        return pipe as unknown as TransformersDetectorFn;
      };

      if (this.mpDetector) {
        this.mpDetector.close();
        this.mpDetector = null;
      }

      try {
        this.tfDetector = await tryLoad(preferred);
        this.activeBackend = preferred;
      } catch {
        if (preferred === "webgpu") {
          onProgress?.(10, "WebGPU unavailable — falling back to WASM CPU…");
          this.tfDetector = await tryLoad("wasm");
          this.activeBackend = "wasm";
        } else {
          throw new Error("Failed to initialize browser object-detection model.");
        }
      }

      this.loadedModelId = modelId;
      this.loadedPreference = preference;
      onProgress?.(100, `Model ready on ${this.activeBackend.toUpperCase()}`);
      return this.activeBackend;
    })();

    try {
      return await this.loadingPromise;
    } finally {
      this.loadingPromise = null;
    }
  }

  async detect(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    threshold: number,
  ): Promise<{ detections: RawModelDetection[]; latencyMs: number }> {
    const dims = getSourceDimensions(source);
    if (!dims) return { detections: [], latencyMs: 0 };

    // Fast path: Google MediaPipe EfficientDet-Lite0 (~25–65 ms on CPU!)
    if (this.mpDetector) {
      const desiredMode: "IMAGE" | "VIDEO" = source instanceof HTMLVideoElement ? "VIDEO" : "IMAGE";
      if (this.mpMode !== desiredMode || Math.abs(this.lastThreshold - threshold) > 0.01) {
        await this.mpDetector.setOptions({
          runningMode: desiredMode,
          scoreThreshold: threshold,
        });
        this.mpMode = desiredMode;
        this.lastThreshold = threshold;
      }

      const started = performance.now();
      const result =
        desiredMode === "VIDEO" && source instanceof HTMLVideoElement
          ? this.mpDetector.detectForVideo(source, started)
          : this.mpDetector.detect(source);
      const latencyMs = Math.round(performance.now() - started);

      const detections: RawModelDetection[] = [];
      for (const item of result.detections) {
        const top = item.categories[0];
        const bbox = item.boundingBox;
        if (!top || !bbox) continue;
        detections.push({
          label: top.categoryName,
          score: top.score,
          box: {
            xmin: clamp01(bbox.originX / dims.width),
            ymin: clamp01(bbox.originY / dims.height),
            xmax: clamp01((bbox.originX + bbox.width) / dims.width),
            ymax: clamp01((bbox.originY + bbox.height) / dims.height),
          },
        });
      }

      return { detections, latencyMs };
    }

    // Transformers.js ViT path (static images / GPU)
    if (!this.tfDetector) return { detections: [], latencyMs: 0 };
    const rawImage = this.captureToRawImage(source, 384);
    if (!rawImage) return { detections: [], latencyMs: 0 };

    const started = performance.now();
    const raw = await this.tfDetector(rawImage, { threshold, percentage: true });
    const latencyMs = Math.round(performance.now() - started);

    const detections: RawModelDetection[] = (Array.isArray(raw) ? raw : []).map((item) => ({
      label: item.label,
      score: item.score,
      box: {
        xmin: clamp01(item.box.xmin),
        ymin: clamp01(item.box.ymin),
        xmax: clamp01(item.box.xmax),
        ymax: clamp01(item.box.ymax),
      },
    }));

    return { detections, latencyMs };
  }
}

export const edgeVision = new EdgeVisionService();
