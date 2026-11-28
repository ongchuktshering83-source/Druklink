import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The page lives in src/index.html. In development, /api calls go to the Node server (server/).
// `npm run build` writes the finished site to client/dist, which the Node server serves in production.
const API = process.env.API_URL || 'http://localhost:5300'

export default defineConfig({
  root: 'src', base: '/', publicDir: '../public', plugins: [react()],
  server: { port: 5200, proxy: { '/api': { target: API, changeOrigin: true } } },
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
})
