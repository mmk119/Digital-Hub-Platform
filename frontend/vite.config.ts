import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { msw } from 'msw/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // msw only serves its worker script in development; src/mocks/browser.ts starts it in "npm run dev:mocks"
  plugins: [react(), tailwindcss(), { ...msw({ mode: 'worker-only' }), apply: 'serve' }],
  server: {
    port: 5173,
    // Same origin as the page, so the sign in cookies just work in development
    proxy: { '/api': 'http://localhost:3000' },
  },
})
