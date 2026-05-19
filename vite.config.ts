import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { VitePWA } from 'vite-plugin-pwa';

const TINY_PACKAGES = [
  'clsx', 'tslib', 'uuid', 'tiny-invariant',
  'react-is', 'use-sync-external-store', 'raf',
];

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globIgnores: [
          '**/vendor-jspdf*.js',
          '**/vendor-docx*.js',
          '**/vendor-html2canvas*.js',
          '**/vendor-charts*.js',
          '**/vendor-excel*.js',
          '**/vendor-gsap*.js',
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              ['vendor-jspdf', 'vendor-docx', 'vendor-html2canvas',
               'vendor-charts', 'vendor-excel', 'vendor-gsap']
                .some(n => url.pathname.includes(n)),
            handler: 'CacheFirst',
            options: {
              cacheName: 'heavy-libraries',
              expiration: {
                maxEntries: 12,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
            },
          },
        ],
      },
    }),
  ],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: {
    chunkSizeWarningLimit: 500,           // back to default once splits are clean
    modulePreload: { polyfill: true },    // auto-injects modulepreload tags
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;

          const match = id.match(/node_modules\/(?:@[^\/]+\/)?([^\/]+)/);
          const pkg = match ? match[1] : 'vendor';

          // ── Critical / eager ──────────────────────────────────────────
          if (['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler'].includes(pkg))
            return 'vendor-react';

          if (['@tanstack', 'tanstack'].some(n => pkg.includes(n)))
            return 'vendor-tanstack';

          if (pkg.includes('supabase') || ['postgrest-js', 'realtime-js'].includes(pkg))
            return 'vendor-supabase';

          // ── Heavy / lazy (excluded from PWA precache) ─────────────────
          if (['recharts', 'd3', 'd3-shape', 'd3-scale', 'victory-vendor'].includes(pkg))
            return 'vendor-charts';

          if (pkg === 'html2canvas')
            return 'vendor-html2canvas';

          if (['jspdf', 'jspdf-autotable', 'dompurify'].includes(pkg))
            return 'vendor-jspdf';

          if (pkg === 'docx')
            return 'vendor-docx';

          if (['xlsx', 'sheetjs', 'exceljs'].includes(pkg))
            return 'vendor-excel';

          if (pkg === 'gsap')
            return 'vendor-gsap';

          // ── Utils ─────────────────────────────────────────────────────
          if (['lodash', 'lodash-es', 'moment', 'dayjs', 'date-fns'].includes(pkg))
            return 'vendor-utils';

          // ── Micro-packages → merged to avoid HTTP overhead ────────────
          if (TINY_PACKAGES.includes(pkg))
            return 'vendor-tiny';

          return `vendor-${pkg}`;
        },
      },
    },
  },
});