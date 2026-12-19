/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Industry note:
// - Cross-Origin-Opener-Policy & Cross-Origin-Embedder-Policy unlock SharedArrayBuffer
//   so ONNX Runtime Web & DuckDB-WASM can run multi-threaded inside the browser.
// - `credentialless` (instead of `require-corp`) avoids blocking CORS-safe external assets.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
  preview: {
    port: 4173,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
  worker: {
    format: "es",
  },
  optimizeDeps: {
    // Prevent Vite from pre-bundling large WASM runtime loaders prematurely
    exclude: ["@huggingface/transformers", "onnxruntime-web", "@duckdb/duckdb-wasm"],
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
