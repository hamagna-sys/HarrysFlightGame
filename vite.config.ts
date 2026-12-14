import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build also works when hosted from a sub-path (e.g. GitHub Pages).
  base: './',
  build: {
    rolldownOptions: {
      // Two pages: the game, and the Model Lab for checking aircraft models made with Gemini.
      input: {
        main: 'index.html',
        lab: 'lab.html',
      },
    },
  },
  test: {
    environment: 'node',
  },
});
