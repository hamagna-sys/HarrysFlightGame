import { test } from 'vitest';
import { poolTest } from '../duel';

test('WW2 tier 3', ({ task }) => poolTest('WW2', 3, task.meta), 3_600_000);
