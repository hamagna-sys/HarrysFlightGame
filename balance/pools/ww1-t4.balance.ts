import { test } from 'vitest';
import { poolTest } from '../duel';

test('WW1 tier 4', ({ task }) => poolTest('WW1', 4, task.meta), 3_600_000);
