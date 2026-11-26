import { defineConfig } from 'vitest/config';

// No jsdom: the engine is pure TypeScript with no DOM and no Firebase (non-negotiable 2),
// so it runs in plain Node.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
