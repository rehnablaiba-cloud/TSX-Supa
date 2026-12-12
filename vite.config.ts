import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

// ─── Micro-packages merged to avoid HTTP/2 request overhead ───────────────────
// Do NOT include any package that depends on React.
// react-is, use-sync-external-store, react-redux, router caused a circular
// chunk crash when merged here — they live in vendor-react instead.
const TINY_PACKAGES = [
  "clsx", "tslib", "uuid", "tiny-invariant",
  "raf", "performance-now", "internmap",
  "eventemitter3", "d3-path", "d3-interpolate",
];

// Heavy chunks excluded from PWA precache.
// Used in manifestTransforms (operates on resolved URLs, not globs —
// more reliable than globIgnores which depends on fast-glob path resolution).
const HEAVY_CHUNK_NAMES = [
  "vendor-jspdf",
  "vendor-docx",
  "vendor-html2canvas",
  "vendor-charts",
  "vendor-canvg",
  "vendor-gsap",
  "vendor-excel",
];

export default defineConfig({
  plugins: [
    react(),
    ...(process.env.TESTPRO_ANDROID === '1' ? [] : [VitePWA({
      registerType: "autoUpdate",
      workbox: {
        // manifestTransforms runs AFTER workbox enumerates all files.
        // It receives the full resolved manifest and filters it directly —
        // no glob matching involved, so no path resolution edge cases.
        // This is why it works when globIgnores silently fails.
        manifestTransforms: [
          (entries) => ({
            manifest: entries.filter(
              (entry) =>
                !HEAVY_CHUNK_NAMES.some((name) => entry.url.includes(name))
            ),
            warnings: [],
          }),
        ],
        runtimeCaching: [
          {
            // CRITICAL: this function is serialized into sw.js by workbox.
            // It runs in the service worker scope — HEAVY_CHUNK_NAMES from
            // vite.config.ts does NOT exist there. Array must be inlined.
            urlPattern: ({ url }) =>
              [
                "vendor-jspdf",
                "vendor-docx",
                "vendor-html2canvas",
                "vendor-charts",
                "vendor-canvg",
                "vendor-gsap",
                "vendor-excel",
              ].some((name) => url.pathname.includes(name)),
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
    })]),
  ],

  // ─── Build-time constants ────────────────────────────────────────────────
  // Cloudflare Pages sets CF_PAGES_COMMIT_SHA and CF_PAGES_BRANCH automatically
  // on every deploy — no dashboard config needed.
  // In local dev all four fall back to safe defaults so no ReferenceError fires.
  define: {
    __COMMIT_SHA__:  JSON.stringify(process.env.CF_PAGES_COMMIT_SHA  ?? "local"),
    __CF_BRANCH__:   JSON.stringify(process.env.CF_PAGES_BRANCH      ?? "dev"),
    __BUILD_TIME__:  JSON.stringify(new Date().toISOString()),
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version  ?? "0.0.0"),
  },

  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },

  build: {
    // es2020 eliminates core-js polyfills for modern API targets.
    // If vendor-core-js still appears after this, a .browserslistrc or
    // browserslist field in package.json is overriding this setting —
    // add the .browserslistrc file from this output to fix that.
    target: "es2020",
    chunkSizeWarningLimit: 500,
    modulePreload: { polyfill: true },

    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;

          const match = id.match(/node_modules\/(?:@[^\/]+\/)?([^\/]+)/);
          const pkg = match ? match[1] : "vendor";

          // ── CRITICAL / EAGER ───────────────────────────────────────────
          if (
            [
              "react", "react-dom", "react-router", "react-router-dom",
              "scheduler", "react-is", "use-sync-external-store",
              "react-redux", "router",
            ].includes(pkg)
          ) return "vendor-react";

          if (["@tanstack", "tanstack"].some((n) => pkg.includes(n)))
            return "vendor-tanstack";

          if (
            pkg.includes("supabase") ||
            ["postgrest-js", "realtime-js", "storage-js",
             "functions-js", "auth-js"].includes(pkg)
          ) return "vendor-supabase";

          // ── HEAVY / LAZY ── excluded from PWA precache ─────────────────
          if (["jspdf", "jspdf-autotable", "dompurify"].includes(pkg))
            return "vendor-jspdf";

          if (pkg === "docx") return "vendor-docx";

          if (pkg === "html2canvas" || pkg === "html2canvas-pro")
            return "vendor-html2canvas";

          if (pkg === "canvg" || pkg === "svgcanvas")
            return "vendor-canvg";

          if (
            ["recharts", "d3", "d3-shape", "d3-scale", "victory-vendor"].includes(pkg)
          ) return "vendor-charts";

          if (["xlsx", "sheetjs", "exceljs"].includes(pkg))
            return "vendor-excel";

          if (pkg === "gsap") return "vendor-gsap";

          // ── UTILITIES ──────────────────────────────────────────────────
          if (
            ["lodash", "lodash-es", "moment", "dayjs",
             "date-fns", "es-toolkit"].includes(pkg)
          ) return "vendor-utils";

          if (["redux", "toolkit", "immer", "reselect"].includes(pkg))
            return "vendor-state";

          // ── MICRO-PACKAGES → merged, zero React deps ───────────────────
          if (TINY_PACKAGES.includes(pkg)) return "vendor-tiny";

          return `vendor-${pkg}`;
        },
      },
    },
  },
});