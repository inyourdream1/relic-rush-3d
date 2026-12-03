import { BossArchetype, BossAttackPattern } from './types';

export const BOSS_WAKE_RANGE = 6;
export const BOSS_ACTIVE_RANGE = 9;
export const BOSS_WAKE_GRACE_MS = 550;
export const BOSS_IDLE_MS = 1150;
export const BOSS_ENRAGED_IDLE_MS = 780;
export const BOSS_FURY_IDLE_MS = 560;
export const BOSS_TELEGRAPH_MS = 780;
export const BOSS_ENRAGED_TELEGRAPH_MS = 620;
export const BOSS_FURY_TELEGRAPH_MS = 520;
export const BOSS_STRIKE_MS = 480;
export const BOSS_STUN_MS = 750;
export const BOSS_CORE_GUARD_MS = 1250;

export interface BossBalanceSpec {
  maxHp: number;
  armorSeals: number;
  furyThresholdHp: number;
}

export const BOSS_BALANCE: Record<BossArchetype, BossBalanceSpec> = {
  serpent_idol: {
    maxHp: 6,
    armorSeals: 1,
    furyThresholdHp: 3,
  },
  citadel_warden: {
    maxHp: 7,
    armorSeals: 1,
    furyThresholdHp: 3,
  },
  frost_leviathan: {
    maxHp: 8,
    armorSeals: 1,
    furyThresholdHp: 4,
  },
  obsidian_titan: {
    maxHp: 10,
    armorSeals: 2,
    furyThresholdHp: 5,
  },
};

export function getBossMaxHp(archetype: BossArchetype): number {
  return BOSS_BALANCE[archetype].maxHp;
}

export function isBossInFury(
  archetype: BossArchetype,
  hpRemaining: number,
  defeated: boolean,
): boolean {
  if (defeated || hpRemaining <= 0) return false;
  return hpRemaining <= BOSS_BALANCE[archetype].furyThresholdHp;
}

export function getBossTelegraphDurationMs(enraged: boolean, fury: boolean): number {
  if (fury) return BOSS_FURY_TELEGRAPH_MS;
  if (enraged) return BOSS_ENRAGED_TELEGRAPH_MS;
  return BOSS_TELEGRAPH_MS;
}

export function getBossIdleCooldownMs(enraged: boolean, fury: boolean): number {
  if (fury) return BOSS_FURY_IDLE_MS;
  if (enraged) return BOSS_ENRAGED_IDLE_MS;
  return BOSS_IDLE_MS;
}

export function pickBossAttackPattern(
  archetype: BossArchetype,
  step: number,
  enraged: boolean,
  fury: boolean,
): BossAttackPattern {
  if (archetype === 'serpent_idol') {
    const seq: BossAttackPattern[] = fury
      ? ['star', 'targeted', 'ring', 'cross']
      : enraged
        ? ['cross', 'ring', 'targeted', 'star']
        : ['cross', 'ring', 'targeted'];
    return seq[step % seq.length];
  }
  if (archetype === 'citadel_warden') {
    const seq: BossAttackPattern[] = fury
      ? ['star', 'checker', 'targeted', 'ring']
      : enraged
        ? ['ring', 'cross', 'checker', 'targeted']
        : ['ring', 'cross', 'checker'];
    return seq[step % seq.length];
  }
  if (archetype === 'frost_leviathan') {
    const seq: BossAttackPattern[] = fury
      ? ['star', 'outer_ring', 'targeted', 'ring', 'checker']
      : enraged
        ? ['cross', 'outer_ring', 'ring', 'targeted', 'star']
        : ['cross', 'outer_ring', 'ring'];
    return seq[step % seq.length];
  }
  // obsidian_titan
  const seq: BossAttackPattern[] = fury
    ? ['star', 'targeted', 'checker', 'ring', 'cross']
    : enraged
      ? ['cross', 'targeted', 'checker', 'star', 'ring']
      : ['cross', 'targeted', 'ring'];
  return seq[step % seq.length];
}

export function pickBossCounterPattern(
  hpRemaining: number,
  fury: boolean,
): BossAttackPattern {
  if (fury) {
    const seq: BossAttackPattern[] = ['ring', 'star', 'targeted'];
    return seq[hpRemaining % seq.length];
  }
  return hpRemaining % 2 === 1 ? 'ring' : 'targeted';
}

export function shouldBossFireVolleyDarts(
  archetype: BossArchetype,
  pattern: BossAttackPattern,
  fury: boolean,
): boolean {
  if (pattern === 'star') return true;
  if (pattern === 'cross') {
    return (
      fury ||
      archetype === 'serpent_idol' ||
      archetype === 'citadel_warden' ||
      archetype === 'obsidian_titan'
    );
  }
  return false;
}
