import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const src = (dir: string) => fileURLToPath(new URL(`./src/${dir}`, import.meta.url))

export default defineConfig(({ mode }) => {
  // Where `/api` goes in development: the API on this machine, or `http://api:3000` in docker
  // compose. No `VITE_` prefix, so it never reaches the bundle. In mock mode nothing is proxied.
  const apiTarget = loadEnv(mode, process.cwd(), 'API_').API_PROXY_TARGET || 'http://localhost:3000'

  return {
    plugins: [
      react(),
      tailwindcss(),
      // An installable app with its own service worker (`src/app/service-worker/sw.ts`) for push.
      // Off in `npm run dev` unless `PWA_DEV=true`; try it with `npm run build && npm run preview`.
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src/app/service-worker',
        filename: 'sw.ts',
        registerType: 'autoUpdate',
        injectRegister: 'script-defer',
        manifest: {
          name: 'Where is my Money',
          short_name: 'WIMM',
          description: 'Where your money went, and what’s really yours.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#101010',
          theme_color: '#101010',
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'] },
        devOptions: { enabled: process.env.PWA_DEV === 'true', type: 'module' },
      }),
    ],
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
