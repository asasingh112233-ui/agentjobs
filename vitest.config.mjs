import { defineConfig } from 'vitest/config';

// The suite tests the SHIPPED export, so a global setup runs the real build
// once (next build + assemble_export.py) and every test reads out/.
export default defineConfig({
  test: {
    globalSetup: './tests/global-setup.mjs',
    environment: 'node',
    testTimeout: 300000,
    hookTimeout: 300000,
  },
});
