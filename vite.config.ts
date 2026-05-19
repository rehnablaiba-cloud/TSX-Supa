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
            // Extract top-level package name from path
            const match = id.match(/node_modules\/(?:@[^\/]+\/)?([^\/]+)/);
            const pkg = match ? match[1] : 'vendor';

            // Group related heavy libraries
            if (['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler'].includes(pkg)) {
              return 'vendor-react';
            }
            if (['html2canvas', 'jspdf', 'dompurify'].includes(pkg)) {
              return 'vendor-pdf-canvas';
            }
            if (pkg.includes('supabase') || pkg === '@supabase') {
              return 'vendor-supabase';
            }
            if (['recharts', 'd3', 'd3-shape', 'd3-scale'].includes(pkg)) {
              return 'vendor-charts';
            }
            if (['lodash', 'lodash-es', 'moment', 'dayjs', 'date-fns'].includes(pkg)) {
              return 'vendor-utils';
            }
            if (['@mui', 'mui', 'material-ui', '@emotion'].includes(pkg)) {
              return 'vendor-mui';
            }
            if (['antd', '@ant-design'].includes(pkg)) {
              return 'vendor-antd';
            }
            if (['xlsx', 'sheetjs', 'exceljs'].includes(pkg)) {
              return 'vendor-excel';
            }

            // Every other package gets its own chunk by name
            // This avoids circular deps and keeps chunks small
            return `vendor-${pkg}`;
          }
        },
      },
    },
  },
});