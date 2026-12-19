import { test } from 'vitest';
import { poolTest } from '../duel';

test('WW2 tier 1', ({ task }) => poolTest('WW2', 1, task.meta), 3_600_000);
