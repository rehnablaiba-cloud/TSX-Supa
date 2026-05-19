import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

// ─── Micro-packages merged to avoid HTTP/2 request overhead ───────────────────
// CRITICAL: Do NOT include any package that depends on React here.
// react-is, use-sync-external-store, react-redux, router are React-dependent
// and caused a circular chunk crash — they belong in vendor-react instead.
const TINY_PACKAGES = [
  "clsx",
  "tslib",
  "uuid",
  "tiny-invariant",
  "raf",
  "performance-now",
  "internmap",
  "eventemitter3",
  "d3-path",
  "d3-interpolate",
];

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        // Patterns are relative to the dist output dir.
        // The ** prefix is required — workbox resolves globs from dist root,
        // not relative to a subdirectory.
        globIgnores: [
          "**/vendor-jspdf-*.js",
          "**/vendor-docx-*.js",
          "**/vendor-html2canvas-*.js",
          "**/vendor-charts-*.js",
          "**/vendor-canvg-*.js",
          "**/vendor-gsap-*.js",
          "**/vendor-excel-*.js",
        ],
        runtimeCaching: [
          {
            // CRITICAL: urlPattern is serialized into sw.js by workbox.
            // It runs inside the service worker scope — it cannot reference
            // any variable from vite.config.ts. The array MUST be inlined here.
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
    }),
  ],

  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },

  build: {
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
          // react-is, use-sync-external-store, react-redux, and router all
          // depend on React internally. Merging them into vendor-tiny causes
          // a circular chunk where vendor-tiny loads before vendor-react,
          // crashing with "Cannot set properties of undefined (Children)".
          // Keep them here, co-located with React itself.
          if (
            [
              "react", "react-dom", "react-router", "react-router-dom",
              "scheduler", "react-is", "use-sync-external-store",
              "react-redux", "router",
            ].includes(pkg)
          ) return "vendor-react";

          if (["@tanstack", "tanstack"].some((n) => pkg.includes(n)))
            return "vendor-tanstack";

          // Supabase ecosystem — all auth-adjacent, load together
          if (
            pkg.includes("supabase") ||
            ["postgrest-js", "realtime-js", "storage-js",
             "functions-js", "auth-js"].includes(pkg)
          ) return "vendor-supabase";

          // ── HEAVY / LAZY ── excluded from PWA precache ─────────────────
          if (["jspdf", "jspdf-autotable", "dompurify"].includes(pkg))
            return "vendor-jspdf";

          if (pkg === "docx")
            return "vendor-docx";

          if (pkg === "html2canvas" || pkg === "html2canvas-pro")
            return "vendor-html2canvas";

          if (pkg === "canvg" || pkg === "svgcanvas")
            return "vendor-canvg";

          if (
            ["recharts", "d3", "d3-shape", "d3-scale", "victory-vendor"].includes(pkg)
          ) return "vendor-charts";

          if (["xlsx", "sheetjs", "exceljs"].includes(pkg))
            return "vendor-excel";

          if (pkg === "gsap")
            return "vendor-gsap";

          // ── UTILITIES ──────────────────────────────────────────────────
          if (
            ["lodash", "lodash-es", "moment", "dayjs",
             "date-fns", "es-toolkit"].includes(pkg)
          ) return "vendor-utils";

          // State — redux + immer, no React dep at module level
          if (["redux", "toolkit", "immer", "reselect"].includes(pkg))
            return "vendor-state";

          // ── MICRO-PACKAGES → merged, zero React deps ───────────────────
          if (TINY_PACKAGES.includes(pkg))
            return "vendor-tiny";

          return `vendor-${pkg}`;
        },
      },
    },
  },
});