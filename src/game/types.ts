export type BiomeId = 'angkor' | 'bavaria' | 'siberia' | 'caldera';

export type Direction = 'up' | 'down' | 'left' | 'right';

export type KeyColor = 'bronze' | 'silver' | 'gold';

export type SwitchPolarity = 'amber' | 'indigo';

export type ArmorId = 'explorer' | 'chain' | 'magical' | 'mithril' | 'crystal';

export type ToolId = 'mallet' | 'hook' | 'freeze' | 'phase';

export type BossArchetype = 'serpent_idol' | 'citadel_warden' | 'frost_leviathan' | 'obsidian_titan';

export type EnemyKind = 'snake' | 'red_snake' | 'yellow_spider' | 'red_spider' | 'armor_knight';

export type TileType =
  | 'empty'
  | 'wall'
  | 'cracked_wall'
  | 'dirt'
  | 'false_wall'
  | 'false_wall_open'
  | 'door_bronze'
  | 'door_silver'
  | 'door_gold'
  | 'plate'
  | 'spike_gate'
  | 'retract_spike'
  | 'ice_slide'
  | 'thin_ice'
  | 'thin_ice_cracked'
  | 'water'
  | 'frozen_water'
  | 'pit'
  | 'checkpoint'
  | 'portal'
  | 'switch_lever'
  | 'gate_amber'
  | 'gate_indigo'
  | 'teleporter_1'
  | 'teleporter_2'
  | 'turret_up'
  | 'turret_down'
  | 'turret_left'
  | 'turret_right'
  | 'fire_vent'
  | 'boss_core';

export interface GridPos {
  row: number;
  col: number;
}

export interface BoulderState {
  id: string;
  row: number;
  col: number;
  prevRow: number;
  prevCol: number;
  moveTimerMs: number;
  rumbleMs: number; // > 0 means rumbling before dropping (up to 350ms)
  falling: boolean;
  destroyed?: boolean;
}

export interface BombState {
  id: string;
  row: number;
  col: number;
  prevRow: number;
  prevCol: number;
  moveTimerMs: number;
  fuseTurns: number; // 0 = dormant, 3..1 = armed & flashing, detonates when reaching 0 after being armed
  armed: boolean;
  exploded: boolean;
}

export interface EnemyState {
  id: string;
  kind: EnemyKind;
  row: number;
  col: number;
  prevRow: number;
  prevCol: number;
  dir: Direction;
  moveTimerMs: number;
  patrolTimerMs: number;
  alive: boolean;
  deathTimerMs: number; // KO dissolve animation timer
  awake: boolean; // For armor_knight: wakes up when player is within 4 tiles
  frozenTurns: number; // > 0 when frozen solid by Freeze Hammer (up to 5 turns)
}

export interface DartTurretState {
  id: string;
  row: number;
  col: number;
  dir: Direction;
  cycleMs: number;
  frozenTurns: number;
}

export interface DartProjectileState {
  id: string;
  row: number;
  col: number;
  prevRow: number;
  prevCol: number;
  dir: Direction;
  stepTimerMs: number;
  active: boolean;
}

export interface FireVentState {
  id: string;
  row: number;
  col: number;
  dir: Direction;
  cycleMs: number;
  phase: 'safe' | 'warning' | 'active';
  frozenTurns: number;
}

export type BossAttackState = 'idle' | 'telegraph' | 'strike' | 'stunned';
export type BossAttackPattern = 'cross' | 'ring' | 'outer_ring' | 'targeted' | 'checker' | 'star';

export interface BossTileCoord {
  row: number;
  col: number;
}

export interface BossState {
  name: string;
  archetype: BossArchetype;
  row: number;
  col: number;
  phase: 1 | 2 | 3;
  sealsRemaining: number;
  maxSeals: number;
  vulnerable: boolean;
  defeated: boolean;
  hitFlashMs: number;
  awake: boolean;
  attackState: BossAttackState;
  attackTimerMs: number;
  attackDurationMs: number;
  attackPattern: BossAttackPattern;
  attackStep: number;
  telegraphTiles: BossTileCoord[];
  coreGuardMs: number;
}

export interface BossHudState {
  name: string;
  archetype: BossArchetype;
  phase: 1 | 2 | 3;
  sealsRemaining: number;
  maxSeals: number;
  vulnerable: boolean;
  fury: boolean;
  defeated: boolean;
  attackState: BossAttackState;
  coreGuarded: boolean;
  objectiveHint: string;
}

