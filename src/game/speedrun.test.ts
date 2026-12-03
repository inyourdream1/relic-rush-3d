import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearSpeedrunSplits,
  createEmptySpeedrunData,
  formatSignedMsDelta,
  formatSpeedrunTime,
  getCumulativeSplitsMs,
  recordChamberSplit,
} from './speedrun';

test('formatSpeedrunTime formats millisecond precision as MM:SS.mmm', () => {
  assert.equal(formatSpeedrunTime(0), '00:00.000');
  assert.equal(formatSpeedrunTime(5), '00:00.005');
  assert.equal(formatSpeedrunTime(42318), '00:42.318');
  assert.equal(formatSpeedrunTime(125004), '02:05.004');
  assert.equal(formatSpeedrunTime(3661999), '61:01.999');
  assert.equal(formatSpeedrunTime(1234.6), '00:01.235');
  assert.equal(formatSpeedrunTime(-10), '--:--.---');
  assert.equal(formatSpeedrunTime(null), '--:--.---');
  assert.equal(formatSpeedrunTime(undefined), '--:--.---');
  assert.equal(formatSpeedrunTime(Number.NaN), '--:--.---');
});

test('formatSignedMsDelta formats ahead, behind, zero, and multi-minute deltas', () => {
  assert.equal(formatSignedMsDelta(0), '±0.000s');
  assert.equal(formatSignedMsDelta(-1240), '-1.240s');
  assert.equal(formatSignedMsDelta(2815), '+2.815s');
  assert.equal(formatSignedMsDelta(-65120), '-01:05.120');
  assert.equal(formatSignedMsDelta(120005), '+02:00.005');
});

test('recordChamberSplit tracks splits, cumulative totals, PB deltas, and bestSplits', () => {
  const empty = createEmptySpeedrunData();

  // First clear of Stage 1-1: establishes PB with null delta
  const r1 = recordChamberSplit(empty, {
    levelId: 1,
    stageCode: '1-1',
    levelName: 'Sunlit Courtyard',
    biome: 'angkor',
    splitMs: 42318,
    moves: 185,
    grade: 'A',
    completedAt: 1000,
  });
  assert.equal(r1.split.splitMs, 42318);
  assert.equal(r1.split.cumulativeMs, 42318);
  assert.equal(r1.split.deltaMs, null);
  assert.equal(r1.split.isBestSplit, true);
  assert.equal(r1.data.bestSplits[1], 42318);
  assert.equal(r1.data.splits.length, 1);

  // Next chamber Stage 1-2: cumulative time sums across chambers
  const r2 = recordChamberSplit(r1.data, {
    levelId: 2,
    stageCode: '1-2',
    levelName: 'Overgrown Vaults',
    biome: 'angkor',
    splitMs: 58102,
    moves: 210,
    grade: 'S',
    completedAt: 2000,
  });
  assert.equal(r2.split.cumulativeMs, 42318 + 58102);
  assert.equal(r2.split.deltaMs, null);
  assert.equal(r2.split.isBestSplit, true);
  assert.equal(r2.data.bestSplits[2], 58102);
  assert.equal(getCumulativeSplitsMs(r2.data.splits), 100420);

  // Faster replay of Stage 1-1: negative delta, updates PB
  const r3 = recordChamberSplit(r2.data, {
    levelId: 1,
    stageCode: '1-1',
    levelName: 'Sunlit Courtyard',
    biome: 'angkor',
    splitMs: 39818,
    moves: 170,
    grade: 'S',
    completedAt: 3000,
  });
  assert.equal(r3.split.deltaMs, -2500);
  assert.equal(r3.split.isBestSplit, true);
  assert.equal(r3.data.bestSplits[1], 39818);

  // Slower replay of Stage 1-1: positive delta, preserves PB
  const r4 = recordChamberSplit(r3.data, {
    levelId: 1,
    stageCode: '1-1',
    levelName: 'Sunlit Courtyard',
    biome: 'angkor',
    splitMs: 41000,
    moves: 192,
    grade: 'A',
    completedAt: 4000,
  });
  assert.equal(r4.split.deltaMs, 1182);
  assert.equal(r4.split.isBestSplit, false);
  assert.equal(r4.data.bestSplits[1], 39818);
});

test('clearSpeedrunSplits clears active run log while preserving personal best splits by default', () => {
  const initial = recordChamberSplit(createEmptySpeedrunData(), {
    levelId: 1,
    stageCode: '1-1',
    levelName: 'Sunlit Courtyard',
    biome: 'angkor',
    splitMs: 35000,
    moves: 160,
    grade: 'S',
    completedAt: 1000,
  }).data;

  const clearedRun = clearSpeedrunSplits(initial);
  assert.equal(clearedRun.splits.length, 0);
  assert.equal(clearedRun.bestSplits[1], 35000);

  const clearedAll = clearSpeedrunSplits(initial, true);
  assert.equal(clearedAll.splits.length, 0);
  assert.deepEqual(clearedAll.bestSplits, {});
});
