import { test } from 'vitest';
import { poolTest } from '../duel';

test('WW2 tier 2', ({ task }) => poolTest('WW2', 2, task.meta), 3_600_000);
