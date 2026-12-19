# PyroWatch Architecture

PyroWatch is a **local-first, hybrid Edge-AI** early-warning system designed for Material Recovery Facility (MRF) intake lines.

## High-Level Data Flow

```mermaid
flowchart LR
  Input["Input Stream (Webcam / Video / Built-in Demo Belt)"] --> Worker["Edge Vision Engine (Web Worker + WebGPU/WASM)"]
  Worker --> Mapper["Hazard Taxonomy Mapper (Battery / E-Waste / Tangler)"]
  Mapper --> Risk["Risk & Cooldown Engine (Fire Score + Dedup)"]
  Risk --> UI["Control-Room UI (Live Boxes + E-Stop + Alarm)"]
  Risk --> DB["DuckDB-WASM (In-Browser SQL Event Ledger)"]
  UI -->|"On-demand only"| Verify["Optional Hybrid Verifier (Gemini / OpenRouter)"]
  DB --> Export["CSV / JSON Incident Audit Export"]
```

## Key Architectural Decisions (ADRs)

1. **Client-Side First (Vite + React 19 + TS Strict):** Eliminates SSR hydration conflicts with `WebGPU`, `ONNX Runtime Web`, `Canvas`, and `DuckDB-WASM`.
2. **COOP/COEP (`credentialless`) Headers:** Enables `SharedArrayBuffer` for multi-threaded WASM inference and DuckDB analytics without breaking CORS-friendly assets.
3. **Pure Domain Layer (`src/domain/`):** Keeps risk scoring, cost calculation, and alert deduplication framework-free and 100% unit-testable with Vitest.
4. **Zero-Key Demo Guarantee:** Core real-time detection and SQL analytics run completely offline in the browser — optional cloud verification degrades gracefully if no API key is configured.
