import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

// ─── Micro-packages merged to avoid HTTP/2 request overhead ───────────────────
const TINY_PACKAGES = [
  // original
  "clsx", "tslib", "uuid", "tiny-invariant",
  "react-is", "use-sync-external-store", "raf",
  // from build log (all under 2 KB gzip)
  "redux-thunk",
  "react-virtual",
  "performance-now",
  "internmap",
  "runtime",
  "react-redux",
  "d3-path",
  "d3-interpolate",
  "reselect",
  "eventemitter3",
  "router",
];

// ─── Heavy chunks excluded from PWA precache ──────────────────────────────────
// Pattern must include the hash wildcard: assets/vendor-NAME-*.js
const HEAVY_CHUNKS = [
  "vendor-jspdf",
  "vendor-docx",
  "vendor-html2canvas",
  "vendor-charts",
  "vendor-canvg",   // jspdf's SVG dep — pulled in transitively
  "vendor-gsap",
  "vendor-excel",
];

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        // Exclude heavy non-critical chunks from precache.
        // Vite hashes filenames (vendor-jspdf-XXXXX.js) so the pattern
        // must include the wildcard before .js — without it the glob
        // silently misses every file and precaches everything.
        globIgnores: HEAVY_CHUNKS.map((name) => `assets/${name}-*.js`),

        runtimeCaching: [
          {
            // Heavy libs cache themselves on first actual use (CacheFirst).
            // 30-day expiry — safe because Vite content-hashes the filenames.
            urlPattern: ({ url }) =>
              HEAVY_CHUNKS.some((name) => url.pathname.includes(name)),
            handler: "CacheFirst",
            options: {
              cacheName: "heavy-libraries",
              expiration: {
                maxEntries: 15,
                maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
              },
            },
          },
        ],
      },
    }),
  ],

  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },

  build: {
    // Target modern browsers — eliminates the vendor-core-js polyfill bundle
    // (~18 KB gzip). Supports Chrome 85+, Safari 14+, Firefox 79+.
    target: "es2020",

    // Once splits are correct no chunk should exceed 500 KB.
    // Keep at 500 (Vite default) so warnings surface real problems.
    chunkSizeWarningLimit: 500,

    // Automatically injects <link rel="modulepreload"> for critical chunks
    // so the browser fetches vendor-react before it discovers them via parsing.
    modulePreload: { polyfill: true },

    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;

          const match = id.match(/node_modules\/(?:@[^\/]+\/)?([^\/]+)/);
          const pkg = match ? match[1] : "vendor";

          // ── CRITICAL / EAGER ── loaded on every route ──────────────────
          if (
            ["react", "react-dom", "react-router", "react-router-dom", "scheduler"].includes(pkg)
          ) return "vendor-react";

          if (["@tanstack", "tanstack"].some((n) => pkg.includes(n)))
            return "vendor-tanstack";

          // Supabase ecosystem — all lazy after auth bootstrap
          if (
            pkg.includes("supabase") ||
            ["postgrest-js", "realtime-js", "storage-js", "functions-js", "auth-js"].includes(pkg)
          ) return "vendor-supabase";

          // ── HEAVY / LAZY ── excluded from PWA precache ─────────────────
          // These must only be imported via dynamic import() in the app.
          // e.g. const { jsPDF } = await import('jspdf')
          if (["jspdf", "jspdf-autotable", "dompurify"].includes(pkg))
            return "vendor-jspdf";

          if (pkg === "docx")
            return "vendor-docx";

          if (pkg === "html2canvas" || pkg === "html2canvas-pro")
            return "vendor-html2canvas";

          // canvg is a transitive dep of jspdf (SVG rendering).
          // Isolate it so it stays out of the eager load path.
          if (pkg === "canvg" || pkg === "svgcanvas")
            return "vendor-canvg";

          if (["recharts", "d3", "d3-shape", "d3-scale", "victory-vendor"].includes(pkg))
            return "vendor-charts";

          if (["xlsx", "sheetjs", "exceljs"].includes(pkg))
            return "vendor-excel";

          // GSAP — animations are non-critical; isolate and exclude from precache
          if (pkg === "gsap")
            return "vendor-gsap";

          // ── UTILITIES ──────────────────────────────────────────────────
          if (["lodash", "lodash-es", "moment", "dayjs", "date-fns", "es-toolkit"].includes(pkg))
            return "vendor-utils";

          // State management — small but used everywhere, keep together
          if (["redux", "redux-toolkit", "toolkit", "immer"].includes(pkg))
            return "vendor-state";

          // ── MICRO-PACKAGES → merged to reduce HTTP/2 request count ─────
          if (TINY_PACKAGES.includes(pkg))
            return "vendor-tiny";

          // Catch-all: each remaining package gets its own chunk
          return `vendor-${pkg}`;
        },
      },
    },
  },
});