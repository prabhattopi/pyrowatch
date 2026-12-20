# PyroWatch

![PyroWatch — Browser-Edge AI Early-Warning Engine for Recycling Lines](./docs/pyrowatch-thumbnail.svg)

> **Real-time, browser-edge AI early-warning engine** that detects hidden **lithium-ion batteries**, **pressurized canisters**, **e-waste hazards**, and **machinery tanglers** on single-stream recycling intake lines — before they trigger fires or shut down sorting plants.

Built for **Arbiter Hacks V1 — Theme Track: Rethinking Waste**.

![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)
![React 19](https://img.shields.io/badge/React-19-38bdf8.svg)
![Vite 8](https://img.shields.io/badge/Vite-8-a855f7.svg)
![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-3178c6.svg)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind-v4-06b6d4.svg)
![Edge AI](https://img.shields.io/badge/Edge_AI-MediaPipe_%2B_Transformers.js_v4-10b981.svg)
![DuckDB-WASM](https://img.shields.io/badge/Analytics-DuckDB--WASM-f59e0b.svg)

---

## The Problem
Single-stream Material Recovery Facilities (MRFs) face a severe operational and safety crisis:
- **Orphan Lithium-Ion Batteries:** Rechargeable electronics (vapes, phones, pouch cells, powerbanks) thrown into curbside bins undergo crushing and baling, triggering **thermal runaway and thousands of facility fires annually** globally.
- **Tanglers & Contamination:** Plastic bags, shrink wrap, and cords jam rotating screens while single-stream recycling suffers **15–25% baseline contamination** and **~$150–$225/ton** processing costs.

## What PyroWatch Does
1. **3-Mode Live Intake Monitor:** Run immediately via the built-in **animated MRF Conveyor Belt** (with 1-click hazard injectors), a **live Webcam**, or **uploaded video/image feeds**.
2. **Dual-Runtime Browser Edge AI (Zero Server GPU):**
   - **Real-Time Default:** Google AI Edge **MediaPipe `EfficientDet-Lite0` INT8** (~4.4 MB, XNNPACK SIMD) — achieved a **~48× real-world speedup on laptop CPU** (`4,145 ms` → **`86 ms`** / `9–13 FPS`) compared to a ViT baseline!
   - **Static High-Accuracy Mode:** **Hugging Face Transformers.js v4** (`YOLOS-Tiny` / `DETR-ResNet50`) lazy-loaded on demand.
   - **Honest Labeling:** COCO-80 proxy mappings are explicitly tagged **`PROXY`**; custom fine-tuned MRF classes map as **`DIRECT`**.
3. **Industrial Tracking & Risk Math (`src/domain/`):**
   - **Noisy-OR Risk Engine** computing frame risk (`0–100`), separate `fireHazardIndex`, and actionable states (`RUN` / `MONITOR` / `PAUSE_INSPECT` / `EMERGENCY_STOP`).
   - **`TemporalBoxTracker`** (EMA smoothing + 650 ms hold-over TTL) eliminates single-frame bounding-box flicker.
   - **`AlertDeduplicator`** (persistent `trackId` + IoU cooldown) prevents alert storms on moving belts.
4. **Live DuckDB-WASM SQL Analytics Lab:** Runs real OLAP SQL queries right in the browser over captured hazard events (`hazards` table), renders shift breakdown charts, and exports RFC-4180 **CSV / JSON** compliance audits.
5. **Hybrid Deep Inspect Modal:** Every flagged alert opens with its **live captured frame snapshot**, deterministic offline **Safety Triage Playbook** (zero API key required!), and optional **Gemini 2.0 Flash** multimodal verification.
6. **Reproducible ML Training Pipeline (`ml/`):** Free Google Colab T4 notebook (`YOLO11n → ONNX opset 17`) + `ml/evaluate.py` + honest `metrics.json` report importer inside the **ML Benchmarks** tab (zero fabricated accuracy numbers!).

## Architecture
See [docs/architecture.md](./docs/architecture.md) for the Mermaid dataflow diagram and ADRs, and [docs/colab-training-guide.md](./docs/colab-training-guide.md) for the step-by-step custom YOLO11n training guide.

## Quick Start (Local)
```bash
npm install
npm run dev
```
Open `http://localhost:5173`. (COOP/COEP `credentialless` headers enable `window.crossOriginIsolated === true` for multi-threaded WASM & DuckDB!)

## Verification Suite
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Project Structure
```text
pyrowatch/
├── .github/workflows/ci.yml        # Automated typecheck, lint, test & build CI
├── docs/
│   ├── architecture.md             # System flow & ADRs
│   └── colab-training-guide.md     # Step-by-step free Colab YOLO11n→ONNX guide
├── ml/
│   ├── train_pyrowatch_yolo.ipynb  # Colab T4 fine-tuning & ONNX export notebook
│   ├── evaluate.py                 # Standalone validation & metrics.json exporter
│   ├── data_template.yaml          # Exact 6-class taxonomy matching TS domain
│   └── requirements.txt
├── public/
│   ├── _headers                    # Cloudflare Pages COOP/COEP headers
│   └── favicon.svg
└── src/
    ├── components/                 # TopBar, MetricStrip, BeltViewport, Overlay, AlertFeed, Modal
    ├── domain/                     # Taxonomy, Noisy-OR risk engine, IoU dedup, EMA tracker + tests
    ├── features/                   # Demo belt simulator, AnalyticsTab, BenchmarkTab
    ├── services/                   # Dual-runtime Edge AI, DuckDB-WASM, Deep Inspect, Alarm
    └── types/                      # Shared TypeScript contracts
```

## Deployment (Cloudflare Workers Static Assets / Pages — Free Tier)
- Includes [`wrangler.jsonc`](./wrangler.jsonc) configured for `./dist` with SPA routing so **`npx wrangler deploy`** works out of the box.
- Build command: `npm run build`
- Build output directory: `dist`
- Oversized local ORT `.wasm` (>24 MiB) is automatically pruned by `vite.config.ts` so every deployed static asset stays well under Cloudflare's 25 MiB per-file limit.

## Optional Environment Variables
Copy `.env.example` to `.env.local` if you want to configure:
- `VITE_GEMINI_API_KEY` — optional multimodal verification inside **Deep Inspect** (kept out of Git!).
- `VITE_CUSTOM_MODEL_URL` — optional hosted custom `.onnx` model URL.

## License
[MIT](./LICENSE)
