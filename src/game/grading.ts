import { PerformanceBreakdown, PerformanceGrade } from './types';

export interface GradeEvaluationInput {
  elapsedSeconds: number;
  parTimeSec: number;
  moves: number;
  parMoves: number;
  goodMoves: number;
  secretWallsFound: number;
  totalSecretWalls: number;
  rubiesCollected: number;
  totalRubies: number;
  purpleDiamondsCollected: number;
  totalPurpleDiamonds: number;
  hearts: number;
  maxHearts: number;
  damageTaken: number;
}

export const GRADE_ORDER: Record<PerformanceGrade, number> = {
  D: 1,
  C: 2,
  B: 3,
  A: 4,
  S: 5,
};

export const GRADE_META: Record<
  PerformanceGrade,
  {
    title: string;
    primaryHex: string;
    secondaryHex: string;
    glowRgba: string;
    borderHex: string;
    surfaceBg: string;
  }
> = {
  S: {
    title: 'Master Explorer',
    primaryHex: '#fbbf24',
    secondaryHex: '#fef08a',
    glowRgba: 'rgba(251, 191, 36, 0.28)',
    borderHex: '#f59e0b',
    surfaceBg: 'rgba(42, 28, 8, 0.92)',
  },
  A: {
    title: 'Veteran Raider',
    primaryHex: '#22d3ee',
    secondaryHex: '#a5f3fc',
    glowRgba: 'rgba(34, 211, 238, 0.26)',
    borderHex: '#06b6d4',
    surfaceBg: 'rgba(8, 36, 52, 0.92)',
  },
  B: {
    title: 'Skilled Delver',
    primaryHex: '#34d399',
    secondaryHex: '#a7f3d0',
    glowRgba: 'rgba(52, 211, 153, 0.22)',
    borderHex: '#10b981',
    surfaceBg: 'rgba(8, 38, 30, 0.92)',
  },
  C: {
    title: 'Temple Survivor',
    primaryHex: '#cbd5e1',
    secondaryHex: '#f1f5f9',
    glowRgba: 'rgba(148, 163, 184, 0.18)',
    borderHex: '#64748b',
    surfaceBg: 'rgba(24, 34, 52, 0.92)',
  },
  D: {
    title: 'Scraped Through',
    primaryHex: '#fb923c',
    secondaryHex: '#fed7aa',
    glowRgba: 'rgba(251, 146, 60, 0.2)',
    borderHex: '#ea580c',
    surfaceBg: 'rgba(42, 22, 14, 0.92)',
  },
};

export function isBetterGrade(
  candidate: PerformanceGrade,
  existing: PerformanceGrade | null | undefined,
): boolean {
  if (!existing) return true;
  return GRADE_ORDER[candidate] > GRADE_ORDER[existing];
}

export function getHigherGrade(
  a: PerformanceGrade | null | undefined,
  b: PerformanceGrade | null | undefined,
): PerformanceGrade | undefined {
  if (!a) return b ?? undefined;
  if (!b) return a;
  return GRADE_ORDER[a] >= GRADE_ORDER[b] ? a : b;
}

/**
 * Formats a signed delta in seconds relative to par, e.g. "-00:18" or "+00:12" or "00:00".
 */
export function formatSignedTimeDelta(deltaSec: number): string {
  const whole = Math.round(deltaSec);
  const abs = Math.abs(whole);
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const body = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (whole < 0) return `-${body}`;
  if (whole > 0) return `+${body}`;
  return body;
}

/**
 * Formats a signed move delta relative to par, e.g. "-14" or "+8" or "0".
 */
