import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vitest/config";

const isolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function coopCoep(): Plugin {
  return {
    name: "coop-coep",
    configureServer(server) {
      server.middlewares.use((_req, res, next) => {
        for (const [key, value] of Object.entries(isolationHeaders)) {
          res.setHeader(key, value);
        }
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((_req, res, next) => {
        for (const [key, value] of Object.entries(isolationHeaders)) {
          res.setHeader(key, value);
        }
        next();
      });
    },
  };
}

function viteBase(): string {
  const raw = process.env.BASE_PATH;
  if (!raw || raw === "./") return "./";
  return raw.endsWith("/") ? raw : `${raw}/`;
}

export default defineConfig({
  base: viteBase(),
  plugins: [react(), coopCoep()],
  optimizeDeps: {
    exclude: [
      "@gorules/zen-engine",
      "@gorules/zen-engine-wasm32-wasip1",
      "@napi-rs/wasm-runtime",
      "@napi-rs/async-runtime",
      "@emnapi/core",
      "@emnapi/runtime",
    ],
  },
  resolve: {
    dedupe: ["@emnapi/core", "@emnapi/runtime", "@napi-rs/wasm-runtime"],
  },
  build: {
    target: "es2022",
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        edges: fileURLToPath(new URL("./edges.html", import.meta.url)),
      },
    },
  },
  esbuild: { target: "es2022" },
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders, port: 4173, allowedHosts: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
