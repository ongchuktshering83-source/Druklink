// FILE: client/vite.config.js
// PURPOSE: settings for Vite, the tool that runs the React app during development and builds it for production.

// defineConfig gives editor help for the settings; react() lets Vite understand JSX and reload React pages instantly
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The page lives in src/index.html. In development, /api calls go to the Node server (server/).
// `npm run build` writes the finished site to client/dist, which the Node server serves in production.
// the API server's address (can be changed with the API_URL setting)
const API = process.env.API_URL || 'http://localhost:5300'

export default defineConfig({
  // root: where index.html is; base: the site lives at "/"; publicDir: images copied as-is (logo, favicon)
  root: 'src', base: '/', publicDir: '../public', plugins: [react()],
  // dev server on port 5200; any request to /api/... is forwarded (proxied) to the Node server, so both look like one site
  // VITE_POLL is set inside the dev container (.devcontainer), where file change events from Windows can go missing
  server: { port: 5200, proxy: { '/api': { target: API, changeOrigin: true } }, watch: process.env.VITE_POLL ? { usePolling: true, interval: 300 } : undefined },
  // build output goes to client/dist (emptied first); don't warn about the large 3D map bundle unless it passes 1500 kB
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
})
