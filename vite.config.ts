import { execFileSync } from 'node:child_process';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Short commit id (or "dev") baked into the bundle and every save envelope. */
function buildId(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  // GitHub Pages serves the repo under /aidle/. Dev uses the same base so
  // base-path bugs show up locally rather than after deploy.
  base: '/aidle/',
  define: {
    'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId()),
  },
  build: {
    target: 'es2023',
    sourcemap: true,
  },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      pwaAssets: {
        config: true,
        overrideManifestIcons: true,
      },
      manifest: {
        name: 'AIdle',
        short_name: 'AIdle',
        description: 'Run an AI lab from a garage in 2012 to superintelligence.',
        start_url: './',
        scope: './',
        display: 'standalone',
        // Mirrors --floor / --sheet in src/ui/theme/tokens.css (light theme).
        background_color: '#d7dee2',
        theme_color: '#f4f6f7',
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