export type PickupKind =
  | 'diamond'
  | 'purple_diamond'
  | 'ruby'
  | 'chest_ruby'
  | 'chest_mallet'
  | 'chest_hook'
  | 'chest_freeze'
  | 'chest_phase'
  | 'key_bronze'
  | 'key_silver'
  | 'key_gold';

export interface PickupState {
  id: string;
  kind: PickupKind;
  row: number;
  col: number;
  collected: boolean;
}

export interface LevelDefinition {
  id: number;
  stageCode: string; // e.g. "1-1", "2-3", "4-3"
  biome: BiomeId;
  name: string;
  subtitle: string;
  parMoves: number;
  goodMoves: number;
  parTimeSec?: number;
  requiredDiamonds: number;
  rows: string[]; // ASCII map representation
  enemyDirs?: Record<string, Direction>; // key: "row,col"
  fireVentDirs?: Record<string, Direction>; // key: "row,col"
  fireVentOffsets?: Record<string, number>; // key: "row,col" -> ms offset
  turretOffsets?: Record<string, number>; // key: "row,col" -> ms offset
  bossName?: string;
  bossArchetype?: BossArchetype;
}

export interface PlayerState {
  row: number;
  col: number;
  prevRow: number;
  prevCol: number;
  facing: Direction;
  moveTimerMs: number;
  isPushing: boolean;
  slidingDir: Direction | null;
  hearts: number;
  maxHearts: number;
  invulnMs: number;
  hurtFlashMs: number;
  checkpointRow: number;
  checkpointCol: number;
  keys: Record<KeyColor, number>;
}

export interface GameSnapshot {
  grid: TileType[][];
  player: PlayerState;
  boulders: BoulderState[];
  bombs: BombState[];
  enemies: EnemyState[];
  pickups: PickupState[];
  turrets: DartTurretState[];
  darts: DartProjectileState[];
  fireVents: FireVentState[];
  boss: BossState | null;
  switchPolarity: SwitchPolarity;
  hasSwitches: boolean;
  activatedCheckpoints: string[];
  unlockedTools: ToolId[];
  activeTool: ToolId | null;
  toolCooldownMs: number;
  moves: number;
  diamondsCollected: number;
  purpleDiamondsCollected: number;
  totalPurpleDiamonds: number;
  rubiesCollected: number;
  totalRubies: number;
  secretWallsFound: number;
  totalSecretWalls: number;
  damageTaken: number;
  portalOpen: boolean;
  gatesOpen: boolean;
  spikesExtended: boolean;
  spikeCycleMs: number;
  comboCount: number;
  comboTimerMs: number;
  status: 'playing' | 'victory' | 'defeat';
  defeatDelayMs: number;
  elapsedMs: number;
}

export type GameEventType =
  | 'step'
  | 'dig'
  | 'boulder_push'
  | 'boulder_rumble'
  | 'boulder_land'
  | 'diamond'
  | 'purple_diamond'
  | 'ruby'
  | 'chest'
  | 'tool_unlock'
  | 'tool_mallet'
  | 'tool_hook'
  | 'tool_freeze'
  | 'tool_phase'
  | 'wall_break'
  | 'water_freeze'
  | 'enemy_freeze'
  | 'knight_wake'
  | 'bomb_push'
  | 'bomb_tick'
  | 'bomb_explode'
  | 'key'
  | 'door_unlock'
  | 'plate_press'
  | 'gate_toggle'
  | 'switch_toggle'
  | 'teleport'
  | 'dart_fire'
  | 'dart_block'
  | 'fire_blast'
  | 'trap_freeze'
  | 'boss_phase'
  | 'boss_telegraph'
  | 'boss_attack'
  | 'boss_shield'
  | 'boss_core_hit'
  | 'boss_defeat'
  | 'false_wall'
  | 'ice_slide'
  | 'ice_crack'
  | 'ice_break'
  | 'spike_extend'
  | 'spike_retract'
  | 'snake_crush'
  | 'player_hurt'
  | 'checkpoint'
  | 'portal_open'
  | 'victory'
  | 'defeat'
  | 'undo';

export interface GameEvent {
  type: GameEventType;
  row?: number;
  col?: number;
  toRow?: number;
  toCol?: number;
  combo?: number;
  keyColor?: KeyColor;
  toolId?: ToolId;
  currencyGain?: number;
  polarity?: SwitchPolarity;
  bossPhase?: number;
}

