import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

const src = (dir: string) => fileURLToPath(new URL(`./src/${dir}`, import.meta.url))

export default defineConfig(({ mode }) => {
  // Where `/api` goes in development: the API on this machine, or `http://api:3000` in docker
  // compose. No `VITE_` prefix, so it never reaches the bundle. In mock mode nothing is proxied.
  const apiTarget = loadEnv(mode, process.cwd(), 'API_').API_PROXY_TARGET || 'http://localhost:3000'

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@app': src('app'),
        '@pages': src('pages'),
        '@widgets': src('widgets'),
        '@features': src('features'),
        '@entities': src('entities'),
        '@shared': src('shared'),
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      // Same prefix as production, where nginx sends `/api/` to the API (Dockerfile).
      proxy: mode === 'mock' ? undefined : {
        '/api': { target: apiTarget, changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, '') },
      },
    },
  }
})
