import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// one stamp per build: shown in the sidebar, and written to version.json so open pages can tell a new version
// is out and show "יש גרסה חדשה — רענן" (src/UpdateBanner.jsx)
const BUILD_TIME = new Date().toISOString()
const versionFile = { name: 'version-file', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v: BUILD_TIME }) }) } }

// https://vitejs.dev/config/
export default defineConfig({
  base: "/Doron-Gates-Sells/", // שם הריפו שלך בגיטהאב
  plugins: [
    react(),
    versionFile,
    // "Add to home screen" + the site's files kept on the phone, so it opens fast and also without reception
    // (the data itself still comes from the server; counts typed offline wait on the phone — see YearCountPage)
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'BizData Pro · דורון שערים', short_name: 'דורון שערים', lang: 'he', dir: 'rtl',
        start_url: '/Doron-Gates-Sells/', scope: '/Doron-Gates-Sells/', display: 'standalone',
        background_color: '#f8fafc', theme_color: '#0f172a',
        icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: '/Doron-Gates-Sells/index.html',
        skipWaiting: true, clientsClaim: true, cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // shared libraries in their own files: cached once, and a screen loads only what it needs
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/recharts|d3-|victory/.test(id)) return 'charts';
          if (/@supabase/.test(id)) return 'supabase';
          if (/lucide-react/.test(id)) return 'icons';
          if (/[\\/]react(-dom)?[\\/]|scheduler/.test(id)) return 'react';
          if (/xlsx|exceljs/.test(id)) return 'xlsx';
        },
      },
    },
  },
  // Shown in the sidebar, so it is easy to see whether the browser runs the latest version.
  define: { __BUILD_TIME__: JSON.stringify(BUILD_TIME) },
})
