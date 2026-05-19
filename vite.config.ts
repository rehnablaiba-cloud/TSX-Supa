import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({ registerType: 'autoUpdate' }),
  ],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;

          const match = id.match(/node_modules\/(?:@[^\/]+\/)?([^\/]+)/);
          const pkg = match ? match[1] : 'vendor';

          if (['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler'].includes(pkg)) {
            return 'vendor-react';
          }
          if (['recharts', 'd3', 'd3-shape', 'd3-scale', 'victory-vendor'].includes(pkg)) {
            return 'vendor-charts';
          }
          if (pkg === 'html2canvas') {
            return 'vendor-html2canvas';
          }
          if (['jspdf', 'jspdf-autotable', 'dompurify'].includes(pkg)) {
            return 'vendor-jspdf';
          }
          if (pkg === 'docx') {
            return 'vendor-docx';
          }
          if (['lodash', 'lodash-es', 'moment', 'dayjs', 'date-fns'].includes(pkg)) {
            return 'vendor-utils';
          }
          if (['xlsx', 'sheetjs', 'exceljs'].includes(pkg)) {
            return 'vendor-excel';
          }

          return `vendor-${pkg}`;
        },
      },
    },
  },
});