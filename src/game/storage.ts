import { getHigherGrade } from './grading';
import { ArmorId, ArmorSpec, LevelProgress, PerformanceGrade, PlayerProfile, ProgressMap, ToolId } from './types';

const STORAGE_KEY = 'relic_rush_3d_progress_v1';
const PROFILE_KEY = 'relic_rush_3d_profile_v1';

export const BASE_MAX_HEARTS = 4;

export const ARMOR_CATALOG: ArmorSpec[] = [
  {
    id: 'explorer',
    name: 'Explorer Tunic',
    bonusHearts: 0,
    cost: 0,
    description: 'Sturdy canvas tunic & leather adventurer vest.',
    swatchHex: '#7c4627',
    trimHex: '#c98a2c',
    vestHex: 0x7c4627,
    tunicHex: 0xd9c298,
    trimColorNum: 0xc98a2c,
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    metalness: 0.08,
    roughness: 0.72,
  },
  {
    id: 'chain',
    name: 'Chain Vest',
    bonusHearts: 1,
    cost: 12,
    description: 'Riveted silver-steel links (+1 Max Heart).',
    swatchHex: '#94a3b8',
    trimHex: '#e2e8f0',
    vestHex: 0xa3b3c6,
    tunicHex: 0x475569,
    trimColorNum: 0xe2e8f0,
    emissiveHex: 0x1e293b,
    emissiveIntensity: 0.14,
    metalness: 0.78,
    roughness: 0.3,
  },
  {
    id: 'magical',
    name: 'Magical Suit',
    bonusHearts: 2,
    cost: 25,
    description: 'Woven royal indigo coat with gold trim (+2 Max Hearts).',
    swatchHex: '#4338ca',
    trimHex: '#facc15',
    vestHex: 0x4338ca,
    tunicHex: 0x312e81,
    trimColorNum: 0xfacc15,
    emissiveHex: 0x4f46e5,
    emissiveIntensity: 0.42,
    metalness: 0.28,
    roughness: 0.42,
  },
  {
    id: 'mithril',
    name: 'Mithril Vest',
    bonusHearts: 3,
    cost: 45,
    description: 'Gleaming mithril-cyan forged plate (+3 Max Hearts).',
    swatchHex: '#38bdf8',
    trimHex: '#bae6fd',
    vestHex: 0x38bdf8,
    tunicHex: 0x0f3b5c,
    trimColorNum: 0xe0f2fe,
    emissiveHex: 0x0284c7,
    emissiveIntensity: 0.55,
    metalness: 0.86,
    roughness: 0.18,
  },
  {
    id: 'crystal',
    name: 'Crystal Jacket',
    bonusHearts: 4,
    cost: 70,
    description: 'Radiant prism-trimmed master jacket (+4 Max Hearts).',
    swatchHex: '#22d3ee',
    trimHex: '#f0fdfa',
    vestHex: 0x06b6d4,
    tunicHex: 0x164e63,
    trimColorNum: 0xa5f3fc,
    emissiveHex: 0x22d3ee,
    emissiveIntensity: 0.9,
    metalness: 0.52,
    roughness: 0.12,
  },
];

export function getArmorSpec(id: ArmorId): ArmorSpec {
  return ARMOR_CATALOG.find((a) => a.id === id) ?? ARMOR_CATALOG[0];
}

export function getMaxHeartsForArmor(id: ArmorId): number {
  return BASE_MAX_HEARTS + getArmorSpec(id).bonusHearts;
}

export function getDefaultProfile(): PlayerProfile {
  return {
    walletDiamonds: 0,
    ownedArmors: ['explorer'],
    equippedArmor: 'explorer',
    unlockedTools: [],
  };
}

export function loadProfile(): PlayerProfile {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return getDefaultProfile();
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return getDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    if (!parsed || typeof parsed !== 'object') return getDefaultProfile();

    const validArmorIds = new Set<ArmorId>(ARMOR_CATALOG.map((a) => a.id));
    const owned: ArmorId[] = Array.isArray(parsed.ownedArmors)
      ? parsed.ownedArmors.filter((a): a is ArmorId => validArmorIds.has(a as ArmorId))
      : ['explorer'];
    if (!owned.includes('explorer')) owned.unshift('explorer');

    const equipped: ArmorId =
      parsed.equippedArmor && owned.includes(parsed.equippedArmor)
        ? parsed.equippedArmor
        : owned[owned.length - 1];

    const validTools = new Set<ToolId>(['mallet', 'hook', 'freeze', 'phase']);
    const tools = Array.isArray(parsed.unlockedTools)
      ? parsed.unlockedTools.filter((t): t is ToolId => validTools.has(t as ToolId))
      : [];

    const wallet =
      typeof parsed.walletDiamonds === 'number' && Number.isFinite(parsed.walletDiamonds) && parsed.walletDiamonds >= 0
        ? Math.floor(parsed.walletDiamonds)
        : 0;

    return {
      walletDiamonds: wallet,
      ownedArmors: Array.from(new Set(owned)),
      equippedArmor: equipped,
      unlockedTools: Array.from(new Set(tools)),
    };
  } catch {
    return getDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): PlayerProfile {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
  return profile;
}

