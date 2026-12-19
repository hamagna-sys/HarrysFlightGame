import { test } from 'vitest';
import { poolTest } from '../duel';

test('WW2 tier 4', ({ task }) => poolTest('WW2', 4, task.meta), 3_600_000);