export type PerformanceGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface PerformanceBreakdown {
  grade: PerformanceGrade;
  gradeTitle: string;
  efficiencyScore: number; // 0..100
  timeDeltaSec: number; // elapsedSeconds - parTimeSec (<= 0 is under/on par)
  timePoints: number;
  maxTimePoints: number;
  moveDelta: number; // moves - parMoves (<= 0 is under/on par)
  movePoints: number;
  maxMovePoints: number;
  secretsFound: number; // secretWallsFound + rubiesCollected
  totalSecrets: number; // totalSecretWalls + totalRubies
  secretsPoints: number;
  maxSecretsPoints: number;
  vitalityPoints: number;
  maxVitalityPoints: number;
  flawless: boolean;
}

export interface LevelProgress {
  completed: boolean;
  stars: number; // 0..3
  bestMoves: number | null;
  bestTimeSec?: number | null;
  bestGrade?: PerformanceGrade;
  bestEfficiencyScore?: number;
  bestSecretsFound?: number;
  diamondsCollected?: number;
  rubyFound: boolean;
  rubiesFound?: number;
}

export type ProgressMap = Record<number, LevelProgress>;

export interface ArmorSpec {
  id: ArmorId;
  name: string;
  bonusHearts: number;
  cost: number;
  description: string;
  swatchHex: string;
  trimHex: string;
  vestHex: number;
  tunicHex: number;
  trimColorNum: number;
  emissiveHex: number;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
}

export interface PlayerProfile {
  walletDiamonds: number;
  ownedArmors: ArmorId[];
  equippedArmor: ArmorId;
  unlockedTools: ToolId[];
}

export type AppScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export interface HudState {
  levelId: number;
  stageCode: string;
  biome: BiomeId;
  levelName: string;
  levelSubtitle: string;
  hearts: number;
  maxHearts: number;
  diamondsCollected: number;
  requiredDiamonds: number;
  purpleDiamondsCollected: number;
  totalPurpleDiamonds: number;
  rubiesCollected: number;
  totalRubies: number;
  secretWallsFound: number;
  totalSecretWalls: number;
  damageTaken: number;
  keys: Record<KeyColor, number>;
  moves: number;
  parMoves: number;
  goodMoves: number;
  parTimeSec: number;
  elapsedSeconds: number;
  elapsedMs: number;
  exploredPercent: number;
  canUndo: boolean;
  hasCheckpoint: boolean;
  portalOpen: boolean;
  status: 'playing' | 'victory' | 'defeat';
  starsEarned: number;
  hurtFlash: boolean;
  unlockedTools: ToolId[];
  activeTool: ToolId | null;
  toolCooldownRatio: number; // 0 = ready, 1 = just used
  compassAngleDeg: number; // 0 = Up/North, 90 = Right/East, 180 = Down/South, -90 = Left/West
  compassTargetKind: 'diamond' | 'boss' | 'portal';
  switchPolarity: SwitchPolarity;
  hasSwitches: boolean;
  boss: BossHudState | null;
}

export interface SpeedrunSettings {
  enabled: boolean;
}

export interface ChamberSplit {
  id: string;
  levelId: number;
  stageCode: string;
  levelName: string;
  biome: BiomeId;
  splitMs: number;
  cumulativeMs: number;
  deltaMs: number | null; // null on first PB; negative = faster than PB, positive = slower
  isBestSplit: boolean;
  moves: number;
  grade: PerformanceGrade;
  completedAt: number;
}

export interface SpeedrunData {
  splits: ChamberSplit[];
  bestSplits: Record<number, number>;
}

export interface MinimapSnapshot {
  rows: number;
  cols: number;
  grid: TileType[][];
  explored: Uint8Array;
  exploredPercent: number;
  playerRow: number;
  playerCol: number;
  activatedCheckpoints: string[];
  pickups: Array<{ kind: PickupKind; row: number; col: number; collected: boolean }>;
  portalOpen: boolean;
  switchPolarity: SwitchPolarity;
  boss: { row: number; col: number; defeated: boolean } | null;
}

export interface RelicBannerInfo {
  title: string;
  subtitle: string;
  kind: 'ruby' | 'diamond' | 'key' | 'mallet' | 'hook' | 'freeze' | 'phase';
}
