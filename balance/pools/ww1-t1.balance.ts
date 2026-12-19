import { test } from 'vitest';
import { poolTest } from '../duel';

test('WW1 tier 1', ({ task }) => poolTest('WW1', 1, task.meta), 3_600_000);
