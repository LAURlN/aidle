import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// PWA icons are generated at build time from the single source SVG.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: minimal2023Preset,
  images: ['assets/icon.svg'],
});
