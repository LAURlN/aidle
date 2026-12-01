import { defineConfig } from 'vitest/config';

// Unit, property, content and architecture tests. All run in plain Node:
// the engine is headless by design, and UI logic under test is kept in pure modules.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts', 'tools/**/*.test.ts'],
    // Templates are copied by `npm run new:system`; their placeholders only work once filled in.
    exclude: ['tools/templates/**', 'node_modules/**'],
    reporters: process.env.CI ? ['default', 'github-actions'] : ['default'],
  },
});
