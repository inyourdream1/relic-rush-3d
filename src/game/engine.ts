import {
  BOSS_ACTIVE_RANGE,
  BOSS_CORE_GUARD_MS,
  BOSS_ENRAGED_IDLE_MS,
  BOSS_ENRAGED_TELEGRAPH_MS,
  BOSS_FURY_IDLE_MS,
  BOSS_FURY_TELEGRAPH_MS,
  BOSS_IDLE_MS,
  BOSS_STRIKE_MS,
  BOSS_STUN_MS,
  BOSS_TELEGRAPH_MS,
  BOSS_WAKE_GRACE_MS,
  BOSS_WAKE_RANGE,
  getBossIdleCooldownMs,
  getBossMaxHp,
  getBossTelegraphDurationMs,
  isBossInFury,
  pickBossAttackPattern,
  pickBossCounterPattern,
  shouldBossFireVolleyDarts,
} from './bossConfig';
import { BASE_MAX_HEARTS, calculateStars } from './storage';
import {
  BombState,
  BossArchetype,
  BossAttackPattern,
  BossHudState,
  BossState,
  BossTileCoord,
  BoulderState,
  DartProjectileState,
  DartTurretState,
  Direction,
  EnemyState,
  FireVentState,
  GameEvent,
  GameSnapshot,
  HudState,
  LevelDefinition,
  MinimapSnapshot,
  PickupState,
  PlayerState,
  TileType,
  ToolId,
} from './types';

export {
  BOSS_ACTIVE_RANGE,
  BOSS_CORE_GUARD_MS,
  BOSS_ENRAGED_IDLE_MS,
  BOSS_ENRAGED_TELEGRAPH_MS,
  BOSS_FURY_IDLE_MS,
  BOSS_FURY_TELEGRAPH_MS,
  BOSS_IDLE_MS,
  BOSS_STRIKE_MS,
  BOSS_STUN_MS,
  BOSS_TELEGRAPH_MS,
  BOSS_WAKE_GRACE_MS,
  BOSS_WAKE_RANGE,
};

export const EXPLORE_RADIUS = 6.2;

export const STEP_ANIM_MS = 140;
export const SLIDE_STEP_MS = 105;
export const BOULDER_RUMBLE_MS = 350;
export const BOULDER_FALL_STEP_MS = 140;
export const SNAKE_PATROL_MS = 540;
export const RED_SNAKE_PATROL_MS = 340;
export const YELLOW_SPIDER_PATROL_MS = 440;
export const RED_SPIDER_PATROL_MS = 320;
export const KNIGHT_CHASE_MS = 520;
export const KNIGHT_WAKE_RANGE = 4;
export const SPIKE_SAFE_MS = 1500;
export const SPIKE_WARN_MS = 550;
export const SPIKE_EXTENDED_MS = 1150;
export const SPIKE_PERIOD_MS = SPIKE_SAFE_MS + SPIKE_WARN_MS + SPIKE_EXTENDED_MS;
export const DART_CYCLE_MS = 2300;
export const DART_WARN_MS = 550;
export const DART_STEP_MS = 135;
export const FIRE_SAFE_MS = 1600;
export const FIRE_WARN_MS = 600;
export const FIRE_ACTIVE_MS = 1100;
export const FIRE_PERIOD_MS = FIRE_SAFE_MS + FIRE_WARN_MS + FIRE_ACTIVE_MS;
export const FIRE_JET_RANGE = 2;
export const MAX_UNDO_HISTORY = 450;
export const DEFEAT_BEAT_MS = 520;
export const TOOL_COOLDOWN_MS = 420;
export const HOOK_MAX_RANGE = 4;
export const FREEZE_TURNS = 5;
export const BOMB_FUSE_TURNS = 3;

