import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// `npm run generate-pwa-assets`: the PNG icons in `public/` from `public/logo.svg`.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#101010' } },
    apple: { ...minimal2023Preset.apple, padding: 0.12, resizeOptions: { background: '#101010' } },
  },
  images: ['public/logo.svg'],
})
