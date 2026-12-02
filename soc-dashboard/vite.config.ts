import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// Two entry points: the SOC (index.html) and the installable mobile app (app.html).
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // MOBILE_ONLY builds just the phone app for the Android (Capacitor) package.
      input: process.env.MOBILE_ONLY ? { app: resolve(__dirname, 'app.html') } : { soc: resolve(__dirname, 'index.html'), app: resolve(__dirname, 'app.html') },
    },
    chunkSizeWarningLimit: 2000,
  },
  server: { proxy: { '/api': 'http://localhost:8080' } },
})
