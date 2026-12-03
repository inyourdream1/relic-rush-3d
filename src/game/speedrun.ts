import { BiomeId, ChamberSplit, PerformanceGrade, SpeedrunData, SpeedrunSettings } from './types';

export const SPEEDRUN_SETTINGS_KEY = 'relic_rush_3d_speedrun_settings_v1';
export const SPEEDRUN_DATA_KEY = 'relic_rush_3d_speedrun_data_v1';
const MAX_STORED_SPLITS = 48;

export interface RecordSplitInput {
  levelId: number;
  stageCode: string;
  levelName: string;
  biome: BiomeId;
  splitMs: number;
  moves: number;
  grade: PerformanceGrade;
  completedAt?: number;
}

export function formatSpeedrunTime(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
    return '--:--.---';
  }
  const totalMs = Math.max(0, Math.round(ms));
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function formatSignedMsDelta(deltaMs: number): string {
  if (!Number.isFinite(deltaMs)) return '0.000s';
  const rounded = Math.round(deltaMs);
  if (rounded === 0) return '±0.000s';
  const sign = rounded < 0 ? '-' : '+';
  const abs = Math.abs(rounded);
  if (abs < 60000) {
    return `${sign}${(abs / 1000).toFixed(3)}s`;
  }
  return `${sign}${formatSpeedrunTime(abs)}`;
}

export function createEmptySpeedrunData(): SpeedrunData {
  return {
    splits: [],
    bestSplits: {},
  };
}

export function getCumulativeSplitsMs(splits: ChamberSplit[]): number {
  return splits.reduce((acc, s) => acc + Math.max(0, Math.round(s.splitMs)), 0);
}

export function recordChamberSplit(
  current: SpeedrunData,
  input: RecordSplitInput,
): { data: SpeedrunData; split: ChamberSplit } {
  const splitMs = Math.max(0, Math.round(input.splitMs));
  const prevBest = current.bestSplits[input.levelId];
  const hasPrevBest = typeof prevBest === 'number' && Number.isFinite(prevBest) && prevBest >= 0;
  const deltaMs = hasPrevBest ? splitMs - prevBest : null;
  const isBestSplit = !hasPrevBest || splitMs < prevBest;
  const completedAt = input.completedAt ?? Date.now();
  const prevCumulative = getCumulativeSplitsMs(current.splits);
  const cumulativeMs = prevCumulative + splitMs;

  const split: ChamberSplit = {
    id: `${input.levelId}-${completedAt}-${current.splits.length + 1}`,
    levelId: input.levelId,
    stageCode: input.stageCode,
    levelName: input.levelName,
    biome: input.biome,
    splitMs,
    cumulativeMs,
    deltaMs,
    isBestSplit,
    moves: Math.max(0, Math.round(input.moves)),
    grade: input.grade,
    completedAt,
  };

  const nextSplits = [...current.splits, split];
  const trimmedSplits =
    nextSplits.length > MAX_STORED_SPLITS
      ? nextSplits.slice(nextSplits.length - MAX_STORED_SPLITS)
      : nextSplits;

  const nextBestSplits: Record<number, number> = { ...current.bestSplits };
  if (isBestSplit) {
    nextBestSplits[input.levelId] = splitMs;
  }

  return {
    data: {
      splits: trimmedSplits,
      bestSplits: nextBestSplits,
    },
    split,
  };
}

export function clearSpeedrunSplits(
  current: SpeedrunData,
  resetBestSplits = false,
): SpeedrunData {
  return {
    splits: [],
    bestSplits: resetBestSplits ? {} : { ...current.bestSplits },
  };
}

export function loadSpeedrunSettings(): SpeedrunSettings {
  try {
    const raw = window.localStorage.getItem(SPEEDRUN_SETTINGS_KEY);
    if (!raw) return { enabled: false };
    const parsed = JSON.parse(raw) as Partial<SpeedrunSettings>;
    return {
      enabled: Boolean(parsed?.enabled),
    };
  } catch {
    return { enabled: false };
  }
}

export function saveSpeedrunSettings(settings: SpeedrunSettings): void {
  try {
    window.localStorage.setItem(
      SPEEDRUN_SETTINGS_KEY,
      JSON.stringify({ enabled: Boolean(settings.enabled) }),
    );
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

function isValidBiome(val: unknown): val is BiomeId {
  return val === 'angkor' || val === 'bavaria' || val === 'siberia' || val === 'caldera';
}

function isValidGrade(val: unknown): val is PerformanceGrade {
  return val === 'S' || val === 'A' || val === 'B' || val === 'C' || val === 'D';
}

export function loadSpeedrunData(): SpeedrunData {
  try {
    const raw = window.localStorage.getItem(SPEEDRUN_DATA_KEY);
    if (!raw) return createEmptySpeedrunData();
    const parsed = JSON.parse(raw) as Partial<SpeedrunData>;
    const rawSplits = Array.isArray(parsed?.splits) ? parsed.splits : [];
    const splits: ChamberSplit[] = [];

    for (const item of rawSplits) {
      if (!item || typeof item !== 'object') continue;
      if (
        typeof item.id === 'string' &&
        typeof item.levelId === 'number' &&
        typeof item.stageCode === 'string' &&
        typeof item.levelName === 'string' &&
        isValidBiome(item.biome) &&
        typeof item.splitMs === 'number' &&
        Number.isFinite(item.splitMs) &&
        item.splitMs >= 0
      ) {
        splits.push({
          id: item.id,
          levelId: item.levelId,
          stageCode: item.stageCode,
          levelName: item.levelName,
          biome: item.biome,
          splitMs: Math.round(item.splitMs),
          cumulativeMs:
            typeof item.cumulativeMs === 'number' && Number.isFinite(item.cumulativeMs)
              ? Math.round(item.cumulativeMs)
              : Math.round(item.splitMs),
          deltaMs:
            typeof item.deltaMs === 'number' && Number.isFinite(item.deltaMs)
              ? Math.round(item.deltaMs)
              : null,
          isBestSplit: Boolean(item.isBestSplit),
          moves: typeof item.moves === 'number' && Number.isFinite(item.moves) ? Math.round(item.moves) : 0,
          grade: isValidGrade(item.grade) ? item.grade : 'B',
          completedAt:
            typeof item.completedAt === 'number' && Number.isFinite(item.completedAt)
              ? item.completedAt
              : 0,
        });
      }
    }

    const bestSplits: Record<number, number> = {};
    if (parsed?.bestSplits && typeof parsed.bestSplits === 'object') {
      for (const [k, v] of Object.entries(parsed.bestSplits)) {
        const levelId = Number(k);
        if (Number.isInteger(levelId) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          bestSplits[levelId] = Math.round(v);
        }
      }
    }

    return {
      splits: splits.slice(-MAX_STORED_SPLITS),
      bestSplits,
    };
  } catch {
    return createEmptySpeedrunData();
  }
}

export function saveSpeedrunData(data: SpeedrunData): void {
  try {
    window.localStorage.setItem(SPEEDRUN_DATA_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}
