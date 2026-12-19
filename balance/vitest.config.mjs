import { defineConfig } from 'vitest/config';

// Modes: default = full run compared with the baseline; quick = fewer duels; save = full run, then
// store it as the new baseline.
export default defineConfig(({ mode }) => ({
  test: {
    environment: 'node',
    include: ['balance/pools/*.balance.ts'],
    env: { VITE_BALANCE_SEEDS: mode === 'quick' ? '5' : '30' },
    reporters: [['./balance/reporter.mjs', { save: mode === 'save', quick: mode === 'quick' }]],
  },
}));
