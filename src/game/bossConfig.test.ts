import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_ENRAGED_IDLE_MS,
  BOSS_ENRAGED_TELEGRAPH_MS,
  BOSS_FURY_IDLE_MS,
  BOSS_FURY_TELEGRAPH_MS,
  BOSS_IDLE_MS,
  BOSS_TELEGRAPH_MS,
  getBossIdleCooldownMs,
  getBossMaxHp,
  getBossTelegraphDurationMs,
  isBossInFury,
  pickBossAttackPattern,
  pickBossCounterPattern,
  shouldBossFireVolleyDarts,
} from './bossConfig';

test('boss max HP scales monotonically across Worlds 1-4 (6 -> 7 -> 8 -> 10)', () => {
  assert.equal(getBossMaxHp('serpent_idol'), 6);
  assert.equal(getBossMaxHp('citadel_warden'), 7);
  assert.equal(getBossMaxHp('frost_leviathan'), 8);
  assert.equal(getBossMaxHp('obsidian_titan'), 10);
});

test('isBossInFury activates at or below each boss Fury threshold and turns off on defeat', () => {
  assert.equal(isBossInFury('serpent_idol', 4, false), false);
  assert.equal(isBossInFury('serpent_idol', 3, false), true);
  assert.equal(isBossInFury('serpent_idol', 0, true), false);

  assert.equal(isBossInFury('obsidian_titan', 6, false), false);
  assert.equal(isBossInFury('obsidian_titan', 5, false), true);
  assert.equal(isBossInFury('obsidian_titan', 1, false), true);
  assert.equal(isBossInFury('obsidian_titan', 0, true), false);
});

test('boss telegraph and cooldown durations get strictly faster from normal -> enraged -> fury', () => {
  assert.equal(getBossTelegraphDurationMs(false, false), BOSS_TELEGRAPH_MS);
  assert.equal(getBossTelegraphDurationMs(true, false), BOSS_ENRAGED_TELEGRAPH_MS);
  assert.equal(getBossTelegraphDurationMs(true, true), BOSS_FURY_TELEGRAPH_MS);
  assert.ok(BOSS_FURY_TELEGRAPH_MS < BOSS_ENRAGED_TELEGRAPH_MS);
  assert.ok(BOSS_ENRAGED_TELEGRAPH_MS < BOSS_TELEGRAPH_MS);

  assert.equal(getBossIdleCooldownMs(false, false), BOSS_IDLE_MS);
  assert.equal(getBossIdleCooldownMs(true, false), BOSS_ENRAGED_IDLE_MS);
  assert.equal(getBossIdleCooldownMs(true, true), BOSS_FURY_IDLE_MS);
  assert.ok(BOSS_FURY_IDLE_MS < BOSS_ENRAGED_IDLE_MS);
  assert.ok(BOSS_ENRAGED_IDLE_MS < BOSS_IDLE_MS);
});

test('fury patterns include 8-way star and varied counter-attacks', () => {
  const titanFury = [0, 1, 2, 3, 4].map((step) =>
    pickBossAttackPattern('obsidian_titan', step, true, true),
  );
  assert.ok(titanFury.includes('star'));
  assert.ok(titanFury.includes('targeted'));
  assert.ok(titanFury.includes('checker'));

  assert.equal(pickBossCounterPattern(5, false), 'ring');
  assert.equal(pickBossCounterPattern(4, false), 'targeted');
  const furyCounters = new Set([1, 2, 3].map((hp) => pickBossCounterPattern(hp, true)));
  assert.ok(furyCounters.has('ring'));
  assert.ok(furyCounters.has('star'));
  assert.ok(furyCounters.has('targeted'));

  assert.equal(shouldBossFireVolleyDarts('frost_leviathan', 'star', false), true);
  assert.equal(shouldBossFireVolleyDarts('frost_leviathan', 'cross', false), false);
  assert.equal(shouldBossFireVolleyDarts('frost_leviathan', 'cross', true), true);
  assert.equal(shouldBossFireVolleyDarts('obsidian_titan', 'cross', false), true);
});