const DIR_DELTA: Record<Direction, { dr: number; dc: number }> = {
  up: { dr: -1, dc: 0 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
  right: { dr: 0, dc: 1 },
};

function oppositeDir(dir: Direction): Direction {
  if (dir === 'left') return 'right';
  if (dir === 'right') return 'left';
  if (dir === 'up') return 'down';
  return 'up';
}

function cloneSnapshot(s: GameSnapshot): GameSnapshot {
  return {
    grid: s.grid.map((row) => [...row]),
    player: {
      ...s.player,
      keys: { ...s.player.keys },
    },
    boulders: s.boulders.map((b) => ({ ...b })),
    bombs: s.bombs.map((b) => ({ ...b })),
    enemies: s.enemies.map((e) => ({ ...e })),
    pickups: s.pickups.map((p) => ({ ...p })),
    turrets: s.turrets.map((t) => ({ ...t })),
    darts: s.darts.map((d) => ({ ...d })),
    fireVents: s.fireVents.map((f) => ({ ...f })),
    boss: s.boss
      ? {
          ...s.boss,
          telegraphTiles: s.boss.telegraphTiles.map((t) => ({ ...t })),
        }
      : null,
    switchPolarity: s.switchPolarity,
    hasSwitches: s.hasSwitches,
    activatedCheckpoints: [...s.activatedCheckpoints],
    unlockedTools: [...s.unlockedTools],
    activeTool: s.activeTool,
    toolCooldownMs: s.toolCooldownMs,
    moves: s.moves,
    diamondsCollected: s.diamondsCollected,
    purpleDiamondsCollected: s.purpleDiamondsCollected,
    totalPurpleDiamonds: s.totalPurpleDiamonds,
    rubiesCollected: s.rubiesCollected,
    totalRubies: s.totalRubies,
    secretWallsFound: s.secretWallsFound,
    totalSecretWalls: s.totalSecretWalls,
    damageTaken: s.damageTaken,
    portalOpen: s.portalOpen,
    gatesOpen: s.gatesOpen,
    spikesExtended: s.spikesExtended,
    spikeCycleMs: s.spikeCycleMs,
    comboCount: s.comboCount,
    comboTimerMs: s.comboTimerMs,
    status: s.status,
    defeatDelayMs: s.defeatDelayMs,
    elapsedMs: s.elapsedMs,
  };
}

function getBossObjectiveHint(boss: BossState): string {
  if (boss.defeated) return 'Guardian shattered — enter the Exit Portal';
  const fury = isBossInFury(boss.archetype, boss.sealsRemaining, boss.defeated);
  if (boss.vulnerable && boss.coreGuardMs > 0) {
    return fury
      ? 'FURY counterattack! Evade the shockwave, then strike again'
      : 'Counterattack! Dodge the shockwave, then strike the core again';
  }
  if (boss.attackState === 'telegraph' || boss.attackState === 'strike') {
    return fury
      ? 'FURY barrage incoming! Clear the danger tiles fast'
      : 'Incoming strike! Step off the glowing danger tiles';
  }
  const hitsLabel = boss.sealsRemaining > 1 ? `${boss.sealsRemaining} HP left` : 'Final blow';
  const furyPrefix = fury ? 'FURY · ' : '';
  if (boss.archetype === 'serpent_idol') {
    if (boss.phase === 1) return 'Phase 1 · Dodge venom strikes & drop the overhead boulder';
    return `${furyPrefix}Core exposed (${hitsLabel})! Strike with Mystic Mallet`;
  }
  if (boss.archetype === 'citadel_warden') {
    if (boss.phase === 1) return 'Phase 1 · Dodge volleys & blast the Warden with a Powder Bomb';
    return `${furyPrefix}Core exposed (${hitsLabel})! Yank with Hook or strike with Mallet`;
  }
  if (boss.archetype === 'frost_leviathan') {
    if (boss.phase === 1) return 'Phase 1 · Dodge frost novas & freeze the Leviathan';
    return `${furyPrefix}Core exposed (${hitsLabel})! Yank with Hook or strike with Mallet`;
  }
  if (boss.phase === 1) return 'Phase 1 · Dodge magma lanes & drop an overhead boulder';
  if (boss.phase === 2) return 'Phase 2 · Dodge shockwaves & blast the Titan with a Powder Bomb';
  if (!boss.vulnerable) return 'Phase 3 · Freeze both flanking magma vents to expose the core';
  return `${furyPrefix}Core exposed (${hitsLabel})! Strike with Mystic Mallet`;
}

export interface EngineOptions {
  maxHearts?: number;
  unlockedTools?: ToolId[];
}

export function parseLevel(level: LevelDefinition, options: EngineOptions = {}): GameSnapshot {
  const height = level.rows.length;
  const width = level.rows[0].length;
  const grid: TileType[][] = [];
  const boulders: BoulderState[] = [];
  const bombs: BombState[] = [];
  const enemies: EnemyState[] = [];
  const pickups: PickupState[] = [];
  const turrets: DartTurretState[] = [];
  const fireVents: FireVentState[] = [];
  let boss: BossState | null = null;
  let hasSwitches = false;

  let spawnRow = 1;
  let spawnCol = 1;
  let totalRubies = 0;
  let totalSecretWalls = 0;
  let totalPurpleDiamonds = 0;

  for (let r = 0; r < height; r++) {
    const rowStr = level.rows[r];
    const rowTiles: TileType[] = [];
    for (let c = 0; c < width; c++) {
      const ch = rowStr[c] ?? '#';
      switch (ch) {
        case '#':
          rowTiles.push('wall');
          break;
        case 'W':
          rowTiles.push('cracked_wall');
          break;
        case ':':
          rowTiles.push('dirt');
          break;
        case 'F':
          totalSecretWalls++;
          rowTiles.push('false_wall');
          break;
        case 'B':
          rowTiles.push('door_bronze');
          break;
        case 'V':
          rowTiles.push('door_silver');
          break;
        case 'G':
          rowTiles.push('door_gold');
          break;
        case '^':
          rowTiles.push('plate');
          break;
        case 'X':
          rowTiles.push('spike_gate');
          break;
        case '!':
          rowTiles.push('retract_spike');
          break;
        case 'I':
          rowTiles.push('ice_slide');
          break;
        case '~':
          rowTiles.push('thin_ice');
          break;
        case '=':
          rowTiles.push('water');
          break;
        case '_':
          rowTiles.push('pit');
          break;
        case 'C':
          rowTiles.push('checkpoint');
          break;
        case 'E':
          rowTiles.push('portal');
          break;
        case 'L':
          hasSwitches = true;
          rowTiles.push('switch_lever');
          break;
        case 'a':
          hasSwitches = true;
          rowTiles.push('gate_amber');
          break;
        case 'i':
          hasSwitches = true;
          rowTiles.push('gate_indigo');
          break;
        case '1':
          rowTiles.push('teleporter_1');
          break;
        case '2':
          rowTiles.push('teleporter_2');
          break;
        case '>':
        case '<':
        case 'v':
        case 'u': {
          const dir: Direction =
            ch === '>' ? 'right' : ch === '<' ? 'left' : ch === 'v' ? 'down' : 'up';
          const tileType: TileType =
            dir === 'right'
              ? 'turret_right'
              : dir === 'left'
                ? 'turret_left'
                : dir === 'down'
                  ? 'turret_down'
                  : 'turret_up';
          const offset = level.turretOffsets?.[`${r},${c}`] ?? 0;
          turrets.push({
            id: `turret_${r}_${c}`,
            row: r,
            col: c,
            dir,
            cycleMs: offset % DART_CYCLE_MS,
            frozenTurns: 0,
          });
          rowTiles.push(tileType);
          break;
        }
        case 'f': {
          const dir = level.fireVentDirs?.[`${r},${c}`] ?? 'down';
          const offset = (level.fireVentOffsets?.[`${r},${c}`] ?? 0) % FIRE_PERIOD_MS;
          const phase =
            offset < FIRE_SAFE_MS
              ? 'safe'
              : offset < FIRE_SAFE_MS + FIRE_WARN_MS
                ? 'warning'
                : 'active';
          fireVents.push({
            id: `fire_${r}_${c}`,
            row: r,
            col: c,
            dir,
            cycleMs: offset,
            phase,
            frozenTurns: 0,
          });
          rowTiles.push('fire_vent');
          break;
        }
        case '@': {
          const archetype: BossArchetype = level.bossArchetype ?? 'obsidian_titan';
          const maxSeals = getBossMaxHp(archetype);
          boss = {
            name: level.bossName ?? 'Obsidian Titan',
            archetype,
            row: r,
            col: c,
            phase: 1,
            sealsRemaining: maxSeals,
            maxSeals,
            vulnerable: false,
            defeated: false,
            hitFlashMs: 0,
            awake: false,
            attackState: 'idle',
            attackTimerMs: BOSS_WAKE_GRACE_MS,
            attackDurationMs: BOSS_WAKE_GRACE_MS,
            attackPattern: 'cross',
            attackStep: 0,
            telegraphTiles: [],
            coreGuardMs: 0,
          };
          rowTiles.push('boss_core');
          break;
        }
        case 'P':
          spawnRow = r;
          spawnCol = c;
          rowTiles.push('empty');
          break;
        case 'O':
          boulders.push({
            id: `boulder_${r}_${c}`,
            row: r,
            col: c,
            prevRow: r,
            prevCol: c,
            moveTimerMs: 0,
            rumbleMs: 0,
            falling: false,
            destroyed: false,
          });
          rowTiles.push('empty');
          break;
        case '*':
          bombs.push({
            id: `bomb_${r}_${c}`,
            row: r,
            col: c,
            prevRow: r,
            prevCol: c,
            moveTimerMs: 0,
            fuseTurns: 0,
            armed: false,
            exploded: false,
          });
          rowTiles.push('empty');
          break;
        case 'S': {
          const customDir = level.enemyDirs?.[`${r},${c}`] ?? 'right';
          enemies.push({
            id: `snake_${r}_${c}`,
            kind: 'snake',
            row: r,
            col: c,
            prevRow: r,
            prevCol: c,
            dir: customDir,
            moveTimerMs: 0,
            patrolTimerMs: 0,
            alive: true,
            deathTimerMs: 0,
            awake: true,
            frozenTurns: 0,
          });
          rowTiles.push('empty');
          break;
        }
        case 'r': {
          const customDir = level.enemyDirs?.[`${r},${c}`] ?? 'right';
          enemies.push({
            id: `red_snake_${r}_${c}`,
            kind: 'red_snake',
            row: r,
            col: c,
            prevRow: r,
            prevCol: c,
            dir: customDir,
            moveTimerMs: 0,
            patrolTimerMs: 0,
            alive: true,
            deathTimerMs: 0,
            awake: true,
            frozenTurns: 0,
          });
          rowTiles.push('empty');
          break;
        }
        case 'Y': {
          const customDir = level.enemyDirs?.[`${r},${c}`] ?? 'right';
          enemies.push({
            id: `yellow_spider_${r}_${c}`,
            kind: 'yellow_spider',
            row: r,
            col: c,
            prevRow: r,
            prevCol: c,
            dir: customDir,
            moveTimerMs: 0,
            patrolTimerMs: 0,
            alive: true,
            deathTimerMs: 0,
            awake: true,
            frozenTurns: 0,
          });
          rowTiles.push('empty');
          break;
        }
        case 'A': {
          const customDir = level.enemyDirs?.[`${r},${c}`] ?? 'right';
          enemies.push({
            id: `spider_${r}_${c}`,
            kind: 'red_spider',
            row: r,
            col: c,
            prevRow: r,
            prevCol: c,
            dir: customDir,
            moveTimerMs: 0,
            patrolTimerMs: 0,
            alive: true,
            deathTimerMs: 0,
            awake: true,
            frozenTurns: 0,
          });
          rowTiles.push('empty');
          break;
        }
        case 'K':
          enemies.push({
            id: `knight_${r}_${c}`,
            kind: 'armor_knight',
            row: r,
            col: c,
            prevRow: r,
            prevCol: c,
            dir: 'down',
            moveTimerMs: 0,
            patrolTimerMs: 0,
            alive: true,
            deathTimerMs: 0,
            awake: false,
            frozenTurns: 0,
          });
          rowTiles.push('empty');
          break;
        case 'D':
          pickups.push({
            id: `diamond_${r}_${c}`,
            kind: 'diamond',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'p':
          totalPurpleDiamonds++;
          pickups.push({
            id: `purple_${r}_${c}`,
            kind: 'purple_diamond',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'R':
          totalRubies++;
          pickups.push({
            id: `ruby_${r}_${c}`,
            kind: 'ruby',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'T':
          totalRubies++;
          pickups.push({
            id: `chest_${r}_${c}`,
            kind: 'chest_ruby',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'M':
          pickups.push({
            id: `chest_mallet_${r}_${c}`,
            kind: 'chest_mallet',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'H':
          pickups.push({
            id: `chest_hook_${r}_${c}`,
            kind: 'chest_hook',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'Z':
          pickups.push({
            id: `chest_freeze_${r}_${c}`,
            kind: 'chest_freeze',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'Q':
          pickups.push({
            id: `chest_phase_${r}_${c}`,
            kind: 'chest_phase',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'b':
          pickups.push({
            id: `key_bronze_${r}_${c}`,
            kind: 'key_bronze',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 's':
          pickups.push({
            id: `key_silver_${r}_${c}`,
            kind: 'key_silver',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        case 'g':
          pickups.push({
            id: `key_gold_${r}_${c}`,
            kind: 'key_gold',
            row: r,
            col: c,
            collected: false,
          });
          rowTiles.push('empty');
          break;
        default:
          rowTiles.push('empty');
          break;
      }
    }
    grid.push(rowTiles);
  }

  const maxHearts = Math.max(BASE_MAX_HEARTS, options.maxHearts ?? BASE_MAX_HEARTS);
  const unlockedTools = Array.from(new Set(options.unlockedTools ?? []));

  const player: PlayerState = {
    row: spawnRow,
    col: spawnCol,
    prevRow: spawnRow,
    prevCol: spawnCol,
    facing: 'right',
    moveTimerMs: 0,
    isPushing: false,
    slidingDir: null,
    hearts: maxHearts,
    maxHearts,
    invulnMs: 0,
    hurtFlashMs: 0,
    checkpointRow: spawnRow,
    checkpointCol: spawnCol,
    keys: { bronze: 0, silver: 0, gold: 0 },
  };

  return {
    grid,
    player,
    boulders,
    bombs,
    enemies,
    pickups,
    turrets,
    darts: [],
    fireVents,
    boss,
    switchPolarity: 'amber',
    hasSwitches,
    activatedCheckpoints: [],
    unlockedTools,
    activeTool: unlockedTools.length > 0 ? unlockedTools[0] : null,
    toolCooldownMs: 0,
    moves: 0,
    diamondsCollected: 0,
    purpleDiamondsCollected: 0,
    totalPurpleDiamonds,
    rubiesCollected: 0,
    totalRubies,
    secretWallsFound: 0,
    totalSecretWalls,
    damageTaken: 0,
    portalOpen: level.requiredDiamonds === 0 && !boss,
    gatesOpen: false,
    spikesExtended: false,
    spikeCycleMs: 0,
    comboCount: 0,
    comboTimerMs: 0,
    status: 'playing',
    defeatDelayMs: 0,
    elapsedMs: 0,
  };
}

export class RelicRushEngine {
  public level: LevelDefinition;
  public state: GameSnapshot;
  public explored: Uint8Array;
  private exploredCount = 0;
  private undoStack: GameSnapshot[] = [];
  private checkpointSnapshot: GameSnapshot | null = null;
  private initialOptions: EngineOptions;
  private sessionClaimedCurrencyIds = new Set<string>();
  private portalPos: { row: number; col: number } = { row: 0, col: 0 };
  private teleporterPairs = new Map<string, { row: number; col: number }>();
  private dartSeq = 0;

  constructor(level: LevelDefinition, options: EngineOptions = {}) {
    this.level = level;
    this.initialOptions = {
      maxHearts: options.maxHearts ?? BASE_MAX_HEARTS,
      unlockedTools: [...(options.unlockedTools ?? [])],
    };
    this.state = parseLevel(level, this.initialOptions);
    this.portalPos = this.findPortalPos();
    this.buildTeleporterPairs();
    this.explored = new Uint8Array(this.rows * this.cols);
    this.exploredCount = 0;
    this.checkpointSnapshot = null;
    this.sessionClaimedCurrencyIds.clear();
    this.updatePressurePlates();
    this.revealAround(this.state.player.row, this.state.player.col);
  }

  private buildTeleporterPairs(): void {
    this.teleporterPairs.clear();
    const ch1: Array<{ row: number; col: number }> = [];
    const ch2: Array<{ row: number; col: number }> = [];
    for (let r = 0; r < this.state.grid.length; r++) {
      for (let c = 0; c < this.state.grid[r].length; c++) {
        const t = this.state.grid[r][c];
        if (t === 'teleporter_1') ch1.push({ row: r, col: c });
        else if (t === 'teleporter_2') ch2.push({ row: r, col: c });
      }
    }
    const pairList = (list: Array<{ row: number; col: number }>) => {
      for (let i = 0; i + 1 < list.length; i += 2) {
        const a = list[i];
        const b = list[i + 1];
        this.teleporterPairs.set(`${a.row},${a.col}`, b);
        this.teleporterPairs.set(`${b.row},${b.col}`, a);
      }
    };
    pairList(ch1);
    pairList(ch2);
  }

  private findPortalPos(): { row: number; col: number } {
    for (let r = 0; r < this.state.grid.length; r++) {
      for (let c = 0; c < this.state.grid[r].length; c++) {
        if (this.state.grid[r][c] === 'portal') return { row: r, col: c };
      }
    }
    return { row: this.state.player.row, col: this.state.player.col };
  }

  public get rows(): number {
    return this.state.grid.length;
  }

  public get cols(): number {
    return this.state.grid[0].length;
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0 && this.state.status === 'playing';
  }

  public get hasCheckpoint(): boolean {
    return this.checkpointSnapshot !== null;
  }

  public setMaxHearts(nextMaxHearts: number): void {
    const clamped = Math.max(BASE_MAX_HEARTS, nextMaxHearts);
    const diff = clamped - this.state.player.maxHearts;
    this.initialOptions.maxHearts = clamped;
    this.state.player.maxHearts = clamped;
    if (diff > 0) {
      this.state.player.hearts = Math.min(clamped, this.state.player.hearts + diff);
    } else {
      this.state.player.hearts = Math.min(clamped, this.state.player.hearts);
    }
    if (this.checkpointSnapshot) {
      this.checkpointSnapshot.player.maxHearts = clamped;
      this.checkpointSnapshot.player.hearts = Math.min(clamped, Math.max(1, this.checkpointSnapshot.player.hearts + Math.max(0, diff)));
    }
  }

  public syncUnlockedTools(tools: ToolId[]): void {
    this.initialOptions.unlockedTools = [...tools];
    for (const t of tools) {
      if (!this.state.unlockedTools.includes(t)) {
        this.state.unlockedTools.push(t);
      }
    }
    if (!this.state.activeTool && this.state.unlockedTools.length > 0) {
      this.state.activeTool = this.state.unlockedTools[0];
    }
  }

  public selectTool(tool: ToolId): boolean {
    if (!this.state.unlockedTools.includes(tool)) return false;
    this.state.activeTool = tool;
    return true;
  }

  public revealAround(centerRow: number, centerCol: number, radius = EXPLORE_RADIUS): void {
    const r2 = radius * radius;
    const minR = Math.max(0, Math.floor(centerRow - radius));
    const maxR = Math.min(this.rows - 1, Math.ceil(centerRow + radius));
    const minC = Math.max(0, Math.floor(centerCol - radius));
    const maxC = Math.min(this.cols - 1, Math.ceil(centerCol + radius));
    for (let r = minR; r <= maxR; r++) {
      const dr = r - centerRow;
      for (let c = minC; c <= maxC; c++) {
        const dc = c - centerCol;
        if (dr * dr + dc * dc <= r2) {
          const idx = r * this.cols + c;
          if (this.explored[idx] === 0) {
            this.explored[idx] = 1;
            this.exploredCount++;
          }
        }
      }
    }
  }

  public loadLevel(level: LevelDefinition, options?: EngineOptions): void {
    this.level = level;
    if (options) {
      this.initialOptions = {
        maxHearts: options.maxHearts ?? this.initialOptions.maxHearts ?? BASE_MAX_HEARTS,
        unlockedTools: [...(options.unlockedTools ?? this.initialOptions.unlockedTools ?? [])],
      };
    }
    this.state = parseLevel(level, this.initialOptions);
    this.portalPos = this.findPortalPos();
    this.buildTeleporterPairs();
    this.explored = new Uint8Array(this.rows * this.cols);
    this.exploredCount = 0;
    this.undoStack = [];
    this.checkpointSnapshot = null;
    this.sessionClaimedCurrencyIds.clear();
    this.updatePressurePlates();
    this.revealAround(this.state.player.row, this.state.player.col);
  }

  public restart(): void {
    this.state = parseLevel(this.level, this.initialOptions);
    this.portalPos = this.findPortalPos();
    this.buildTeleporterPairs();
    this.explored = new Uint8Array(this.rows * this.cols);
    this.exploredCount = 0;
    this.undoStack = [];
    this.checkpointSnapshot = null;
    this.sessionClaimedCurrencyIds.clear();
    this.updatePressurePlates();
    this.revealAround(this.state.player.row, this.state.player.col);
  }

  /**
   * Restores the lightweight checkpoint snapshot (preserving explored fog-of-war).
   */
  public restartToCheckpoint(): boolean {
    if (!this.checkpointSnapshot) {
      this.restart();
      return false;
    }
    const currentElapsedMs = this.state.elapsedMs;
    this.pushUndoSnapshot();
    const restored = cloneSnapshot(this.checkpointSnapshot);
    restored.elapsedMs = currentElapsedMs;
    restored.player.moveTimerMs = 0;
    restored.player.prevRow = restored.player.row;
    restored.player.prevCol = restored.player.col;
    restored.player.slidingDir = null;
    restored.player.isPushing = false;
    restored.player.hurtFlashMs = 0;
    restored.player.invulnMs = 600;
    restored.toolCooldownMs = 0;
    for (const b of restored.boulders) {
      b.prevRow = b.row;
      b.prevCol = b.col;
      b.moveTimerMs = 0;
      b.rumbleMs = 0;
      b.falling = false;
    }
    for (const bm of restored.bombs) {
      bm.prevRow = bm.row;
      bm.prevCol = bm.col;
      bm.moveTimerMs = 0;
    }
    this.state = restored;
    this.updatePressurePlates();
    this.revealAround(this.state.player.row, this.state.player.col);
    return true;
  }

  public undo(): GameEvent[] {
    if (this.undoStack.length === 0) return [];
    const currentElapsedMs = this.state.elapsedMs;
    const prev = this.undoStack.pop()!;
    this.state = prev;
    this.state.elapsedMs = currentElapsedMs;
    this.state.player.moveTimerMs = 0;
    this.state.player.prevRow = this.state.player.row;
    this.state.player.prevCol = this.state.player.col;
    this.state.player.slidingDir = null;
    this.state.player.isPushing = false;
    this.state.toolCooldownMs = 0;
    for (const b of this.state.boulders) {
      b.prevRow = b.row;
      b.prevCol = b.col;
      b.moveTimerMs = 0;
    }
    for (const bm of this.state.bombs) {
      bm.prevRow = bm.row;
      bm.prevCol = bm.col;
      bm.moveTimerMs = 0;
    }
    this.revealAround(this.state.player.row, this.state.player.col);
    return [{ type: 'undo' }];
  }

  public getMinimapSnapshot(): MinimapSnapshot {
    const total = Math.max(1, this.rows * this.cols);
    return {
      rows: this.rows,
      cols: this.cols,
      grid: this.state.grid,
      explored: this.explored,
      exploredPercent: Math.min(100, Math.round((this.exploredCount / total) * 100)),
      playerRow: this.state.player.row,
      playerCol: this.state.player.col,
      activatedCheckpoints: [...this.state.activatedCheckpoints],
      pickups: this.state.pickups.map((p) => ({
        kind: p.kind,
        row: p.row,
        col: p.col,
        collected: p.collected,
      })),
      portalOpen: this.state.portalOpen,
      switchPolarity: this.state.switchPolarity,
      boss: this.state.boss
        ? {
            row: this.state.boss.row,
            col: this.state.boss.col,
            defeated: this.state.boss.defeated,
          }
        : null,
    };
  }

  public getSpikePhase(): 'safe' | 'warning' | 'extended' {
    const t = this.state.spikeCycleMs % SPIKE_PERIOD_MS;
    if (t < SPIKE_SAFE_MS) return 'safe';
    if (t < SPIKE_SAFE_MS + SPIKE_WARN_MS) return 'warning';
    return 'extended';
  }

  public getFireVentJetTiles(vent: FireVentState): Array<{ row: number; col: number }> {
    const tiles: Array<{ row: number; col: number }> = [];
    if (vent.frozenTurns > 0) return tiles;
    const { dr, dc } = DIR_DELTA[vent.dir];
    for (let dist = 1; dist <= FIRE_JET_RANGE; dist++) {
      const r = vent.row + dr * dist;
      const c = vent.col + dc * dist;
      if (!this.inBounds(r, c)) break;
      const tile = this.state.grid[r][c];
      if (this.isObstacleForProjectile(tile, r, c)) break;
      if (this.getBoulderAt(r, c)) break;
      tiles.push({ row: r, col: c });
    }
    return tiles;
  }

  private computeCompass(): { angleDeg: number; targetKind: 'diamond' | 'boss' | 'portal' } {
    const p = this.state.player;
    let targetRow = this.portalPos.row;
    let targetCol = this.portalPos.col;
    let targetKind: 'diamond' | 'boss' | 'portal' = 'portal';

    if (this.state.diamondsCollected < this.level.requiredDiamonds) {
      let bestDist2 = Infinity;
      for (const pk of this.state.pickups) {
        if (pk.collected || pk.kind !== 'diamond') continue;
        const dr = pk.row - p.row;
        const dc = pk.col - p.col;
        const d2 = dr * dr + dc * dc;
        if (d2 < bestDist2) {
          bestDist2 = d2;
          targetRow = pk.row;
          targetCol = pk.col;
          targetKind = 'diamond';
        }
      }
    } else if (this.state.boss && !this.state.boss.defeated) {
      targetRow = this.state.boss.row;
      targetCol = this.state.boss.col;
      targetKind = 'boss';
    }

    const dx = targetCol - p.col;
    const dy = targetRow - p.row;
    if (dx === 0 && dy === 0) {
      return { angleDeg: 0, targetKind };
    }
    // 0 deg = North (-row / Up), 90 deg = East (+col / Right), 180 = South, -90 = West
    const angleDeg = Math.round((Math.atan2(dx, -dy) * 180) / Math.PI);
    return { angleDeg, targetKind };
  }

  public getHudState(): HudState {
    const s = this.state;
    const starsEarned =
      s.status === 'victory'
        ? calculateStars(
            s.moves,
            this.level.parMoves,
            this.level.goodMoves,
            s.player.hearts,
            s.rubiesCollected > 0,
          )
        : 0;
    const compass = this.computeCompass();
    const bossHud: BossHudState | null = s.boss
      ? {
          name: s.boss.name,
          archetype: s.boss.archetype,
          phase: s.boss.phase,
          sealsRemaining: s.boss.sealsRemaining,
          maxSeals: s.boss.maxSeals,
          vulnerable: s.boss.vulnerable,
          fury: isBossInFury(s.boss.archetype, s.boss.sealsRemaining, s.boss.defeated),
          defeated: s.boss.defeated,
          attackState: s.boss.attackState,
          coreGuarded: s.boss.coreGuardMs > 0,
          objectiveHint: getBossObjectiveHint(s.boss),
        }
      : null;

    const totalTiles = Math.max(1, this.rows * this.cols);
    const exploredPercent = Math.min(100, Math.round((this.exploredCount / totalTiles) * 100));

    return {
      levelId: this.level.id,
      stageCode: this.level.stageCode,
      biome: this.level.biome,
      levelName: this.level.name,
      levelSubtitle: this.level.subtitle,
      hearts: s.player.hearts,
      maxHearts: s.player.maxHearts,
      diamondsCollected: s.diamondsCollected,
      requiredDiamonds: this.level.requiredDiamonds,
      purpleDiamondsCollected: s.purpleDiamondsCollected,
      totalPurpleDiamonds: s.totalPurpleDiamonds,
      rubiesCollected: s.rubiesCollected,
      totalRubies: s.totalRubies,
      secretWallsFound: s.secretWallsFound,
      totalSecretWalls: s.totalSecretWalls,
      damageTaken: s.damageTaken,
      keys: { ...s.player.keys },
      moves: s.moves,
      parMoves: this.level.parMoves,
      goodMoves: this.level.goodMoves,
      parTimeSec: this.level.parTimeSec ?? Math.max(30, Math.round(this.level.parMoves * 0.6)),
      elapsedSeconds: Math.floor(s.elapsedMs / 1000),
      elapsedMs: Math.max(0, Math.round(s.elapsedMs)),
      exploredPercent,
      canUndo: this.canUndo,
      hasCheckpoint: this.hasCheckpoint,
      portalOpen: s.portalOpen,
      status: s.status,
      starsEarned,
      hurtFlash: s.player.hurtFlashMs > 0,
      unlockedTools: [...s.unlockedTools],
      activeTool: s.activeTool,
      toolCooldownRatio: Math.min(1, s.toolCooldownMs / TOOL_COOLDOWN_MS),
      compassAngleDeg: compass.angleDeg,
      compassTargetKind: compass.targetKind,
      switchPolarity: s.switchPolarity,
      hasSwitches: s.hasSwitches,
      boss: bossHud,
    };
  }

  private inBounds(r: number, c: number): boolean {
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
  }

  private getBoulderAt(r: number, c: number): BoulderState | undefined {
    return this.state.boulders.find((b) => !b.destroyed && b.row === r && b.col === c);
  }

  private getBombAt(r: number, c: number): BombState | undefined {
    return this.state.bombs.find((b) => !b.exploded && b.row === r && b.col === c);
  }

  private getAliveEnemyAt(r: number, c: number): EnemyState | undefined {
    return this.state.enemies.find((e) => e.alive && e.row === r && e.col === c);
  }

  private getUncollectedPickupAt(r: number, c: number): PickupState | undefined {
    return this.state.pickups.find((p) => !p.collected && p.row === r && p.col === c);
  }

  private pushUndoSnapshot(): void {
    const snap = cloneSnapshot(this.state);
    this.undoStack.push(snap);
    if (this.undoStack.length > MAX_UNDO_HISTORY) {
      this.undoStack.shift();
    }
  }

  private isColorGateClosed(tile: TileType): boolean {
    if (tile === 'gate_amber') return this.state.switchPolarity === 'amber';
    if (tile === 'gate_indigo') return this.state.switchPolarity === 'indigo';
    return false;
  }

  private isTurretTile(tile: TileType): boolean {
    return (
      tile === 'turret_up' ||
      tile === 'turret_down' ||
      tile === 'turret_left' ||
      tile === 'turret_right'
    );
  }

  private isObstacleForProjectile(tile: TileType, r: number, c: number): boolean {
    if (
      tile === 'wall' ||
      tile === 'cracked_wall' ||
      tile === 'false_wall' ||
      tile === 'door_bronze' ||
      tile === 'door_silver' ||
      tile === 'door_gold' ||
      tile === 'fire_vent' ||
      this.isTurretTile(tile) ||
      this.isColorGateClosed(tile)
    ) {
      return true;
    }
    if (tile === 'spike_gate' && !this.state.gatesOpen) return true;
    if (tile === 'boss_core' && this.state.boss && !this.state.boss.defeated) {
      if (this.state.boss.row === r && this.state.boss.col === c) return true;
    }
    return false;
  }

  private isPortalReady(): boolean {
    return (
      this.state.diamondsCollected >= this.level.requiredDiamonds &&
      (!this.state.boss || this.state.boss.defeated)
    );
  }

  private checkPortalAwaken(events: GameEvent[], row: number, col: number): void {
    if (!this.state.portalOpen && this.isPortalReady()) {
      this.state.portalOpen = true;
      events.push({ type: 'portal_open', row, col });
    }
  }

  private toggleSwitchPolarity(events: GameEvent[], row: number, col: number): void {
    this.state.switchPolarity = this.state.switchPolarity === 'amber' ? 'indigo' : 'amber';
    events.push({
      type: 'switch_toggle',
      row,
      col,
      polarity: this.state.switchPolarity,
    });
  }

  private updateBossVulnerability(): void {
    const boss = this.state.boss;
    if (!boss || boss.defeated) {
      if (boss) boss.vulnerable = false;
      return;
    }
    if (boss.archetype !== 'obsidian_titan') {
      boss.vulnerable = boss.phase === 2;
      return;
    }
    if (boss.phase !== 3) {
      boss.vulnerable = false;
      return;
    }
    const flankingVents = this.state.fireVents.filter(
      (v) => Math.abs(v.row - boss.row) + Math.abs(v.col - boss.col) <= 3,
    );
    boss.vulnerable = flankingVents.every((v) => v.frozenTurns > 0);
  }

  private isBossHazardTileValid(r: number, c: number): boolean {
    if (!this.inBounds(r, c)) return false;
    const tile = this.state.grid[r][c];
    if (
      tile === 'wall' ||
      tile === 'cracked_wall' ||
      tile === 'false_wall' ||
      tile === 'door_bronze' ||
      tile === 'door_silver' ||
      tile === 'door_gold' ||
      tile === 'fire_vent' ||
      tile === 'boss_core' ||
      tile === 'pit' ||
      tile === 'water' ||
      this.isTurretTile(tile)
    ) {
      return false;
    }
    return true;
  }

  private pickBossPattern(boss: BossState): BossAttackPattern {
    const enraged = boss.phase >= 2 || boss.vulnerable;
    const fury = isBossInFury(boss.archetype, boss.sealsRemaining, boss.defeated);
    return pickBossAttackPattern(boss.archetype, boss.attackStep, enraged, fury);
  }

  private computeBossPatternTiles(boss: BossState, pattern: BossAttackPattern): BossTileCoord[] {
    const tiles: BossTileCoord[] = [];
    const seen = new Set<string>();
    const addTile = (r: number, c: number) => {
      if (r === boss.row && c === boss.col) return;
      if (!this.isBossHazardTileValid(r, c)) return;
      const key = `${r},${c}`;
      if (seen.has(key)) return;
      seen.add(key);
      tiles.push({ row: r, col: c });
    };

    const br = boss.row;
    const bc = boss.col;
    const pr = this.state.player.row;
    const pc = this.state.player.col;
    const enraged = boss.phase >= 2 || boss.vulnerable;
    const fury = isBossInFury(boss.archetype, boss.sealsRemaining, boss.defeated);

    if (pattern === 'cross') {
      const range = fury || boss.archetype === 'obsidian_titan' ? 5 : enraged ? 4 : 4;
      for (const dir of ['up', 'down', 'left', 'right'] as Direction[]) {
        const { dr, dc } = DIR_DELTA[dir];
        for (let d = 1; d <= range; d++) {
          const r = br + dr * d;
          const c = bc + dc * d;
          if (!this.inBounds(r, c)) break;
          const t = this.state.grid[r][c];
          if (t === 'wall' || t === 'cracked_wall' || t === 'door_bronze' || t === 'door_silver' || t === 'door_gold') {
            break;
          }
          addTile(r, c);
        }
      }
    } else if (pattern === 'star') {
      // 8-way cardinal + diagonal beams radiating out from the guardian
      const cardRange = fury ? 4 : 3;
      const diagRange = fury ? 3 : 2;
      const dirs: Array<{ dr: number; dc: number; maxD: number }> = [
        { dr: -1, dc: 0, maxD: cardRange },
        { dr: 1, dc: 0, maxD: cardRange },
        { dr: 0, dc: -1, maxD: cardRange },
        { dr: 0, dc: 1, maxD: cardRange },
        { dr: -1, dc: -1, maxD: diagRange },
        { dr: -1, dc: 1, maxD: diagRange },
        { dr: 1, dc: -1, maxD: diagRange },
        { dr: 1, dc: 1, maxD: diagRange },
      ];
      for (const { dr, dc, maxD } of dirs) {
        for (let d = 1; d <= maxD; d++) {
          const r = br + dr * d;
          const c = bc + dc * d;
          if (!this.inBounds(r, c)) break;
          const t = this.state.grid[r][c];
          if (t === 'wall' || t === 'cracked_wall' || t === 'door_bronze' || t === 'door_silver' || t === 'door_gold') {
            break;
          }
          addTile(r, c);
        }
      }
    } else if (pattern === 'ring') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          addTile(br + dr, bc + dc);
        }
      }
      if (fury) {
        // Fury shockwave also erupts at outer diagonal corners
        addTile(br - 2, bc - 2);
        addTile(br - 2, bc + 2);
        addTile(br + 2, bc - 2);
        addTile(br + 2, bc + 2);
      }
      // Also pressure the explorer's current tile if within immediate sanctum range (<= 4)
      if (Math.abs(pr - br) + Math.abs(pc - bc) <= 4) {
        addTile(pr, pc);
      }
    } else if (pattern === 'outer_ring') {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const cheb = Math.max(Math.abs(dr), Math.abs(dc));
          if (cheb === 2) {
            addTile(br + dr, bc + dc);
          }
        }
      }
      if (Math.abs(pr - br) + Math.abs(pc - bc) <= 4) {
        addTile(pr, pc);
      }
    } else if (pattern === 'targeted') {
      // Lock onto player's position: plus blast normally, full 3x3 zone when enraged/fury
      if (Math.abs(pr - br) + Math.abs(pc - bc) <= 6) {
        if (enraged || fury) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              addTile(pr + dr, pc + dc);
            }
          }
        } else {
          addTile(pr, pc);
          addTile(pr - 1, pc);
          addTile(pr + 1, pc);
          addTile(pr, pc - 1);
          addTile(pr, pc + 1);
        }
      }
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (Math.abs(dr) + Math.abs(dc) === 1) {
            addTile(br + dr, bc + dc);
          }
        }
      }
    } else {
      // 'checker': alternating 5x5 (or 7x7 corners in fury) sanctum shockwave tiles
      const parity = boss.attackStep % 2;
      const radius = fury ? 3 : 2;
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          if (dr === 0 && dc === 0) continue;
          if (Math.abs(dr) + Math.abs(dc) > radius + 1) continue;
          if ((Math.abs(dr) + Math.abs(dc)) % 2 === parity) {
            addTile(br + dr, bc + dc);
          }
        }
      }
    }

    return tiles;
  }

  private startBossTelegraph(boss: BossState, pattern: BossAttackPattern, events: GameEvent[]): void {
    const enraged = boss.phase >= 2 || boss.vulnerable;
    const fury = isBossInFury(boss.archetype, boss.sealsRemaining, boss.defeated);
    const duration = getBossTelegraphDurationMs(enraged, fury);
    boss.attackPattern = pattern;
    boss.attackState = 'telegraph';
    boss.attackDurationMs = duration;
    boss.attackTimerMs = duration;
    boss.telegraphTiles = this.computeBossPatternTiles(boss, pattern);
    events.push({ type: 'boss_telegraph', row: boss.row, col: boss.col });
  }

  private fireBossCrossDarts(boss: BossState, events: GameEvent[]): void {
    const p = this.state.player;
    for (const dir of ['up', 'down', 'left', 'right'] as Direction[]) {
      const { dr, dc } = DIR_DELTA[dir];
      const sr = boss.row + dr;
      const sc = boss.col + dc;
      if (!this.inBounds(sr, sc)) continue;
      const startTile = this.state.grid[sr][sc];
      if (this.isObstacleForProjectile(startTile, sr, sc)) continue;
      if (this.getBoulderAt(sr, sc) || this.getBombAt(sr, sc)) {
        events.push({ type: 'dart_block', row: sr, col: sc });
        continue;
      }
      if (p.row === sr && p.col === sc) {
        this.damagePlayer(events);
        continue;
      }
      this.state.darts.push({
        id: `dart_${++this.dartSeq}`,
        row: sr,
        col: sc,
        prevRow: boss.row,
        prevCol: boss.col,
        dir,
        stepTimerMs: DART_STEP_MS,
        active: true,
      });
    }
  }

  private strikeBossCore(
    r: number,
    c: number,
    allowDamage: boolean,
    events: GameEvent[],
  ): void {
    const boss = this.state.boss;
    if (!boss || boss.defeated) return;
    boss.awake = true;

    // Armored shield or post-hit counter-guard blocks damage & retaliates!
    if (!allowDamage || !boss.vulnerable || boss.coreGuardMs > 0) {
      boss.hitFlashMs = 280;
      events.push({ type: 'boss_shield', row: r, col: c });
      if (boss.attackState === 'idle') {
        this.startBossTelegraph(boss, 'ring', events);
      }
      return;
    }

    // Exposed core requires multiple timed strikes — each hit drains 1 HP & triggers escalating counterattack!
    if (boss.sealsRemaining > 1) {
      boss.sealsRemaining--;
      boss.hitFlashMs = 480;
      boss.coreGuardMs = BOSS_CORE_GUARD_MS;
      // Refresh Obsidian Titan flanking vents so dodging Fury 3x3 counter-slams stays fair
      if (boss.archetype === 'obsidian_titan') {
        for (const v of this.state.fireVents) {
          if (v.frozenTurns > 0 && Math.abs(v.row - boss.row) + Math.abs(v.col - boss.col) <= 3) {
            v.frozenTurns = Math.max(v.frozenTurns, 8);
          }
        }
      }
      events.push({ type: 'boss_core_hit', row: r, col: c });
      const fury = isBossInFury(boss.archetype, boss.sealsRemaining, boss.defeated);
      const counterPattern = pickBossCounterPattern(boss.sealsRemaining, fury);
      this.startBossTelegraph(boss, counterPattern, events);
      return;
    }

    // Killing blow!
    boss.sealsRemaining = 0;
    boss.defeated = true;
    boss.vulnerable = false;
    boss.hitFlashMs = 650;
    boss.coreGuardMs = 0;
    boss.attackState = 'idle';
    boss.attackTimerMs = 0;
    boss.telegraphTiles = [];
    events.push({ type: 'boss_defeat', row: r, col: c });
    this.checkPortalAwaken(events, r, c);
  }

  private saveAutoCheckpointAtPlayer(): void {
    const p = this.state.player;
    p.checkpointRow = p.row;
    p.checkpointCol = p.col;
    this.checkpointSnapshot = cloneSnapshot(this.state);
  }

  private canBoulderEnterHorizontal(r: number, c: number): boolean {
    if (!this.inBounds(r, c)) return false;
    const tile = this.state.grid[r][c];
    if (
      tile === 'wall' ||
      tile === 'cracked_wall' ||
      tile === 'false_wall' ||
      tile === 'door_bronze' ||
      tile === 'door_silver' ||
      tile === 'door_gold' ||
      tile === 'checkpoint' ||
      tile === 'portal' ||
      tile === 'water' ||
      tile === 'pit' ||
      tile === 'switch_lever' ||
      tile === 'teleporter_1' ||
      tile === 'teleporter_2' ||
      tile === 'fire_vent' ||
      tile === 'boss_core' ||
      this.isTurretTile(tile) ||
      this.isColorGateClosed(tile)
    ) {
      return false;
    }
    if (tile === 'spike_gate' && !this.state.gatesOpen) return false;
    if (this.getBoulderAt(r, c)) return false;
    if (this.getBombAt(r, c)) return false;
    if (this.getAliveEnemyAt(r, c)) return false;
    if (this.getUncollectedPickupAt(r, c)) return false;
    return true;
  }

  private canBombEnter(r: number, c: number): boolean {
    if (!this.inBounds(r, c)) return false;
    const tile = this.state.grid[r][c];
    if (
      tile === 'wall' ||
      tile === 'cracked_wall' ||
      tile === 'dirt' ||
      tile === 'false_wall' ||
      tile === 'door_bronze' ||
      tile === 'door_silver' ||
      tile === 'door_gold' ||
      tile === 'checkpoint' ||
      tile === 'portal' ||
      tile === 'water' ||
      tile === 'pit' ||
      tile === 'switch_lever' ||
      tile === 'teleporter_1' ||
      tile === 'teleporter_2' ||
      tile === 'fire_vent' ||
      tile === 'boss_core' ||
      this.isTurretTile(tile) ||
      this.isColorGateClosed(tile)
    ) {
      return false;
    }
    if (tile === 'spike_gate' && !this.state.gatesOpen) return false;
    if (this.getBoulderAt(r, c)) return false;
    if (this.getBombAt(r, c)) return false;
    if (this.getAliveEnemyAt(r, c)) return false;
    if (this.getUncollectedPickupAt(r, c)) return false;
    return true;
  }

  private isTileSupportingBoulder(r: number, c: number): boolean {
    if (!this.inBounds(r, c)) return true;
    const tile = this.state.grid[r][c];
    if (tile === 'boss_core') {
      // In Phase 1, an overhead boulder drops onto the Obsidian Titan or Jade Serpent Idol to shatter Seal I!
      if (
        this.state.boss &&
        !this.state.boss.defeated &&
        this.state.boss.phase === 1 &&
        (this.state.boss.archetype === 'obsidian_titan' ||
          this.state.boss.archetype === 'serpent_idol')
      ) {
        return false;
      }
      return true;
    }
    if (
      tile === 'wall' ||
      tile === 'cracked_wall' ||
      tile === 'dirt' ||
      tile === 'false_wall' ||
      tile === 'door_bronze' ||
      tile === 'door_silver' ||
      tile === 'door_gold' ||
      tile === 'checkpoint' ||
      tile === 'portal' ||
      tile === 'switch_lever' ||
      tile === 'teleporter_1' ||
      tile === 'teleporter_2' ||
      tile === 'fire_vent' ||
      this.isTurretTile(tile) ||
      this.isColorGateClosed(tile)
    ) {
      return true;
    }
    if (tile === 'spike_gate' && !this.state.gatesOpen) return true;
    if (this.getBoulderAt(r, c)) return true;
    if (this.getBombAt(r, c)) return true;
    if (this.getUncollectedPickupAt(r, c)) return true;
    return false;
  }

  private isPlayerTilePassable(r: number, c: number, allowDoorUnlock: boolean): boolean {
    if (!this.inBounds(r, c)) return false;
    const tile = this.state.grid[r][c];
    if (
      tile === 'wall' ||
      tile === 'cracked_wall' ||
      tile === 'water' ||
      tile === 'pit' ||
      tile === 'fire_vent' ||
      this.isTurretTile(tile) ||
      this.isColorGateClosed(tile)
    ) {
      return false;
    }
    if (tile === 'boss_core' && this.state.boss && !this.state.boss.defeated) {
      return false;
    }
    if (tile === 'spike_gate' && !this.state.gatesOpen) return false;
    if (tile === 'door_bronze') return allowDoorUnlock && this.state.player.keys.bronze > 0;
    if (tile === 'door_silver') return allowDoorUnlock && this.state.player.keys.silver > 0;
    if (tile === 'door_gold') return allowDoorUnlock && this.state.player.keys.gold > 0;
    // Frozen enemies act as solid ice blocks so player walks safely around them
    const enemy = this.getAliveEnemyAt(r, c);
    if (enemy && enemy.frozenTurns > 0) return false;
    return true;
  }

  public useTool(): GameEvent[] {
    if (this.state.status !== 'playing') return [];
    const tool = this.state.activeTool;
    if (!tool || this.state.toolCooldownMs > 0) return [];
    if (this.state.player.moveTimerMs > 0 || this.state.player.slidingDir !== null) return [];

    const p = this.state.player;
    const { dr, dc } = DIR_DELTA[p.facing];
    const events: GameEvent[] = [];

    this.pushUndoSnapshot();
    this.state.toolCooldownMs = TOOL_COOLDOWN_MS;

    if (tool === 'mallet') {
      const tr = p.row + dr;
      const tc = p.col + dc;
      events.push({ type: 'tool_mallet', row: p.row, col: p.col, toRow: tr, toCol: tc });

      if (this.inBounds(tr, tc)) {
        const targetTile = this.state.grid[tr][tc];
        if (targetTile === 'cracked_wall') {
          this.state.grid[tr][tc] = 'empty';
          events.push({ type: 'wall_break', row: tr, col: tc });
        } else if (targetTile === 'switch_lever') {
          this.toggleSwitchPolarity(events, tr, tc);
        } else if (
          targetTile === 'boss_core' &&
          this.state.boss &&
          !this.state.boss.defeated
        ) {
          this.strikeBossCore(tr, tc, true, events);
        }
        const enemy = this.getAliveEnemyAt(tr, tc);
        if (enemy) {
          enemy.alive = false;
          enemy.deathTimerMs = 450;
          events.push({ type: 'snake_crush', row: tr, col: tc });
        }
        const bomb = this.getBombAt(tr, tc);
        if (bomb && !bomb.armed) {
          bomb.armed = true;
          bomb.fuseTurns = BOMB_FUSE_TURNS;
          events.push({ type: 'bomb_tick', row: tr, col: tc });
        }
      }
      return events;
    }

    if (tool === 'hook') {
      let endR = p.row;
      let endC = p.col;
      let hooked = false;

      for (let dist = 1; dist <= HOOK_MAX_RANGE; dist++) {
        const r = p.row + dr * dist;
        const c = p.col + dc * dist;
        if (!this.inBounds(r, c)) break;

        const tile = this.state.grid[r][c];
        // Yank exposed mini-boss core (or clang off armored boss!) with Grappling Hook
        if (tile === 'boss_core' && this.state.boss && !this.state.boss.defeated) {
          const hookCanDamage =
            this.state.boss.archetype === 'citadel_warden' ||
            this.state.boss.archetype === 'frost_leviathan';
          events.push({ type: 'tool_hook', row: p.row, col: p.col, toRow: r, toCol: c });
          this.strikeBossCore(r, c, hookCanDamage, events);
          hooked = true;
          break;
        }
        if (
          tile === 'wall' ||
          tile === 'cracked_wall' ||
          tile === 'false_wall' ||
          tile === 'door_bronze' ||
          tile === 'door_silver' ||
          tile === 'door_gold' ||
          tile === 'fire_vent' ||
          this.isTurretTile(tile) ||
          this.isColorGateClosed(tile) ||
          (tile === 'boss_core' && this.state.boss && !this.state.boss.defeated) ||
          (tile === 'spike_gate' && !this.state.gatesOpen)
        ) {
          endR = r;
          endC = c;
          break;
        }

        endR = r;
        endC = c;

        // 0. Remotely flip a Switch Lever across chasms or hazards!
        if (tile === 'switch_lever') {
          events.push({ type: 'tool_hook', row: p.row, col: p.col, toRow: r, toCol: c });
          this.toggleSwitchPolarity(events, r, c);
          hooked = true;
          break;
        }

        // 1. Reel in distant pickups (Diamonds, Purple Diamonds, Rubies, Keys)
        const pk = this.getUncollectedPickupAt(r, c);
        if (
          pk &&
          (pk.kind === 'diamond' ||
            pk.kind === 'purple_diamond' ||
            pk.kind === 'ruby' ||
            pk.kind === 'key_bronze' ||
            pk.kind === 'key_silver' ||
            pk.kind === 'key_gold')
        ) {
          events.push({ type: 'tool_hook', row: p.row, col: p.col, toRow: r, toCol: c });
          this.collectPickupAt(r, c, events);
          hooked = true;
          break;
        }

        // 2. Pull distant Boulder across gaps/spikes to tile directly in front of player
        const boulder = this.getBoulderAt(r, c);
        if (boulder) {
          events.push({ type: 'tool_hook', row: p.row, col: p.col, toRow: r, toCol: c });
          const destR = p.row + dr;
          const destC = p.col + dc;
          if (dist > 1 && !boulder.falling && this.canBoulderEnterHorizontal(destR, destC)) {
            boulder.prevRow = boulder.row;
            boulder.prevCol = boulder.col;
            boulder.row = destR;
            boulder.col = destC;
            boulder.moveTimerMs = STEP_ANIM_MS;
            boulder.rumbleMs = 0;
            events.push({ type: 'boulder_push', row: destR, col: destC });
            this.updatePressurePlates(events);
          }
          hooked = true;
          break;
        }

        // 3. Pull distant Bomb to tile directly in front of player (arms fuse!)
        const bomb = this.getBombAt(r, c);
        if (bomb) {
          events.push({ type: 'tool_hook', row: p.row, col: p.col, toRow: r, toCol: c });
          const destR = p.row + dr;
          const destC = p.col + dc;
          if (dist > 1 && this.canBombEnter(destR, destC)) {
            bomb.prevRow = bomb.row;
            bomb.prevCol = bomb.col;
            bomb.row = destR;
            bomb.col = destC;
            bomb.moveTimerMs = STEP_ANIM_MS;
            if (!bomb.armed) {
              bomb.armed = true;
              bomb.fuseTurns = BOMB_FUSE_TURNS;
            }
            events.push({ type: 'bomb_push', row: destR, col: destC });
          }
          hooked = true;
          break;
        }
      }

      if (!hooked) {
        events.push({ type: 'tool_hook', row: p.row, col: p.col, toRow: endR, toCol: endC });
      }
      return events;
    }

    if (tool === 'freeze') {
      let lastR = p.row + dr;
      let lastC = p.col + dc;
      for (let dist = 1; dist <= 2; dist++) {
        const r = p.row + dr * dist;
        const c = p.col + dc * dist;
        if (!this.inBounds(r, c)) break;
        const tile = this.state.grid[r][c];
        if (tile === 'wall' || tile === 'cracked_wall' || tile === 'false_wall') break;
        lastR = r;
        lastC = c;

        if (tile === 'water') {
          this.state.grid[r][c] = 'frozen_water';
          events.push({ type: 'water_freeze', row: r, col: c });
        }
        const enemy = this.getAliveEnemyAt(r, c);
        if (enemy) {
          enemy.frozenTurns = FREEZE_TURNS;
          enemy.patrolTimerMs = 0;
          events.push({ type: 'enemy_freeze', row: r, col: c });
        }
        // Freeze Wall Dart Turrets for 5 turns
        const turret = this.state.turrets.find((t) => t.row === r && t.col === c);
        if (turret) {
          turret.frozenTurns = FREEZE_TURNS;
          turret.cycleMs = 0;
          events.push({ type: 'trap_freeze', row: r, col: c });
          break;
        }
        // Extinguish / Freeze Sweeping Fire Vents for 5 turns
        const vent = this.state.fireVents.find((v) => v.row === r && v.col === c);
        if (vent) {
          vent.frozenTurns = FREEZE_TURNS;
          vent.phase = 'safe';
          vent.cycleMs = 0;
          events.push({ type: 'trap_freeze', row: r, col: c });
          break;
        }
        // Freeze Frost Leviathan directly in Phase 1 to crystallize & shatter Seal I!
        if (
          tile === 'boss_core' &&
          this.state.boss &&
          !this.state.boss.defeated &&
          this.state.boss.archetype === 'frost_leviathan' &&
          this.state.boss.phase === 1
        ) {
          this.state.boss.sealsRemaining = Math.max(1, this.state.boss.sealsRemaining - 1);
          this.state.boss.phase = 2;
          this.state.boss.vulnerable = true;
          this.state.boss.hitFlashMs = 550;
          this.state.boss.awake = true;
          this.state.boss.attackState = 'stunned';
          this.state.boss.attackDurationMs = BOSS_STUN_MS;
          this.state.boss.attackTimerMs = BOSS_STUN_MS;
          this.state.boss.telegraphTiles = [];
          events.push({ type: 'trap_freeze', row: r, col: c });
          events.push({ type: 'boss_phase', row: r, col: c, bossPhase: 2 });
          this.saveAutoCheckpointAtPlayer();
          break;
        }
      }
      this.updateBossVulnerability();
      events.unshift({ type: 'tool_freeze', row: p.row, col: p.col, toRow: lastR, toCol: lastC });
      return events;
    }

    if (tool === 'phase') {
      const r1 = p.row + dr;
      const c1 = p.col + dc;
      const r2 = p.row + dr * 2;
      const c2 = p.col + dc * 2;

      const canPhaseOver = (r: number, c: number): boolean => {
        if (!this.inBounds(r, c)) return false;
        const tile = this.state.grid[r][c];
        if (
          tile === 'wall' ||
          tile === 'cracked_wall' ||
          tile === 'false_wall' ||
          tile === 'door_bronze' ||
          tile === 'door_silver' ||
          tile === 'door_gold' ||
          tile === 'fire_vent' ||
          this.isTurretTile(tile)
        ) {
          return false;
        }
        if (tile === 'boss_core' && this.state.boss && !this.state.boss.defeated) {
          return false;
        }
        return true;
      };

      const canPhaseLand = (r: number, c: number): boolean => {
        if (!this.isPlayerTilePassable(r, c, false)) return false;
        if (this.getBoulderAt(r, c) || this.getBombAt(r, c)) return false;
        const tile = this.state.grid[r][c];
        if (tile === 'dirt' || tile === 'false_wall') return false;
        return true;
      };

      let targetR: number | null = null;
      let targetC: number | null = null;
      if (canPhaseOver(r1, c1) && canPhaseLand(r2, c2)) {
        targetR = r2;
        targetC = c2;
      } else if (canPhaseLand(r1, c1)) {
        targetR = r1;
        targetC = c1;
      }

      if (targetR !== null && targetC !== null) {
        const startR = p.row;
        const startC = p.col;
        events.push({ type: 'tool_phase', row: startR, col: startC, toRow: targetR, toCol: targetC });
        this.state.moves++;
        this.movePlayerTo(targetR, targetC, false, events);
        this.advanceTurnSystems(events, null);
        this.updatePressurePlates(events);
        return events;
      }

      // Blocked dash fizzle: do not consume undo history, advance turns, or fire dash FX
      this.undoStack.pop();
      this.state.toolCooldownMs = 180;
      return events;
    }

    return events;
  }

  public move(dir: Direction): GameEvent[] {
    if (this.state.status !== 'playing') return [];
    if (this.state.player.moveTimerMs > 0 || this.state.player.slidingDir !== null) {
      return [];
    }

    const { dr, dc } = DIR_DELTA[dir];
    const p = this.state.player;
    p.facing = dir;

    const nr = p.row + dr;
    const nc = p.col + dc;
    if (!this.inBounds(nr, nc)) return [];

    const events: GameEvent[] = [];

    // 1. Check if there is a Pushable Bomb at target (pushable in all 4 directions!)
    const bomb = this.getBombAt(nr, nc);
    if (bomb) {
      const bnr = nr + dr;
      const bnc = nc + dc;
      if (!this.canBombEnter(bnr, bnc)) return [];

      this.pushUndoSnapshot();
      const wasArmed = bomb.armed;
      bomb.prevRow = bomb.row;
      bomb.prevCol = bomb.col;
      bomb.row = bnr;
      bomb.col = bnc;
      bomb.moveTimerMs = STEP_ANIM_MS;
      if (!wasArmed) {
        bomb.armed = true;
        bomb.fuseTurns = BOMB_FUSE_TURNS;
      }

      this.movePlayerTo(nr, nc, true, events);
      events.push({ type: 'bomb_push', row: bnr, col: bnc });
      this.state.moves++;
      this.advanceTurnSystems(events, wasArmed ? null : bomb.id);
      this.updatePressurePlates(events);
      return events;
    }

    // 2. Check if there is a Boulder at target
    const boulder = this.getBoulderAt(nr, nc);
    if (boulder) {
      if (dr !== 0 || boulder.falling) return [];
      const bnr = nr;
      const bnc = nc + dc;
      if (!this.canBoulderEnterHorizontal(bnr, bnc)) return [];

      this.pushUndoSnapshot();
      if (this.state.grid[bnr][bnc] === 'dirt') {
        this.state.grid[bnr][bnc] = 'empty';
        events.push({ type: 'dig', row: bnr, col: bnc });
      }
      boulder.prevRow = boulder.row;
      boulder.prevCol = boulder.col;
      boulder.row = bnr;
      boulder.col = bnc;
      boulder.moveTimerMs = STEP_ANIM_MS;
      boulder.rumbleMs = 0;

      this.movePlayerTo(nr, nc, true, events);
      events.push({ type: 'boulder_push', row: bnr, col: bnc });
      this.state.moves++;
      this.advanceTurnSystems(events, null);
      this.updatePressurePlates(events);
      return events;
    }

    // 3. Regular tile passability
    if (!this.isPlayerTilePassable(nr, nc, true)) return [];

    this.pushUndoSnapshot();
    this.state.moves++;
    this.movePlayerTo(nr, nc, false, events);
    this.advanceTurnSystems(events, null);
    this.updatePressurePlates(events);
    return events;
  }

  /**
   * Advances turn-based mechanics on every player move:
   * - Decrements frozen enemy counters (5 turns)
   * - Ticks armed Pushable Bombs (3 -> 2 -> 1 -> BOOM)
   */
  private advanceTurnSystems(events: GameEvent[], skipBombId: string | null): void {
    for (const e of this.state.enemies) {
      if (e.alive && e.frozenTurns > 0) {
        e.frozenTurns = Math.max(0, e.frozenTurns - 1);
      }
    }
    for (const t of this.state.turrets) {
      if (t.frozenTurns > 0) {
        t.frozenTurns = Math.max(0, t.frozenTurns - 1);
      }
    }
    for (const v of this.state.fireVents) {
      if (v.frozenTurns > 0) {
        v.frozenTurns = Math.max(0, v.frozenTurns - 1);
      }
    }
    this.updateBossVulnerability();

    const toExplode: BombState[] = [];
    for (const bm of this.state.bombs) {
      if (bm.exploded || !bm.armed || bm.id === skipBombId) continue;
      bm.fuseTurns = Math.max(0, bm.fuseTurns - 1);
      if (bm.fuseTurns === 0) {
        toExplode.push(bm);
      } else {
        events.push({ type: 'bomb_tick', row: bm.row, col: bm.col });
      }
    }

    for (const bm of toExplode) {
      if (!bm.exploded) {
        this.detonateBomb(bm, events);
      }
    }
  }

  private detonateBomb(bomb: BombState, events: GameEvent[]): void {
    if (bomb.exploded) return;
    bomb.exploded = true;
    bomb.armed = false;
    bomb.fuseTurns = 0;
    events.push({ type: 'bomb_explode', row: bomb.row, col: bomb.col });

    const chainBombs: BombState[] = [];
    let playerHitByBlast = false;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = bomb.row + dr;
        const c = bomb.col + dc;
        if (!this.inBounds(r, c)) continue;

        const tile = this.state.grid[r][c];
        if (tile === 'cracked_wall' || tile === 'dirt') {
          this.state.grid[r][c] = 'empty';
          events.push({ type: 'wall_break', row: r, col: c });
        }

        const boulder = this.getBoulderAt(r, c);
        if (boulder) {
          boulder.destroyed = true;
          events.push({ type: 'wall_break', row: r, col: c });
        }

        const enemy = this.getAliveEnemyAt(r, c);
        if (enemy) {
          enemy.alive = false;
          enemy.deathTimerMs = 450;
          events.push({ type: 'snake_crush', row: r, col: c });
        }

        const otherBomb = this.getBombAt(r, c);
        if (otherBomb && otherBomb.id !== bomb.id) {
          chainBombs.push(otherBomb);
        }

        if (this.state.player.row === r && this.state.player.col === c) {
          playerHitByBlast = true;
          this.damagePlayer(events);
        }
      }
    }

    // Boss Bomb Seal Break: Obsidian Titan (Phase 2 -> Seal II) OR Iron Citadel Warden (Phase 1 -> Seal I)!
    const boss = this.state.boss;
    if (
      boss &&
      !boss.defeated &&
      Math.abs(boss.row - bomb.row) <= 1 &&
      Math.abs(boss.col - bomb.col) <= 1
    ) {
      if (boss.archetype === 'obsidian_titan' && boss.phase === 2) {
        boss.sealsRemaining = Math.max(1, boss.sealsRemaining - 1);
        boss.phase = 3;
        boss.hitFlashMs = 550;
        boss.awake = true;
        boss.attackState = 'stunned';
        boss.attackDurationMs = BOSS_STUN_MS;
        boss.attackTimerMs = BOSS_STUN_MS;
        boss.telegraphTiles = [];
        this.updateBossVulnerability();
        events.push({ type: 'boss_phase', row: boss.row, col: boss.col, bossPhase: 3 });
        if (!playerHitByBlast) {
          this.saveAutoCheckpointAtPlayer();
        }
      } else if (boss.archetype === 'citadel_warden' && boss.phase === 1) {
        boss.sealsRemaining = Math.max(1, boss.sealsRemaining - 1);
        boss.phase = 2;
        boss.vulnerable = true;
        boss.hitFlashMs = 550;
        boss.awake = true;
        boss.attackState = 'stunned';
        boss.attackDurationMs = BOSS_STUN_MS;
        boss.attackTimerMs = BOSS_STUN_MS;
        boss.telegraphTiles = [];
        events.push({ type: 'boss_phase', row: boss.row, col: boss.col, bossPhase: 2 });
        if (!playerHitByBlast) {
          this.saveAutoCheckpointAtPlayer();
        }
      }
    }

    for (const cb of chainBombs) {
      this.detonateBomb(cb, events);
    }
  }

  private movePlayerTo(
    nr: number,
    nc: number,
    isPushing: boolean,
    events: GameEvent[],
  ): void {
    const p = this.state.player;
    const oldRow = p.row;
    const oldCol = p.col;

    if (this.state.grid[oldRow][oldCol] === 'thin_ice_cracked') {
      this.state.grid[oldRow][oldCol] = 'pit';
      events.push({ type: 'ice_break', row: oldRow, col: oldCol });
    }

    const targetTile = this.state.grid[nr][nc];

    if (targetTile === 'door_bronze' && p.keys.bronze > 0) {
      p.keys.bronze--;
      this.state.grid[nr][nc] = 'empty';
      events.push({ type: 'door_unlock', row: nr, col: nc, keyColor: 'bronze' });
    } else if (targetTile === 'door_silver' && p.keys.silver > 0) {
      p.keys.silver--;
      this.state.grid[nr][nc] = 'empty';
      events.push({ type: 'door_unlock', row: nr, col: nc, keyColor: 'silver' });
    } else if (targetTile === 'door_gold' && p.keys.gold > 0) {
      p.keys.gold--;
      this.state.grid[nr][nc] = 'empty';
      events.push({ type: 'door_unlock', row: nr, col: nc, keyColor: 'gold' });
    } else if (targetTile === 'dirt') {
      this.state.grid[nr][nc] = 'empty';
      events.push({ type: 'dig', row: nr, col: nc });
    } else if (targetTile === 'false_wall') {
      this.state.grid[nr][nc] = 'false_wall_open';
      this.state.secretWallsFound++;
      events.push({ type: 'false_wall', row: nr, col: nc });
    } else if (targetTile === 'thin_ice') {
      this.state.grid[nr][nc] = 'thin_ice_cracked';
      events.push({ type: 'ice_crack', row: nr, col: nc });
    } else if (targetTile === 'ice_slide') {
      events.push({ type: 'ice_slide', row: nr, col: nc });
    } else {
      events.push({ type: 'step', row: nr, col: nc });
    }

    p.prevRow = oldRow;
    p.prevCol = oldCol;
    p.row = nr;
    p.col = nc;
    p.isPushing = isPushing;
    p.moveTimerMs = targetTile === 'ice_slide' ? SLIDE_STEP_MS : STEP_ANIM_MS;
    this.revealAround(nr, nc);

    if (targetTile === 'ice_slide') {
      p.slidingDir = p.facing;
    } else {
      p.slidingDir = null;
    }

    this.collectPickupAt(nr, nc, events);

    // Toggle Amber / Indigo Switch Lever on step
    if (targetTile === 'switch_lever') {
      this.toggleSwitchPolarity(events, nr, nc);
    }

    // Paired Teleporter Runes (instant warp, never bounce-loops)
    if (targetTile === 'teleporter_1' || targetTile === 'teleporter_2') {
      const dest = this.teleporterPairs.get(`${nr},${nc}`);
      if (dest && !this.getBoulderAt(dest.row, dest.col) && !this.getBombAt(dest.row, dest.col)) {
        p.row = dest.row;
        p.col = dest.col;
        p.prevRow = dest.row;
        p.prevCol = dest.col;
        p.slidingDir = null;
        p.moveTimerMs = 0;
        events.push({ type: 'teleport', row: nr, col: nc, toRow: dest.row, toCol: dest.col });
        this.revealAround(dest.row, dest.col);
        this.collectPickupAt(dest.row, dest.col, events);
      }
    }

    // Activate Checkpoint Statue & save lightweight plain-JS checkpoint snapshot
    if (targetTile === 'checkpoint') {
      const key = `${nr},${nc}`;
      if (!this.state.activatedCheckpoints.includes(key)) {
        this.state.activatedCheckpoints.push(key);
        p.checkpointRow = nr;
        p.checkpointCol = nc;
        events.push({ type: 'checkpoint', row: nr, col: nc });
      } else {
        p.checkpointRow = nr;
        p.checkpointCol = nc;
      }
      this.checkpointSnapshot = cloneSnapshot(this.state);
    }

    // Wake nearby Animated Suits of Armor within 4 tiles
    this.checkKnightWakeups(events);

    // Check hazards on landing (use p.row/p.col in case player warped!)
    const landR = p.row;
    const landC = p.col;
    const landTile = this.state.grid[landR][landC];
    if (landTile === 'retract_spike' && this.state.spikesExtended) {
      this.damagePlayer(events);
      return;
    }
    const enemyHere = this.getAliveEnemyAt(landR, landC);
    if (enemyHere && enemyHere.frozenTurns === 0) {
      this.damagePlayer(events);
      return;
    }
    // Check active Fire Vent jets on landing
    for (const vent of this.state.fireVents) {
      if (vent.phase === 'active' && vent.frozenTurns === 0) {
        const jet = this.getFireVentJetTiles(vent);
        if (jet.some((jt) => jt.row === landR && jt.col === landC)) {
          this.damagePlayer(events);
          return;
        }
      }
    }
    // Check active Boss shockwave strike tiles on landing
    if (
      this.state.boss &&
      !this.state.boss.defeated &&
      this.state.boss.attackState === 'strike' &&
      this.state.boss.telegraphTiles.some((t) => t.row === landR && t.col === landC)
    ) {
      this.damagePlayer(events);
      return;
    }

    // Check Exit Portal win condition
    if (landTile === 'portal' && this.state.portalOpen) {
      this.state.status = 'victory';
      p.slidingDir = null;
      events.push({ type: 'victory', row: landR, col: landC });
    }
  }

  private claimCurrency(pickupId: string, amount: number): number {
    if (this.sessionClaimedCurrencyIds.has(pickupId)) return 0;
    this.sessionClaimedCurrencyIds.add(pickupId);
    return amount;
  }

  private collectPickupAt(r: number, c: number, events: GameEvent[]): void {
    const pickup = this.getUncollectedPickupAt(r, c);
    if (!pickup) return;
    pickup.collected = true;

    if (pickup.kind === 'diamond') {
      this.state.diamondsCollected++;
      this.state.comboCount = this.state.comboTimerMs > 0 ? this.state.comboCount + 1 : 1;
      this.state.comboTimerMs = 2800;
      events.push({ type: 'diamond', row: r, col: c, combo: this.state.comboCount });
      this.checkPortalAwaken(events, r, c);
    } else if (pickup.kind === 'purple_diamond') {
      this.state.purpleDiamondsCollected++;
      const gain = this.claimCurrency(pickup.id, 1);
      events.push({ type: 'purple_diamond', row: r, col: c, currencyGain: gain });
    } else if (pickup.kind === 'ruby') {
      this.state.rubiesCollected++;
      const gain = this.claimCurrency(pickup.id, 5);
      events.push({ type: 'ruby', row: r, col: c, currencyGain: gain });
    } else if (pickup.kind === 'chest_ruby') {
      this.state.rubiesCollected++;
      const gain = this.claimCurrency(pickup.id, 5);
      events.push({ type: 'chest', row: r, col: c });
      events.push({ type: 'ruby', row: r, col: c, currencyGain: gain });
    } else if (
      pickup.kind === 'chest_mallet' ||
      pickup.kind === 'chest_hook' ||
      pickup.kind === 'chest_freeze' ||
      pickup.kind === 'chest_phase'
    ) {
      const toolId: ToolId =
        pickup.kind === 'chest_mallet'
          ? 'mallet'
          : pickup.kind === 'chest_hook'
            ? 'hook'
            : pickup.kind === 'chest_freeze'
              ? 'freeze'
              : 'phase';
      const alreadyUnlocked = this.state.unlockedTools.includes(toolId);
      if (!alreadyUnlocked) {
        this.state.unlockedTools.push(toolId);
      }
      this.state.activeTool = toolId;
      const bonusGain = alreadyUnlocked ? this.claimCurrency(pickup.id, 3) : 0;
      events.push({ type: 'chest', row: r, col: c });
      events.push({ type: 'tool_unlock', row: r, col: c, toolId, currencyGain: bonusGain });
    } else if (pickup.kind === 'key_bronze') {
      this.state.player.keys.bronze++;
      events.push({ type: 'key', row: r, col: c, keyColor: 'bronze' });
    } else if (pickup.kind === 'key_silver') {
      this.state.player.keys.silver++;
      events.push({ type: 'key', row: r, col: c, keyColor: 'silver' });
    } else if (pickup.kind === 'key_gold') {
      this.state.player.keys.gold++;
      events.push({ type: 'key', row: r, col: c, keyColor: 'gold' });
    }
  }

  private updatePressurePlates(events?: GameEvent[]): void {
    let totalPlates = 0;
    let pressedPlates = 0;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.state.grid[r][c] === 'plate') {
          totalPlates++;
          const hasBoulder = Boolean(this.getBoulderAt(r, c));
          const hasBomb = Boolean(this.getBombAt(r, c));
          const hasPlayer = this.state.player.row === r && this.state.player.col === c;
          if (hasBoulder || hasBomb || hasPlayer) {
            pressedPlates++;
          }
        }
      }
    }
    const shouldOpen = totalPlates > 0 && pressedPlates === totalPlates;
    if (shouldOpen !== this.state.gatesOpen) {
      this.state.gatesOpen = shouldOpen;
      if (events) {
        events.push({ type: 'plate_press' });
        events.push({ type: 'gate_toggle' });
      }
    }
  }

  private checkKnightWakeups(events: GameEvent[]): void {
    const p = this.state.player;
    for (const e of this.state.enemies) {
      if (!e.alive || e.kind !== 'armor_knight' || e.awake || e.frozenTurns > 0) continue;
      const dist = Math.abs(e.row - p.row) + Math.abs(e.col - p.col);
      if (dist <= KNIGHT_WAKE_RANGE) {
        e.awake = true;
        e.patrolTimerMs = 0;
        events.push({ type: 'knight_wake', row: e.row, col: e.col });
      }
    }
  }

  private damagePlayer(events: GameEvent[]): void {
    const p = this.state.player;
    if (p.invulnMs > 0 || this.state.status !== 'playing') return;

    p.hearts = Math.max(0, p.hearts - 1);
    this.state.damageTaken++;
    p.hurtFlashMs = 350;
    p.slidingDir = null;
    events.push({ type: 'player_hurt', row: p.row, col: p.col });

    if (p.hearts <= 0) {
      this.state.defeatDelayMs = DEFEAT_BEAT_MS;
      return;
    }

    p.row = p.checkpointRow;
    p.col = p.checkpointCol;
    p.prevRow = p.checkpointRow;
    p.prevCol = p.checkpointCol;
    p.moveTimerMs = 0;
    p.invulnMs = 950;
  }

  public tick(dtMs: number): GameEvent[] {
    if (dtMs <= 0) return [];
    const clampedDt = Math.min(dtMs, 50);
    const events: GameEvent[] = [];

    if (this.state.status !== 'playing') return events;

    if (this.state.defeatDelayMs > 0) {
      this.state.defeatDelayMs = Math.max(0, this.state.defeatDelayMs - clampedDt);
      if (this.state.defeatDelayMs === 0) {
        this.state.status = 'defeat';
        events.push({ type: 'defeat' });
      }
      return events;
    }

    this.state.elapsedMs += clampedDt;

    const p = this.state.player;

    if (p.invulnMs > 0) p.invulnMs = Math.max(0, p.invulnMs - clampedDt);
    if (p.hurtFlashMs > 0) p.hurtFlashMs = Math.max(0, p.hurtFlashMs - clampedDt);
    if (this.state.toolCooldownMs > 0) {
      this.state.toolCooldownMs = Math.max(0, this.state.toolCooldownMs - clampedDt);
    }
    if (this.state.comboTimerMs > 0) {
      this.state.comboTimerMs = Math.max(0, this.state.comboTimerMs - clampedDt);
      if (this.state.comboTimerMs === 0) this.state.comboCount = 0;
    }

    // Advance player step timer
    if (p.moveTimerMs > 0) {
      p.moveTimerMs = Math.max(0, p.moveTimerMs - clampedDt);
      if (p.moveTimerMs === 0) {
        p.prevRow = p.row;
        p.prevCol = p.col;
        p.isPushing = false;
      }
    }

    // Advance bomb push slide timers
    for (const bm of this.state.bombs) {
      if (!bm.exploded && bm.moveTimerMs > 0) {
        bm.moveTimerMs = Math.max(0, bm.moveTimerMs - clampedDt);
        if (bm.moveTimerMs === 0) {
          bm.prevRow = bm.row;
          bm.prevCol = bm.col;
        }
      }
    }

    // Continue frictionless ice slide
    if (p.moveTimerMs === 0 && p.slidingDir !== null && this.state.status === 'playing') {
      const { dr, dc } = DIR_DELTA[p.slidingDir];
      const nr = p.row + dr;
      const nc = p.col + dc;
      const blockedByBoulder = Boolean(this.getBoulderAt(nr, nc)) || Boolean(this.getBombAt(nr, nc));
      const nextTile = this.inBounds(nr, nc) ? this.state.grid[nr][nc] : 'wall';
      const canSlideInto =
        !blockedByBoulder &&
        this.isPlayerTilePassable(nr, nc, false) &&
        nextTile !== 'dirt' &&
        nextTile !== 'false_wall';

      if (canSlideInto) {
        this.movePlayerTo(nr, nc, false, events);
        this.updatePressurePlates(events);
      } else {
        p.slidingDir = null;
      }
    }

    // Retracting Floor Spikes cycle
    let hasSpikes = false;
    for (let r = 0; r < this.rows && !hasSpikes; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.state.grid[r][c] === 'retract_spike') {
          hasSpikes = true;
          break;
        }
      }
    }
    if (hasSpikes) {
      this.state.spikeCycleMs = (this.state.spikeCycleMs + clampedDt) % SPIKE_PERIOD_MS;
      const nowExtended = this.getSpikePhase() === 'extended';
      if (nowExtended !== this.state.spikesExtended) {
        this.state.spikesExtended = nowExtended;
        events.push({ type: nowExtended ? 'spike_extend' : 'spike_retract' });
        if (nowExtended && this.state.grid[p.row][p.col] === 'retract_spike') {
          this.damagePlayer(events);
        }
      }
    }

    // Boulder gravity & 350ms warning rumble (process bottom-to-top)
    const sortedBoulders = this.state.boulders
      .filter((b) => !b.destroyed)
      .sort((a, b) => b.row - a.row);
    for (const b of sortedBoulders) {
      if (b.moveTimerMs > 0) {
        b.moveTimerMs = Math.max(0, b.moveTimerMs - clampedDt);
        if (b.moveTimerMs === 0) {
          b.prevRow = b.row;
          b.prevCol = b.col;
        }
        continue;
      }

      const belowR = b.row + 1;
      const belowC = b.col;
      const supported = this.isTileSupportingBoulder(belowR, belowC);

      if (!supported) {
        if (!b.falling) {
          if (b.rumbleMs === 0) {
            events.push({ type: 'boulder_rumble', row: b.row, col: b.col });
          }
          b.rumbleMs += clampedDt;
          if (b.rumbleMs >= BOULDER_RUMBLE_MS) {
            b.falling = true;
            b.rumbleMs = 0;
            this.dropBoulderOneTile(b, events);
          }
        } else {
          this.dropBoulderOneTile(b, events);
        }
      } else {
        if (b.falling) {
          b.falling = false;
          events.push({ type: 'boulder_land', row: b.row, col: b.col });
          this.updatePressurePlates(events);
        }
        b.rumbleMs = 0;
      }
    }

    // Wake nearby Animated Suits of Armor
    this.checkKnightWakeups(events);

    // Enemies (Snakes, Fast Red Spiders, Animated Suits of Armor)
    for (const e of this.state.enemies) {
      if (!e.alive) {
        if (e.deathTimerMs > 0) {
          e.deathTimerMs = Math.max(0, e.deathTimerMs - clampedDt);
        }
        continue;
      }

      if (e.moveTimerMs > 0) {
        e.moveTimerMs = Math.max(0, e.moveTimerMs - clampedDt);
        if (e.moveTimerMs === 0) {
          e.prevRow = e.row;
          e.prevCol = e.col;
        }
      }

      if (e.frozenTurns > 0) continue;
      if (e.kind === 'armor_knight' && !e.awake) continue;

      const interval =
        e.kind === 'red_spider'
          ? RED_SPIDER_PATROL_MS
          : e.kind === 'yellow_spider'
            ? YELLOW_SPIDER_PATROL_MS
            : e.kind === 'red_snake'
              ? RED_SNAKE_PATROL_MS
              : e.kind === 'armor_knight'
                ? KNIGHT_CHASE_MS
                : SNAKE_PATROL_MS;

      e.patrolTimerMs += clampedDt;
      if (e.patrolTimerMs >= interval) {
        e.patrolTimerMs -= interval;
        if (e.kind === 'armor_knight') {
          this.stepChaseKnight(e, events);
        } else {
          this.stepPatrolEnemy(e, events);
        }
      }
    }

    // Active Temple Guardian Boss Combat AI (wake -> telegraph -> shockwave strike -> cooldown)
    if (this.state.boss && !this.state.boss.defeated) {
      const boss = this.state.boss;
      if (boss.hitFlashMs > 0) {
        boss.hitFlashMs = Math.max(0, boss.hitFlashMs - clampedDt);
      }
      if (boss.coreGuardMs > 0) {
        boss.coreGuardMs = Math.max(0, boss.coreGuardMs - clampedDt);
      }

      const distToPlayer = Math.abs(p.row - boss.row) + Math.abs(p.col - boss.col);
      if (!boss.awake && distToPlayer <= BOSS_WAKE_RANGE) {
        boss.awake = true;
        boss.attackState = 'idle';
        boss.attackDurationMs = BOSS_WAKE_GRACE_MS;
        boss.attackTimerMs = BOSS_WAKE_GRACE_MS;
      }

      if (boss.awake) {
        if (boss.attackState === 'stunned') {
          boss.attackTimerMs = Math.max(0, boss.attackTimerMs - clampedDt);
          if (boss.attackTimerMs === 0) {
            boss.attackState = 'idle';
            boss.attackDurationMs = 450;
            boss.attackTimerMs = 450;
          }
        } else if (boss.attackState === 'idle') {
          // Pause offscreen attacks if explorer leaves the sanctum
          if (distToPlayer <= BOSS_ACTIVE_RANGE) {
            boss.attackTimerMs = Math.max(0, boss.attackTimerMs - clampedDt);
            if (boss.attackTimerMs === 0) {
              const pattern = this.pickBossPattern(boss);
              boss.attackStep++;
              this.startBossTelegraph(boss, pattern, events);
            }
          }
        } else if (boss.attackState === 'telegraph') {
          boss.attackTimerMs = Math.max(0, boss.attackTimerMs - clampedDt);
          if (boss.attackTimerMs === 0) {
            boss.attackState = 'strike';
            boss.attackDurationMs = BOSS_STRIKE_MS;
            boss.attackTimerMs = BOSS_STRIKE_MS;
            events.push({ type: 'boss_attack', row: boss.row, col: boss.col });

            if (boss.telegraphTiles.some((t) => t.row === p.row && t.col === p.col)) {
              this.damagePlayer(events);
            }

            // Escalated 4-way volley darts on cross & 8-way star patterns
            const fury = isBossInFury(boss.archetype, boss.sealsRemaining, boss.defeated);
            if (shouldBossFireVolleyDarts(boss.archetype, boss.attackPattern, fury)) {
              this.fireBossCrossDarts(boss, events);
            }
          }
        } else if (boss.attackState === 'strike') {
          if (boss.telegraphTiles.some((t) => t.row === p.row && t.col === p.col)) {
            this.damagePlayer(events);
          }
          boss.attackTimerMs = Math.max(0, boss.attackTimerMs - clampedDt);
          if (boss.attackTimerMs === 0) {
            const enraged = boss.phase >= 2 || boss.vulnerable;
            const fury = isBossInFury(boss.archetype, boss.sealsRemaining, boss.defeated);
            const cooldown = getBossIdleCooldownMs(enraged, fury);
            boss.attackState = 'idle';
            boss.attackDurationMs = cooldown;
            boss.attackTimerMs = cooldown;
            boss.telegraphTiles = [];
          }
        }
      }
    } else if (this.state.boss && this.state.boss.hitFlashMs > 0) {
      this.state.boss.hitFlashMs = Math.max(0, this.state.boss.hitFlashMs - clampedDt);
    }

    // Wall Dart Turrets cycle & Dart Projectile flight
    for (const turret of this.state.turrets) {
      if (turret.frozenTurns > 0) continue;
      turret.cycleMs += clampedDt;
      if (turret.cycleMs >= DART_CYCLE_MS) {
        turret.cycleMs -= DART_CYCLE_MS;
        const { dr, dc } = DIR_DELTA[turret.dir];
        const sr = turret.row + dr;
        const sc = turret.col + dc;
        if (!this.inBounds(sr, sc)) continue;
        const startTile = this.state.grid[sr][sc];
        if (this.isObstacleForProjectile(startTile, sr, sc)) continue;
        if (this.getBoulderAt(sr, sc) || this.getBombAt(sr, sc)) {
          events.push({ type: 'dart_block', row: sr, col: sc });
          continue;
        }
        events.push({ type: 'dart_fire', row: turret.row, col: turret.col, toRow: sr, toCol: sc });
        const enemyAtStart = this.getAliveEnemyAt(sr, sc);
        if (enemyAtStart) {
          enemyAtStart.alive = false;
          enemyAtStart.deathTimerMs = 450;
          events.push({ type: 'snake_crush', row: sr, col: sc });
          continue;
        }
        if (p.row === sr && p.col === sc) {
          this.damagePlayer(events);
          continue;
        }
        this.state.darts.push({
          id: `dart_${++this.dartSeq}`,
          row: sr,
          col: sc,
          prevRow: turret.row,
          prevCol: turret.col,
          dir: turret.dir,
          stepTimerMs: DART_STEP_MS,
          active: true,
        });
      }
    }

    for (const dart of this.state.darts) {
      if (!dart.active) continue;
      dart.stepTimerMs -= clampedDt;
      if (dart.stepTimerMs > 0) continue;
      dart.stepTimerMs += DART_STEP_MS;

      const { dr, dc } = DIR_DELTA[dart.dir];
      const nr = dart.row + dr;
      const nc = dart.col + dc;
      if (!this.inBounds(nr, nc)) {
        dart.active = false;
        continue;
      }
      const nextTile = this.state.grid[nr][nc];
      if (this.isObstacleForProjectile(nextTile, nr, nc)) {
        dart.active = false;
        continue;
      }
      if (this.getBoulderAt(nr, nc) || this.getBombAt(nr, nc)) {
        dart.active = false;
        events.push({ type: 'dart_block', row: nr, col: nc });
        continue;
      }
      dart.prevRow = dart.row;
      dart.prevCol = dart.col;
      dart.row = nr;
      dart.col = nc;

      const hitEnemy = this.getAliveEnemyAt(nr, nc);
      if (hitEnemy) {
        hitEnemy.alive = false;
        hitEnemy.deathTimerMs = 450;
        dart.active = false;
        events.push({ type: 'snake_crush', row: nr, col: nc });
        continue;
      }
      if (p.row === nr && p.col === nc) {
        dart.active = false;
        this.damagePlayer(events);
        continue;
      }
    }
    if (this.state.darts.length > 0) {
      this.state.darts = this.state.darts.filter((d) => d.active);
    }

    // Sweeping Fire Vents cycle & active flame jet hazard
    for (const vent of this.state.fireVents) {
      if (vent.frozenTurns > 0) {
        vent.phase = 'safe';
        continue;
      }
      vent.cycleMs = (vent.cycleMs + clampedDt) % FIRE_PERIOD_MS;
      const nextPhase: 'safe' | 'warning' | 'active' =
        vent.cycleMs < FIRE_SAFE_MS
          ? 'safe'
          : vent.cycleMs < FIRE_SAFE_MS + FIRE_WARN_MS
            ? 'warning'
            : 'active';
      if (nextPhase === 'active' && vent.phase !== 'active') {
        events.push({ type: 'fire_blast', row: vent.row, col: vent.col });
      }
      vent.phase = nextPhase;

      if (vent.phase === 'active') {
        const jetTiles = this.getFireVentJetTiles(vent);
        for (const jt of jetTiles) {
          if (p.row === jt.row && p.col === jt.col) {
            this.damagePlayer(events);
          }
          const burnedEnemy = this.getAliveEnemyAt(jt.row, jt.col);
          if (burnedEnemy) {
            burnedEnemy.alive = false;
            burnedEnemy.deathTimerMs = 450;
            events.push({ type: 'snake_crush', row: jt.row, col: jt.col });
          }
        }
      }
    }

    return events;
  }

  private dropBoulderOneTile(b: BoulderState, events: GameEvent[]): void {
    const nr = b.row + 1;
    const nc = b.col;

    // Boss Phase 1: Overhead boulder crashes into Obsidian Titan or Jade Serpent Idol to shatter Seal I!
    if (
      this.inBounds(nr, nc) &&
      this.state.grid[nr][nc] === 'boss_core' &&
      this.state.boss &&
      !this.state.boss.defeated &&
      this.state.boss.phase === 1 &&
      (this.state.boss.archetype === 'obsidian_titan' ||
        this.state.boss.archetype === 'serpent_idol')
    ) {
      b.prevRow = b.row;
      b.prevCol = b.col;
      b.row = nr;
      b.col = nc;
      b.falling = false;
      b.destroyed = true;
      const isTitan = this.state.boss.archetype === 'obsidian_titan';
      this.state.boss.sealsRemaining = Math.max(1, this.state.boss.sealsRemaining - 1);
      this.state.boss.phase = 2;
      this.state.boss.vulnerable = !isTitan;
      this.state.boss.hitFlashMs = 550;
      this.state.boss.awake = true;
      this.state.boss.attackState = 'stunned';
      this.state.boss.attackDurationMs = BOSS_STUN_MS;
      this.state.boss.attackTimerMs = BOSS_STUN_MS;
      this.state.boss.telegraphTiles = [];
      events.push({ type: 'boulder_land', row: nr, col: nc });
      events.push({ type: 'boss_phase', row: nr, col: nc, bossPhase: 2 });
      this.saveAutoCheckpointAtPlayer();
      return;
    }

    const victimEnemy = this.getAliveEnemyAt(nr, nc);
    if (victimEnemy) {
      victimEnemy.alive = false;
      victimEnemy.deathTimerMs = 450;
      events.push({ type: 'snake_crush', row: nr, col: nc });
    }

    if (this.state.player.row === nr && this.state.player.col === nc) {
      this.damagePlayer(events);
    }

    b.prevRow = b.row;
    b.prevCol = b.col;
    b.row = nr;
    b.col = nc;
    b.moveTimerMs = BOULDER_FALL_STEP_MS;
    this.updatePressurePlates(events);
  }

  private canEnemyEnter(r: number, c: number, selfId: string): boolean {
    if (!this.inBounds(r, c)) return false;
    const tile = this.state.grid[r][c];
    const openColorGate =
      (tile === 'gate_amber' || tile === 'gate_indigo') && !this.isColorGateClosed(tile);
    if (
      tile !== 'empty' &&
      tile !== 'plate' &&
      tile !== 'false_wall_open' &&
      tile !== 'frozen_water' &&
      !openColorGate
    ) {
      return false;
    }
    if (this.getBoulderAt(r, c)) return false;
    if (this.getBombAt(r, c)) return false;
    if (this.getUncollectedPickupAt(r, c)) return false;
    if (
      this.state.enemies.some(
        (other) => other.alive && other.id !== selfId && other.row === r && other.col === c,
      )
    ) {
      return false;
    }
    return true;
  }

  private stepPatrolEnemy(e: EnemyState, events: GameEvent[]): void {
    const { dr, dc } = DIR_DELTA[e.dir];
    let nr = e.row + dr;
    let nc = e.col + dc;

    if (!this.canEnemyEnter(nr, nc, e.id)) {
      e.dir = oppositeDir(e.dir);
      const opp = DIR_DELTA[e.dir];
      nr = e.row + opp.dr;
      nc = e.col + opp.dc;
      if (!this.canEnemyEnter(nr, nc, e.id)) return;
    }

    e.prevRow = e.row;
    e.prevCol = e.col;
    e.row = nr;
    e.col = nc;
    e.moveTimerMs =
      e.kind === 'red_spider'
        ? 150
        : e.kind === 'red_snake'
          ? 155
          : e.kind === 'yellow_spider'
            ? 185
            : 200;

    if (this.state.player.row === nr && this.state.player.col === nc) {
      this.damagePlayer(events);
    }
  }

  private stepChaseKnight(e: EnemyState, events: GameEvent[]): void {
    const p = this.state.player;
    const dRow = p.row - e.row;
    const dCol = p.col - e.col;
    if (dRow === 0 && dCol === 0) return;

    const candidates: Direction[] = [];
    if (Math.abs(dRow) >= Math.abs(dCol)) {
      if (dRow !== 0) candidates.push(dRow > 0 ? 'down' : 'up');
      if (dCol !== 0) candidates.push(dCol > 0 ? 'right' : 'left');
    } else {
      if (dCol !== 0) candidates.push(dCol > 0 ? 'right' : 'left');
      if (dRow !== 0) candidates.push(dRow > 0 ? 'down' : 'up');
    }

    for (const dir of candidates) {
      const { dr, dc } = DIR_DELTA[dir];
      const nr = e.row + dr;
      const nc = e.col + dc;
      if (this.canEnemyEnter(nr, nc, e.id)) {
        e.dir = dir;
        e.prevRow = e.row;
        e.prevCol = e.col;
        e.row = nr;
        e.col = nc;
        e.moveTimerMs = 220;
        if (p.row === nr && p.col === nc) {
          this.damagePlayer(events);
        }
        return;
      }
    }
  }
}