export function addWalletDiamonds(profile: PlayerProfile, amount: number): PlayerProfile {
  if (amount <= 0) return profile;
  return saveProfile({
    ...profile,
    walletDiamonds: profile.walletDiamonds + Math.floor(amount),
  });
}

export function unlockProfileTool(profile: PlayerProfile, tool: ToolId): PlayerProfile {
  if (profile.unlockedTools.includes(tool)) return profile;
  return saveProfile({
    ...profile,
    unlockedTools: [...profile.unlockedTools, tool],
  });
}

export function purchaseOrEquipArmor(
  profile: PlayerProfile,
  armorId: ArmorId,
): { profile: PlayerProfile; changed: boolean; purchased: boolean } {
  const spec = getArmorSpec(armorId);
  if (profile.ownedArmors.includes(armorId)) {
    if (profile.equippedArmor === armorId) {
      return { profile, changed: false, purchased: false };
    }
    const next = saveProfile({ ...profile, equippedArmor: armorId });
    return { profile: next, changed: true, purchased: false };
  }

  if (profile.walletDiamonds < spec.cost) {
    return { profile, changed: false, purchased: false };
  }

  const next = saveProfile({
    ...profile,
    walletDiamonds: profile.walletDiamonds - spec.cost,
    ownedArmors: [...profile.ownedArmors, armorId],
    equippedArmor: armorId,
  });
  return { profile: next, changed: true, purchased: true };
}

export function loadProgress(): ProgressMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ProgressMap;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

export function formatElapsedTime(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '--:--';
  }
  const whole = Math.floor(totalSeconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function saveLevelResult(
  levelId: number,
  stars: number,
  moves: number,
  rubiesCount: number,
  diamondsCollected?: number,
  elapsedSeconds?: number,
  grade?: PerformanceGrade,
  efficiencyScore?: number,
  secretsFound?: number,
): ProgressMap {
  const current = loadProgress();
  const prev: LevelProgress | undefined = current[levelId];
  const prevRubies = prev?.rubiesFound ?? (prev?.rubyFound ? 1 : 0);
  const nextRubies = Math.max(prevRubies, rubiesCount);
  const nextDiamonds = Math.max(prev?.diamondsCollected ?? 0, diamondsCollected ?? 0);
  const validElapsed =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) && elapsedSeconds >= 0
      ? Math.floor(elapsedSeconds)
      : undefined;
  const nextBestTime =
    validElapsed !== undefined
      ? prev?.bestTimeSec != null
        ? Math.min(prev.bestTimeSec, validElapsed)
        : validElapsed
      : prev?.bestTimeSec ?? null;
  const nextBestGrade = getHigherGrade(prev?.bestGrade, grade);
  const nextBestEfficiency =
    typeof efficiencyScore === 'number' && Number.isFinite(efficiencyScore)
      ? Math.max(prev?.bestEfficiencyScore ?? 0, Math.round(efficiencyScore))
      : prev?.bestEfficiencyScore;
  const nextBestSecrets =
    typeof secretsFound === 'number' && Number.isFinite(secretsFound)
      ? Math.max(prev?.bestSecretsFound ?? 0, Math.round(secretsFound))
      : prev?.bestSecretsFound;
  const updated: LevelProgress = {
    completed: true,
    stars: Math.max(prev?.stars ?? 0, stars),
    bestMoves: prev?.bestMoves != null ? Math.min(prev.bestMoves, moves) : moves,
    bestTimeSec: nextBestTime,
    bestGrade: nextBestGrade,
    bestEfficiencyScore: nextBestEfficiency,
    bestSecretsFound: nextBestSecrets,
    diamondsCollected: nextDiamonds,
    rubyFound: nextRubies > 0,
    rubiesFound: nextRubies,
  };
  const next: ProgressMap = { ...current, [levelId]: updated };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
  return next;
}

export function calculateStars(
  moves: number,
  parMoves: number,
  goodMoves: number,
  heartsRemaining: number,
  rubyFound: boolean,
): number {
  let stars = 1;
  if (moves <= goodMoves || rubyFound) {
    stars = 2;
  }
  if (moves <= parMoves && (heartsRemaining >= 2 || rubyFound)) {
    stars = 3;
  }
  return stars;
}
