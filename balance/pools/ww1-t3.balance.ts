import { test } from 'vitest';
import { poolTest } from '../duel';

test('WW1 tier 3', ({ task }) => poolTest('WW1', 3, task.meta), 3_600_000);
