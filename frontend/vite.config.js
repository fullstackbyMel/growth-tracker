import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // The browser only ever talks to port 5173. Vite forwards these paths to
    // Django, so cookies and CSRF behave like a single site.
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/admin": "http://127.0.0.1:8000",
      "/static": "http://127.0.0.1:8000",
    },
  },
  build: {
    // Put the production build where Django can serve it.
    outDir: "../backend/frontend_dist",
    emptyOutDir: true, // required, because the folder is outside frontend/
  },
})

