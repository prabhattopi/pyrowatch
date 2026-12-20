/// <reference types="vitest/config" />
import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Cloudflare Pages free tier rejects individual static files larger than 25 MiB.
 * MediaPipe's runtime loads from CDN (~4.4 MB model) and Transformers.js can fetch
 * ORT WASM from CDN when absent, so pruning oversized >24 MiB local WASM artifacts
 * ensures smooth first-try edge deployments.
 */
function pruneOversizedWasm(): Plugin {
  return {
    name: "prune-oversized-wasm",
    apply: "build",
    closeBundle() {
      const assetsDir = join(process.cwd(), "dist", "assets");
      try {
        for (const file of readdirSync(assetsDir)) {
          if (!file.endsWith(".wasm")) continue;
          const fullPath = join(assetsDir, file);
          const sizeBytes = statSync(fullPath).size;
          if (sizeBytes > 24 * 1024 * 1024) {
            rmSync(fullPath);
            console.log(
              `[prune-oversized-wasm] Removed ${file} (${(sizeBytes / 1024 / 1024).toFixed(1)} MB) for Cloudflare Pages 25 MiB limit.`,
            );
          }
        }
      } catch {
        // Ignore when dist/assets does not exist
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pruneOversizedWasm()],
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
    exclude: ["@huggingface/transformers", "onnxruntime-web", "@duckdb/duckdb-wasm"],
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
