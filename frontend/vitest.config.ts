import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

// The app's Vite config (aliases, plugins) plus the test setup. Tests live in `tests/`, mirroring `src/`.
export default defineConfig((configEnv) => mergeConfig(viteConfig(configEnv), defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/setup.ts'],
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
})))