export function formatSignedMoveDelta(deltaMoves: number): string {
  const whole = Math.round(deltaMoves);
  if (whole < 0) return `${whole}`;
  if (whole > 0) return `+${whole}`;
  return '0';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function evaluatePerformance(input: GradeEvaluationInput): PerformanceBreakdown {
  const parTime = Math.max(1, Math.round(input.parTimeSec));
  const elapsed = Math.max(0, Math.floor(input.elapsedSeconds));
  const timeDeltaSec = elapsed - parTime;

  // 1. Time Efficiency (0..30 pts)
  const maxTimePoints = 30;
  let timePoints: number;
  if (elapsed <= parTime) {
    timePoints = maxTimePoints;
  } else {
    const overRatio = (elapsed - parTime) / parTime;
    // 0 -> 30, 0.5x over par -> 18, 1.0x over par -> 8, >= 1.5x over par -> 4
    if (overRatio <= 0.5) {
      timePoints = Math.round(30 - (overRatio / 0.5) * 12);
    } else if (overRatio <= 1.0) {
      timePoints = Math.round(18 - ((overRatio - 0.5) / 0.5) * 10);
    } else {
      timePoints = Math.round(clamp(8 - ((overRatio - 1.0) / 0.5) * 4, 4, 8));
    }
  }
  timePoints = clamp(timePoints, 4, maxTimePoints);

  // 2. Move Efficiency (0..30 pts)
  const parMoves = Math.max(1, Math.round(input.parMoves));
  const goodMoves = Math.max(parMoves + 1, Math.round(input.goodMoves));
  const moves = Math.max(0, Math.round(input.moves));
  const moveDelta = moves - parMoves;
  const maxMovePoints = 30;
  let movePoints: number;
  if (moves <= parMoves) {
    movePoints = maxMovePoints;
  } else if (moves <= goodMoves) {
    const t = (moves - parMoves) / (goodMoves - parMoves);
    movePoints = Math.round(30 - t * 12);
  } else {
    const extraSpan = Math.max(1, goodMoves - parMoves);
    const t = (moves - goodMoves) / extraSpan;
    movePoints = Math.round(clamp(18 - t * 14, 4, 18));
  }
  movePoints = clamp(movePoints, 4, maxMovePoints);

  // 3. Hidden Secrets Found (0..25 pts)
  // Core secrets: secret false walls + secret crimson rubies (20 pts)
  // Bonus optional treasures: purple diamonds (5 pts)
  const maxSecretsPoints = 25;
  const totalSecretWalls = Math.max(0, input.totalSecretWalls);
  const secretWallsFound = clamp(input.secretWallsFound, 0, totalSecretWalls);
  const totalRubies = Math.max(0, input.totalRubies);
  const rubiesCollected = clamp(input.rubiesCollected, 0, totalRubies);
  const totalPurple = Math.max(0, input.totalPurpleDiamonds);
  const purpleCollected = clamp(input.purpleDiamondsCollected, 0, totalPurple);

  const secretsFound = secretWallsFound + rubiesCollected;
  const totalSecrets = totalSecretWalls + totalRubies;

  let secretsPoints: number;
  if (totalSecrets === 0 && totalPurple === 0) {
    secretsPoints = maxSecretsPoints;
  } else if (totalPurple === 0) {
    secretsPoints = Math.round((secretsFound / totalSecrets) * maxSecretsPoints);
  } else if (totalSecrets === 0) {
    secretsPoints = Math.round((purpleCollected / totalPurple) * maxSecretsPoints);
  } else {
    const corePts = (secretsFound / totalSecrets) * 20;
    const bonusPts = (purpleCollected / totalPurple) * 5;
    secretsPoints = Math.round(corePts + bonusPts);
  }
  secretsPoints = clamp(secretsPoints, 0, maxSecretsPoints);

  // 4. Vitality / Survival Efficiency (0..15 pts)
  const maxVitalityPoints = 15;
  const maxHearts = Math.max(1, input.maxHearts);
  const hearts = clamp(input.hearts, 0, maxHearts);
  const damageTaken = Math.max(0, Math.round(input.damageTaken));
  const flawless = damageTaken === 0 && hearts >= maxHearts;

  let vitalityPoints: number;
  if (flawless) {
    vitalityPoints = maxVitalityPoints;
  } else {
    const hitPenalty = damageTaken * 4;
    const heartRatioPts = Math.round((hearts / maxHearts) * maxVitalityPoints);
    vitalityPoints = clamp(Math.min(maxVitalityPoints - hitPenalty, heartRatioPts), 2, maxVitalityPoints - 2);
  }

  const efficiencyScore = clamp(
    timePoints + movePoints + secretsPoints + vitalityPoints,
    0,
    100,
  );

  let grade: PerformanceGrade;
  if (efficiencyScore >= 90) {
    grade = 'S';
  } else if (efficiencyScore >= 76) {
    grade = 'A';
  } else if (efficiencyScore >= 60) {
    grade = 'B';
  } else if (efficiencyScore >= 42) {
    grade = 'C';
  } else {
    grade = 'D';
  }

  return {
    grade,
    gradeTitle: GRADE_META[grade].title,
    efficiencyScore,
    timeDeltaSec,
    timePoints,
    maxTimePoints,
    moveDelta,
    movePoints,
    maxMovePoints,
    secretsFound,
    totalSecrets,
    secretsPoints,
    maxSecretsPoints,
    vitalityPoints,
    maxVitalityPoints,
    flawless,
  };
}
