import { defineConfig } from 'vitest/config';

// Rules tests talk to the emulators over the network, so they are slower than the
// engine's pure unit tests and must not run in parallel against shared state.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
