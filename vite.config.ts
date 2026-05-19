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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            const match = id.match(/node_modules\/(?:@[^\/]+\/)?([^\/]+)/);
            const pkg = match ? match[1] : 'vendor';

            if (['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler'].includes(pkg)) {
              return 'vendor-react';
            }
            if (['html2canvas', 'jspdf', 'dompurify'].includes(pkg)) {
              return 'vendor-pdf-canvas';
            }
            if (['recharts', 'd3', 'd3-shape', 'd3-scale'].includes(pkg)) {
              return 'vendor-charts';
            }
            if (['lodash', 'lodash-es', 'moment', 'dayjs', 'date-fns'].includes(pkg)) {
              return 'vendor-utils';
            }
            if (['xlsx', 'sheetjs', 'exceljs'].includes(pkg)) {
              return 'vendor-excel';
            }

            return `vendor-${pkg}`;
          }
        },
      },
    },
  },
});