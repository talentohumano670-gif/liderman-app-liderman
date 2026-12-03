import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

/** Writes precache.json (every built file) so the service worker can store the whole app on install. */
const precacheManifest = (): Plugin => ({
  name: 'precache-manifest',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter(f => !f.endsWith('.map') && !/remixicon.*\.(svg|eot|ttf|woff)$/.test(f))
    this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(files) })
  },
})

// Two entry points: the SOC (index.html) and the installable mobile app (app.html).
export default defineConfig({
  // BASE_PATH lets the same build run under a sub-path (e.g. GitHub Pages: /liderman-app-liderman/).
  base: process.env.BASE_PATH || '/',
  plugins: [react(), precacheManifest()],
  build: {
    rollupOptions: {
      // MOBILE_ONLY builds just the phone app for the Android (Capacitor) package.
      input: process.env.MOBILE_ONLY ? { app: resolve(__dirname, 'app.html') } : { soc: resolve(__dirname, 'index.html'), app: resolve(__dirname, 'app.html') },
    },
    chunkSizeWarningLimit: 2000,
  },
  server: { proxy: { '/api': 'http://localhost:8080' } },
})
