# PyroWatch

> Real-time, browser-edge AI early-warning engine for detecting hidden **lithium-ion batteries**, **e-waste fire hazards**, and **machinery tanglers** on single-stream recycling intake lines.

Built for **Arbiter Hacks V1 — Theme Track: Rethinking Waste**.

## Why PyroWatch?
Single-stream recycling facilities (MRFs) face two costly operational crises:
1. **Orphan Lithium-Ion Batteries:** Rechargeable electronics tossed into curbside bins trigger thermal runaway and facility fires when crushed or baled.
2. **Tanglers & Contamination:** Plastic films, bags, and cables wrap around rotating screens, forcing manual shutdowns and driving 15–25% contamination rates.

PyroWatch turns any browser + standard webcam or intake video feed into a low-latency hazard detection, risk-scoring, and SQL incident-audit workstation — with **zero server GPU cost** and **100% local privacy**.

## Tech Stack (Latest Free Ecosystem)
- **Frontend:** Vite + React 19 + TypeScript (Strict) + Tailwind CSS v4
- **Edge AI:** `@huggingface/transformers` + `onnxruntime-web` (WebGPU with WASM fallback)
- **In-Browser Analytics:** DuckDB-WASM (SQL over live hazard events)
- **Testing & CI:** Vitest + ESLint + Prettier + GitHub Actions
- **Deployment:** Cloudflare Pages (Free tier, unlimited bandwidth)

## Quick Start
```bash
npm install
npm run dev
```

## Verification Commands
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Project Structure
```text
pyrowatch/
├── .github/workflows/ci.yml   # Automated CI verification
├── docs/architecture.md       # System diagram & ADRs
├── ml/                        # Dataset guide & Colab YOLO→ONNX pipeline (Phase 5)
├── public/_headers            # Cloudflare Pages COOP/COEP headers
└── src/
    ├── components/            # Shared UI components
    ├── domain/                # Pure hazard taxonomy, risk math & unit tests
    ├── features/              # Scanner, Analytics, Benchmark, Deep-Inspect modules
    ├── services/              # Edge AI worker, DuckDB client, optional cloud verifier
    └── types/                 # Shared TypeScript contracts
```

## License
[MIT](./LICENSE)
