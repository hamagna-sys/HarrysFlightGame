import { test } from 'vitest';
import { poolTest } from '../duel';

test('WW1 tier 2', ({ task }) => poolTest('WW1', 2, task.meta), 3_600_000);
