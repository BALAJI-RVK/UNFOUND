import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { buildId, publicShell } from './src/pwa/vite-pwa.mjs'

export default defineConfig({
  define: { __UNFOUND_BUILD_ID__: JSON.stringify(buildId()) },
  plugins: [react(), tailwindcss(), publicShell()],
})
