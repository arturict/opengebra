import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages serves the project from /<repository>/.
  base: '/opengebra/',
  test: {
    include: ['src/**/*.test.ts'],
  },
});
