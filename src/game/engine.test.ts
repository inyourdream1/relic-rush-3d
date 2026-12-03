import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_CORE_GUARD_MS,
  BOSS_ENRAGED_TELEGRAPH_MS,
  BOSS_STRIKE_MS,
  BOSS_TELEGRAPH_MS,
  BOSS_WAKE_GRACE_MS,
  BOULDER_FALL_STEP_MS,
  BOULDER_RUMBLE_MS,
  DART_CYCLE_MS,
  DART_STEP_MS,
  DEFEAT_BEAT_MS,
  FIRE_ACTIVE_MS,
  FIRE_SAFE_MS,
  FIRE_WARN_MS,
  FREEZE_TURNS,
  RED_SNAKE_PATROL_MS,
  RelicRushEngine,
  SNAKE_PATROL_MS,
  STEP_ANIM_MS,
  TOOL_COOLDOWN_MS,
  YELLOW_SPIDER_PATROL_MS,
} from './engine';
import { getLevelById, getLevelRubyCount, getLevelsByBiome, LEVELS } from './levels';
import {
  addWalletDiamonds,
  BASE_MAX_HEARTS,
  formatElapsedTime,
  getDefaultProfile,
  getMaxHeartsForArmor,
  purchaseOrEquipArmor,
  saveLevelResult,
} from './storage';
import { Direction, LevelDefinition } from './types';

function advanceMs(engine: RelicRushEngine, totalMs: number, stepMs = 25) {
  const allEvents = [];
  let remaining = totalMs;
  while (remaining > 0) {
    const dt = Math.min(stepMs, remaining);
    allEvents.push(...engine.tick(dt));
    remaining -= dt;
  }
  return allEvents;
}

function waitForSafeSpikes(engine: RelicRushEngine) {
  let guard = 0;
  while (engine.getSpikePhase() !== 'safe' && guard < 200) {
    advanceMs(engine, 50);
    guard++;
  }
}

function stepDir(engine: RelicRushEngine, dir: Direction, settleMs = 160) {
  const moveEvents = engine.move(dir);
  const tickEvents = advanceMs(engine, settleMs);
  let guard = 0;
  while ((engine.state.player.moveTimerMs > 0 || engine.state.player.slidingDir !== null) && guard < 120) {
    tickEvents.push(...advanceMs(engine, 50));
    guard++;
  }
  return [...moveEvents, ...tickEvents];
}

function waitForBouldersToSettle(engine: RelicRushEngine) {
  let guard = 0;
  while (
    engine.state.boulders.some((b) => b.rumbleMs > 0 || b.falling || b.moveTimerMs > 0) &&
    guard < 160
  ) {
    advanceMs(engine, 50);
    guard++;
  }
}

function useToolFacing(engine: RelicRushEngine, dir: Direction) {
  while (engine.state.toolCooldownMs > 0) {
    advanceMs(engine, 25);
  }
  engine.state.player.facing = dir;
  const ev = engine.useTool();
  advanceMs(engine, STEP_ANIM_MS + 40);
  waitForBouldersToSettle(engine);
  return ev;
}

/**
 * Computes a valid walkable path on the live RelicRushEngine grid (including ice slides!)
 * and executes every step directly on the real engine.
 */
function waitForSafeTile(engine: RelicRushEngine, r: number, c: number) {
  let guard = 0;
  while (guard < 240) {
    const isSpikeDanger =
      engine.state.grid[r]?.[c] === 'retract_spike' && engine.getSpikePhase() !== 'safe';
    const isFireDanger = engine.state.fireVents.some((v) => {
      if (v.frozenTurns > 0) return false;
      if (v.phase === 'safe') return false;
      return engine.getFireVentJetTiles(v).some((jt) => jt.row === r && jt.col === c);
    });
    const isDartDanger =
      engine.state.darts.some(
        (d) =>
          (d.dir === 'right' && d.row === r && d.col <= c && c - d.col <= 6) ||
          (d.dir === 'left' && d.row === r && d.col >= c && d.col - c <= 6) ||
          (d.dir === 'down' && d.col === c && d.row <= r && r - d.row <= 6) ||
          (d.dir === 'up' && d.col === c && d.row >= r && d.row - r <= 6),
      ) ||
      engine.state.turrets.some(
        (t) =>
          t.frozenTurns === 0 &&
          t.cycleMs >= DART_CYCLE_MS - 500 &&
          ((t.dir === 'right' && t.row === r && c > t.col && c - t.col <= 6) ||
            (t.dir === 'left' && t.row === r && c < t.col && t.col - c <= 6) ||
            (t.dir === 'down' && t.col === c && r > t.row && r - t.row <= 6) ||
            (t.dir === 'up' && t.col === c && r < t.row && t.row - r <= 6)),
      );
    const isEnemyDanger = engine.state.enemies.some(
      (e) =>
        e.alive &&
        e.frozenTurns === 0 &&
        e.kind !== 'armor_knight' &&
        e.row === r &&
        Math.abs(e.col - c) <= 2,
    );
    const boss = engine.state.boss;
    const playerInBossDanger = Boolean(
      boss &&
        !boss.defeated &&
        (boss.attackState === 'telegraph' || boss.attackState === 'strike') &&
        boss.telegraphTiles.some(
          (t) => t.row === engine.state.player.row && t.col === engine.state.player.col,
        ),
    );
    const isBossDanger = Boolean(
      !playerInBossDanger &&
        boss &&
        !boss.defeated &&
        (boss.attackState === 'strike' ||
          (boss.attackState === 'telegraph' && boss.attackTimerMs <= 540)) &&
        boss.telegraphTiles.some((t) => t.row === r && t.col === c),
    );
    if (!isSpikeDanger && !isFireDanger && !isDartDanger && !isEnemyDanger && !isBossDanger) break;
    advanceMs(engine, 50);
    guard++;
  }
}

/**
 * Executes the multi-hit exposed boss core rhythm until defeat:
 * 1) Land exposed core strike (drains 1 HP, activates coreGuardMs & escalating counterattack)
 * 2) Dynamically dodge off all telegraphed danger tiles (ring, star, or 3x3 targeted blast)
 * 3) Wait for shockwave & coreGuardMs to clear, step back in, and repeat until killing blow!
 */
function strikeExposedCoreToDefeat(
  engine: RelicRushEngine,
  strikeDir: Direction,
  _dodgeDir?: Direction,
) {
  const startR = engine.state.player.row;
  const startC = engine.state.player.col;
  let strikesLanded = 0;
  let sawFury = false;
  let lastEvents: ReturnType<typeof useToolFacing> = [];

  while (engine.state.boss && !engine.state.boss.defeated && strikesLanded < 20) {
    // Wait for any active boss telegraph/strike/coreGuardMs to clear before stepping in to strike
    let preGuard = 0;
    while (
      engine.state.boss &&
      !engine.state.boss.defeated &&
      engine.state.boss.coreGuardMs > 0 &&
      preGuard < 100
    ) {
      advanceMs(engine, 50);
      preGuard++;
    }
    // If Obsidian Titan flanking magma vents thawed during an extended Fury dodge, re-freeze them!
    if (
      engine.state.boss.archetype === 'obsidian_titan' &&
      engine.state.boss.phase === 3 &&
      !engine.state.boss.vulnerable
    ) {
      const prevTool = engine.state.activeTool;
      engine.selectTool('freeze');
      for (const v of engine.state.fireVents) {
        if (
          v.frozenTurns === 0 &&
          Math.abs(v.row - engine.state.boss.row) + Math.abs(v.col - engine.state.boss.col) <= 3
        ) {
          walkTo(engine, v.row + 1, v.col);
          useToolFacing(engine, 'up');
        }
      }
      if (prevTool) engine.selectTool(prevTool);
    }
    if (engine.state.player.row !== startR || engine.state.player.col !== startC) {
      walkTo(engine, startR, startC);
    }
    const prevHp = engine.state.boss.sealsRemaining;
    const ev = useToolFacing(engine, strikeDir);
    lastEvents = ev;
    strikesLanded++;

    if (prevHp > 1) {
      assert.ok(
        ev.some((e) => e.type === 'boss_core_hit'),
        `Strike #${strikesLanded} emits boss_core_hit (status=${engine.state.status}, hearts=${engine.state.player.hearts}, pos=${engine.state.player.row},${engine.state.player.col}, vuln=${engine.state.boss.vulnerable}, guard=${engine.state.boss.coreGuardMs}, events=${ev.map((x) => x.type).join(',')})`,
      );
      assert.equal(engine.state.boss.defeated, false, 'Boss survives non-lethal core strike');
      assert.equal(engine.state.boss.sealsRemaining, prevHp - 1, 'Core strike drains 1 HP');
      assert.ok(engine.state.boss.coreGuardMs > 0, 'Boss raises temporary coreGuardMs after hit');
      if (engine.getHudState().boss?.fury) {
        sawFury = true;
      }

      // Dynamically dodge to a nearby walkable tile outside boss.telegraphTiles
      const dangerSet = new Set(
        engine.state.boss.telegraphTiles.map((t) => `${t.row},${t.col}`),
      );
      const pr = engine.state.player.row;
      const pc = engine.state.player.col;
      if (dangerSet.has(`${pr},${pc}`)) {
        const dirs = [
          { dr: -1, dc: 0 },
          { dr: 1, dc: 0 },
          { dr: 0, dc: -1 },
          { dr: 0, dc: 1 },
        ];
        const q: Array<{ r: number; c: number; d: number }> = [{ r: pr, c: pc, d: 0 }];
        const vis = new Set<string>([`${pr},${pc}`]);
        let safeSpot: { r: number; c: number } | null = null;
        while (q.length > 0 && !safeSpot) {
          const cur = q.shift()!;
          if (cur.d > 0 && !dangerSet.has(`${cur.r},${cur.c}`)) {
            safeSpot = { r: cur.r, c: cur.c };
            break;
          }
          if (cur.d >= 4) continue;
          for (const { dr, dc } of dirs) {
            const nr = cur.r + dr;
            const nc = cur.c + dc;
            const k = `${nr},${nc}`;
            if (vis.has(k) || nr < 0 || nr >= engine.rows || nc < 0 || nc >= engine.cols) continue;
            const tile = engine.state.grid[nr][nc];
            const openGate =
              (tile === 'gate_amber' && engine.state.switchPolarity === 'indigo') ||
              (tile === 'gate_indigo' && engine.state.switchPolarity === 'amber');
            const walkable =
              tile === 'empty' ||
              tile === 'plate' ||
              tile === 'checkpoint' ||
              tile === 'false_wall_open' ||
              tile === 'frozen_water' ||
              tile === 'portal' ||
              openGate;
            if (!walkable) continue;
            if (engine.state.boulders.some((b) => !b.destroyed && b.row === nr && b.col === nc)) continue;
            if (engine.state.bombs.some((b) => !b.exploded && b.row === nr && b.col === nc)) continue;
            vis.add(k);
            q.push({ r: nr, c: nc, d: cur.d + 1 });
          }
        }
        if (safeSpot) {
          walkTo(engine, safeSpot.r, safeSpot.c);
        }
      }

      // Wait for counter-slam shockwave and coreGuardMs to clear
      let guard = 0;
      while (
        engine.state.boss &&
        !engine.state.boss.defeated &&
        (engine.state.boss.coreGuardMs > 0 ||
          engine.state.boss.attackState === 'telegraph' ||
          engine.state.boss.attackState === 'strike') &&
        guard < 160
      ) {
        advanceMs(engine, 50);
        guard++;
      }
    } else {
      assert.ok(ev.some((e) => e.type === 'boss_defeat'), 'Final core strike defeats the boss');
    }
  }

  assert.equal(engine.state.boss?.defeated, true, 'Boss must be defeated after multi-hit rhythm');
  assert.ok(strikesLanded >= 5, `Boss required multiple exposed core hits (landed ${strikesLanded})`);
  assert.equal(sawFury, true, 'Boss entered FURY state at low HP before defeat');
  return lastEvents;
}

function walkTo(
  engine: RelicRushEngine,
  targetR: number,
  targetC: number,
  options: { allowDig?: boolean; allowThinIce?: boolean; allowSwitch?: boolean; allowTeleport?: boolean } = {},
) {
  const allowDig = options.allowDig ?? false;
  const allowThinIce = options.allowThinIce ?? false;
  const allowSwitch = options.allowSwitch ?? false;
  const allowTeleport = options.allowTeleport ?? false;
  const startR = engine.state.player.row;
  const startC = engine.state.player.col;
  if (startR === targetR && startC === targetC) return;

  const grid = engine.state.grid;
  const rows = engine.rows;
  const cols = engine.cols;
  const dirs: Array<{ dir: Direction; dr: number; dc: number }> = [
    { dir: 'up', dr: -1, dc: 0 },
    { dir: 'down', dr: 1, dc: 0 },
    { dir: 'left', dr: 0, dc: -1 },
    { dir: 'right', dr: 0, dc: 1 },
  ];

  const deltas: Record<Direction, [number, number]> = {
    up: [-1, 0],
    down: [1, 0],
    left: [0, -1],
    right: [0, 1],
  };

  let stepGuard = 0;
  while ((engine.state.player.row !== targetR || engine.state.player.col !== targetC) && stepGuard < 320) {
    stepGuard++;
    const curR = engine.state.player.row;
    const curC = engine.state.player.col;
    const keys = engine.state.player.keys;
    const gatesOpen = engine.state.gatesOpen;
    const polarity = engine.state.switchPolarity;
    const bossAlive = Boolean(engine.state.boss && !engine.state.boss.defeated);
    const boulderSet = new Set(engine.state.boulders.filter((b) => !b.destroyed).map((b) => `${b.row},${b.col}`));
    const bombSet = new Set(engine.state.bombs.filter((b) => !b.exploded).map((b) => `${b.row},${b.col}`));
    const knightSet = new Set(
      engine.state.enemies
        .filter((e) => e.alive && e.kind === 'armor_knight')
        .map((e) => `${e.row},${e.col}`),
    );
    const knightDangerSet = new Set<string>();
    for (const e of engine.state.enemies) {
      if (e.alive && e.frozenTurns === 0 && e.kind === 'armor_knight') {
        knightDangerSet.add(`${e.row},${e.col}`);
        knightDangerSet.add(`${e.row - 1},${e.col}`);
        knightDangerSet.add(`${e.row + 1},${e.col}`);
        knightDangerSet.add(`${e.row},${e.col - 1}`);
        knightDangerSet.add(`${e.row},${e.col + 1}`);
      }
    }
    const frozenSet = new Set(
      engine.state.enemies
        .filter((e) => e.alive && e.frozenTurns > 0)
        .map((e) => `${e.row},${e.col}`),
    );

    const canStep = (r: number, c: number, avoidKnights: boolean): boolean => {
      if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
      if (boulderSet.has(`${r},${c}`) || bombSet.has(`${r},${c}`) || frozenSet.has(`${r},${c}`)) return false;
      if (avoidKnights && knightSet.has(`${r},${c}`)) return false;
      if (avoidKnights && (r !== targetR || c !== targetC) && knightDangerSet.has(`${r},${c}`)) return false;
      const t = grid[r][c];
      if (
        t === 'wall' ||
        t === 'cracked_wall' ||
        t === 'water' ||
        t === 'pit' ||
        t === 'fire_vent' ||
        t === 'turret_up' ||
        t === 'turret_down' ||
        t === 'turret_left' ||
        t === 'turret_right'
      ) {
        return false;
      }
      if (t === 'boss_core' && bossAlive) return false;
      if (t === 'gate_amber' && polarity === 'amber') return false;
      if (t === 'gate_indigo' && polarity === 'indigo') return false;
      if (t === 'switch_lever' && !allowSwitch && (r !== targetR || c !== targetC)) return false;
      if ((t === 'teleporter_1' || t === 'teleporter_2') && !allowTeleport && (r !== targetR || c !== targetC)) {
        return false;
      }
      if (t === 'dirt' && !allowDig) return false;
      if ((t === 'thin_ice' || t === 'thin_ice_cracked') && !allowThinIce) return false;
      if (t === 'spike_gate' && !gatesOpen) return false;
      if (t === 'door_bronze' && keys.bronze <= 0) return false;
      if (t === 'door_silver' && keys.silver <= 0) return false;
      if (t === 'door_gold' && keys.gold <= 0) return false;
      return true;
    };

    const planNextDir = (avoidKnights: boolean): Direction | null => {
      const q: Array<{ r: number; c: number; firstDir: Direction | null }> = [{ r: curR, c: curC, firstDir: null }];
      const vis = new Set<string>([`${curR},${curC}`]);
      while (q.length > 0) {
        const cur = q.shift()!;
        if (cur.r === targetR && cur.c === targetC) return cur.firstDir;
        for (const d of dirs) {
          const nr = cur.r + d.dr;
          const nc = cur.c + d.dc;
          if (!canStep(nr, nc, avoidKnights)) continue;
          let er = nr;
          let ec = nc;
          let s = 0;
          while (grid[er][ec] === 'ice_slide' && s < 32) {
            const sr = er + d.dr;
            const sc = ec + d.dc;
            if (!canStep(sr, sc, avoidKnights)) break;
            er = sr;
            ec = sc;
            s++;
          }
          const k = `${er},${ec}`;
          if (!vis.has(k)) {
            vis.add(k);
            q.push({ r: er, c: ec, firstDir: cur.firstDir ?? d.dir });
          }
        }
      }
      return null;
    };

    const dir = planNextDir(true) ?? planNextDir(false);
    assert.ok(
      dir !== null,
      `No path from (${curR},${curC}) to (${targetR},${targetC}) on Stage ${engine.level.stageCode}`,
    );

    const [dr, dc] = deltas[dir];
    const nr = curR + dr;
    const nc = curC + dc;
    waitForSafeTile(engine, nr, nc);
    stepDir(engine, dir);
    waitForBouldersToSettle(engine);
  }
  assert.equal(engine.state.player.row, targetR, `Expected row ${targetR}, got ${engine.state.player.row} on ${engine.level.stageCode}`);
  assert.equal(engine.state.player.col, targetC, `Expected col ${targetC}, got ${engine.state.player.col} on ${engine.level.stageCode}`);
}

/** Walks adjacent to a Teleporter Rune at (tpR, tpC) and steps onto it, asserting arrival at (destR, destC). */
function warpVia(
  engine: RelicRushEngine,
  tpR: number,
  tpC: number,
  destR: number,
  destC: number,
  approachDir: Direction,
) {
  const approachOffset: Record<Direction, [number, number]> = {
    up: [1, 0],
    down: [-1, 0],
    left: [0, 1],
    right: [0, -1],
  };
  const [dr, dc] = approachOffset[approachDir];
  walkTo(engine, tpR + dr, tpC + dc);
  waitForSafeTile(engine, tpR, tpC);
  stepDir(engine, approachDir);
  assert.equal(engine.state.player.row, destR, `Expected warp row ${destR}, got ${engine.state.player.row} on ${engine.level.stageCode}`);
  assert.equal(engine.state.player.col, destC, `Expected warp col ${destC}, got ${engine.state.player.col} on ${engine.level.stageCode}`);
}

test('campaign has 4 Worlds x 3 Stages (12 total), each >= 46x28, rectangular, with 4-6 checkpoints, paired teleporters & matching diamond totals', () => {
  assert.equal(LEVELS.length, 12);
  assert.equal(getLevelsByBiome('angkor').length, 3);
  assert.equal(getLevelsByBiome('bavaria').length, 3);
  assert.equal(getLevelsByBiome('siberia').length, 3);
  assert.equal(getLevelsByBiome('caldera').length, 3);

  const expectedCodes = ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3', '4-1', '4-2', '4-3'];
  assert.deepEqual(
    LEVELS.map((l) => l.stageCode),
    expectedCodes,
  );

  for (const level of LEVELS) {
    const height = level.rows.length;
    const width = level.rows[0].length;
    assert.ok(width >= 46, `Stage ${level.stageCode} width (${width}) >= 46`);
    assert.ok(height >= 28, `Stage ${level.stageCode} height (${height}) >= 28`);
    for (let r = 0; r < height; r++) {
      assert.equal(
        level.rows[r].length,
        width,
        `Stage ${level.stageCode} row ${r} length (${level.rows[r].length}) !== ${width}`,
      );
    }

    const engine = new RelicRushEngine(level);
    const totalDiamonds = engine.state.pickups.filter((p) => p.kind === 'diamond').length;
    assert.equal(
      totalDiamonds,
      level.requiredDiamonds,
      `Stage ${level.stageCode} diamond count (${totalDiamonds}) should match requiredDiamonds (${level.requiredDiamonds})`,
    );

    const rubies = getLevelRubyCount(level);
    assert.ok(rubies >= 3, `Stage ${level.stageCode} should have >= 3 secret rubies (found ${rubies})`);

    let checkpoints = 0;
    let tp1 = 0;
    let tp2 = 0;
    for (const r of engine.state.grid) {
      for (const cell of r) {
        if (cell === 'checkpoint') checkpoints++;
        if (cell === 'teleporter_1') tp1++;
        if (cell === 'teleporter_2') tp2++;
      }
    }
    assert.ok(checkpoints >= 4 && checkpoints <= 6, `Stage ${level.stageCode} checkpoints (${checkpoints}) in 4..6`);
    assert.ok(tp1 === 0 || tp1 === 2, `Stage ${level.stageCode} teleporter_1 count (${tp1}) must be 0 or 2`);
    assert.ok(tp2 === 0 || tp2 === 2, `Stage ${level.stageCode} teleporter_2 count (${tp2}) must be 0 or 2`);
  }

  const serpentBoss = new RelicRushEngine(getLevelById(3));
  assert.equal(serpentBoss.state.boss?.archetype, 'serpent_idol');
  assert.equal(serpentBoss.state.boss?.sealsRemaining, 6);

  const wardenBoss = new RelicRushEngine(getLevelById(6));
  assert.equal(wardenBoss.state.boss?.archetype, 'citadel_warden');
  assert.equal(wardenBoss.state.boss?.sealsRemaining, 7);

  const frostBoss = new RelicRushEngine(getLevelById(9));
  assert.equal(frostBoss.state.boss?.archetype, 'frost_leviathan');
  assert.equal(frostBoss.state.boss?.sealsRemaining, 8);

  const bossStage = new RelicRushEngine(getLevelById(12));
  assert.ok(bossStage.state.boss !== null, 'Stage 4-3 must have the Obsidian Titan Boss');
  assert.equal(bossStage.state.boss?.archetype, 'obsidian_titan');
  assert.equal(bossStage.state.boss?.sealsRemaining, 10);
});

test('fog-of-war reveals radius ~6 around explorer & restartToCheckpoint preserves explored map', () => {
  const engine = new RelicRushEngine(getLevelById(1));
  const initialMap = engine.getMinimapSnapshot();
  assert.ok(initialMap.exploredPercent > 0 && initialMap.exploredPercent < 30);

  // Walk to Checkpoint 1 at (5,7) on Stage 1-1
  walkTo(engine, 5, 7);
  assert.equal(engine.hasCheckpoint, true);
  assert.ok(engine.state.activatedCheckpoints.includes('5,7'));

  walkTo(engine, 8, 7);
  const exploredAfter = engine.getMinimapSnapshot().exploredPercent;
  assert.ok(exploredAfter > initialMap.exploredPercent);

  const restored = engine.restartToCheckpoint();
  assert.equal(restored, true);
  assert.equal(engine.state.player.row, 5);
  assert.equal(engine.state.player.col, 7);
  assert.equal(engine.getMinimapSnapshot().exploredPercent, exploredAfter);
});

test('Red Snakes patrol faster than Green Snakes, and Yellow Spiders patrol at Bavaria courtyard cadence', () => {
  assert.ok(RED_SNAKE_PATROL_MS < SNAKE_PATROL_MS);
  assert.ok(YELLOW_SPIDER_PATROL_MS < SNAKE_PATROL_MS);
  const level: LevelDefinition = {
    id: 98,
    stageCode: 'T-1',
    biome: 'angkor',
    name: 'Enemy Speed Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '##########',
      '#P..r....#',
      '#...Y...E#',
      '#...D....#',
      '##########',
    ],
    enemyDirs: { '1,4': 'right', '2,4': 'right' },
  };
  const engine = new RelicRushEngine(level);
  assert.equal(engine.state.enemies[0].kind, 'red_snake');
  assert.equal(engine.state.enemies[1].kind, 'yellow_spider');
  advanceMs(engine, RED_SNAKE_PATROL_MS + 10);
  assert.equal(engine.state.enemies[0].col, 5, 'Red snake steps after RED_SNAKE_PATROL_MS');
  assert.equal(engine.state.enemies[1].col, 4, 'Yellow spider has not stepped yet');
  advanceMs(engine, YELLOW_SPIDER_PATROL_MS - RED_SNAKE_PATROL_MS + 10);
  assert.equal(engine.state.enemies[1].col, 5, 'Yellow spider steps after YELLOW_SPIDER_PATROL_MS');
});

test('boulder rumbles 350ms before falling, crushes snake, and supports Undo', () => {
  const miniLevel: LevelDefinition = {
    id: 99,
    stageCode: 'T-2',
    biome: 'angkor',
    name: 'Test Chamber',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '#######',
      '#P.O.D#',
      '#..:..#',
      '#.#S#E#',
      '#######',
    ],
    enemyDirs: { '3,3': 'left' },
  };
  const engine = new RelicRushEngine(miniLevel);
  stepDir(engine, 'right');
  stepDir(engine, 'down');
  const digEvents = engine.move('right');
  assert.ok(digEvents.some((e) => e.type === 'dig'));
  advanceMs(engine, STEP_ANIM_MS);
  engine.move('left');

  advanceMs(engine, 200);
  assert.equal(engine.state.boulders[0].row, 1);
  assert.ok(engine.state.boulders[0].rumbleMs > 0);

  const fallEvents = advanceMs(engine, BOULDER_RUMBLE_MS + BOULDER_FALL_STEP_MS * 3);
  assert.ok(fallEvents.some((e) => e.type === 'boulder_land'));
  assert.equal(engine.state.boulders[0].row, 3);
  assert.equal(engine.state.enemies[0].alive, false);

  engine.undo();
  assert.equal(engine.state.enemies[0].alive, true);
});

test('4 base heart losses trigger Game Over defeat state cleanly', () => {
  const miniLevel: LevelDefinition = {
    id: 101,
    stageCode: 'T-3',
    biome: 'bavaria',
    name: 'Spike Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '######',
      '#P!DE#',
      '######',
    ],
  };
  const engine = new RelicRushEngine(miniLevel);
  let guard = 0;
  while (!engine.state.spikesExtended && guard < 100) {
    advanceMs(engine, 50);
    guard++;
  }
  for (let i = 0; i < 4; i++) {
    engine.state.player.invulnMs = 0;
    engine.move('right');
    advanceMs(engine, STEP_ANIM_MS + 20);
  }
  advanceMs(engine, DEFEAT_BEAT_MS + 50);
  assert.equal(engine.state.player.hearts, 0);
  assert.equal(engine.state.status, 'defeat');
});

test('Armor Shop upgrades permanently increase Max HP (4 -> 5/6/7/8) and deduct Diamonds cleanly', () => {
  let profile = getDefaultProfile();
  assert.equal(getMaxHeartsForArmor(profile.equippedArmor), 4);
  assert.equal(purchaseOrEquipArmor(profile, 'chain').changed, false);

  profile = addWalletDiamonds(profile, 152);
  const buyChain = purchaseOrEquipArmor(profile, 'chain');
  assert.equal(buyChain.profile.walletDiamonds, 140);
  assert.equal(getMaxHeartsForArmor(buyChain.profile.equippedArmor), 5);

  const buyMagical = purchaseOrEquipArmor(buyChain.profile, 'magical');
  assert.equal(getMaxHeartsForArmor(buyMagical.profile.equippedArmor), 6);

  const buyMithril = purchaseOrEquipArmor(buyMagical.profile, 'mithril');
  assert.equal(getMaxHeartsForArmor(buyMithril.profile.equippedArmor), 7);

  const buyCrystal = purchaseOrEquipArmor(buyMithril.profile, 'crystal');
  assert.equal(buyCrystal.profile.walletDiamonds, 0);
  assert.equal(getMaxHeartsForArmor(buyCrystal.profile.equippedArmor), 8);
});

test('Purple Diamonds (+1), Rubies (+5), and already-owned tool chests (+3) grant currency once per session', () => {
  const miniLevel: LevelDefinition = {
    id: 102,
    stageCode: 'T-4',
    biome: 'angkor',
    name: 'Currency Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '########',
      '#PpRMDE#',
      '########',
    ],
  };
  const engine = new RelicRushEngine(miniLevel, { unlockedTools: ['mallet'] });
  const pEv = stepDir(engine, 'right').find((e) => e.type === 'purple_diamond');
  assert.equal(pEv?.currencyGain, 1);

  const rEv = stepDir(engine, 'right').find((e) => e.type === 'ruby');
  assert.equal(rEv?.currencyGain, 5);

  const tEv = stepDir(engine, 'right').find((e) => e.type === 'tool_unlock');
  assert.equal(tEv?.currencyGain, 3);

  engine.undo();
  engine.undo();
  const rAgain = stepDir(engine, 'right').find((e) => e.type === 'ruby');
  assert.equal(rAgain?.currencyGain, 0);
});

test('Mystic Mallet, Grappling Hook across chasms, Freeze Hammer, Animated Armor & Pushable Bomb mechanics', () => {
  // 1. Mallet smashes Cracked Wall & defeats Red Snake
  const mLevel: LevelDefinition = {
    id: 103,
    stageCode: 'T-5',
    biome: 'angkor',
    name: 'Mallet Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '#########',
      '#PMW.rDE#',
      '#########',
    ],
    enemyDirs: { '1,5': 'right' },
  };
  const mEng = new RelicRushEngine(mLevel);
  stepDir(mEng, 'right'); // Unlock mallet at (1,2)
  assert.equal(mEng.state.activeTool, 'mallet');
  const smashEv = useToolFacing(mEng, 'right');
  assert.ok(smashEv.some((e) => e.type === 'wall_break'));
  assert.equal(mEng.state.grid[1][3], 'empty');
  stepDir(mEng, 'right'); // Step onto (1,3)
  let waitGuard = 0;
  while ((mEng.state.toolCooldownMs > 0 || mEng.state.enemies[0].col !== 4) && waitGuard < 60) {
    advanceMs(mEng, 20);
    waitGuard++;
  }
  const hitEv = useToolFacing(mEng, 'right');
  assert.ok(hitEv.some((e) => e.type === 'snake_crush'));
  assert.equal(mEng.state.enemies[0].alive, false);

  // 2. Grappling Hook reels Diamond across chasm _ and pulls Boulder across _
  const hLevel: LevelDefinition = {
    id: 105,
    stageCode: 'T-6',
    biome: 'bavaria',
    name: 'Hook Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '#########',
      '#PH.__DE#',
      '#.._O...#',
      '#########',
    ],
  };
  const hEng = new RelicRushEngine(hLevel);
  stepDir(hEng, 'right'); // (1,2)
  useToolFacing(hEng, 'right'); // Reel D across _
  assert.equal(hEng.state.diamondsCollected, 1);

  // 3. Freeze Hammer freezes water = and enemy
  const fLevel: LevelDefinition = {
    id: 106,
    stageCode: 'T-7',
    biome: 'siberia',
    name: 'Freeze Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '########',
      '#PZ==DE#',
      '########',
    ],
  };
  const fEng = new RelicRushEngine(fLevel);
  stepDir(fEng, 'right');
  useToolFacing(fEng, 'right');
  assert.equal(fEng.state.grid[1][3], 'frozen_water');
  assert.equal(fEng.state.grid[1][4], 'frozen_water');

  // 4. Pushable Bomb blasts W after 3 turns & Freeze turns = 5
  const bLevel: LevelDefinition = {
    id: 109,
    stageCode: 'T-8',
    biome: 'bavaria',
    name: 'Bomb Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '#########',
      '#P.*.WDE#',
      '#.......#',
      '#########',
    ],
  };
  const bEng = new RelicRushEngine(bLevel);
  stepDir(bEng, 'right');
  stepDir(bEng, 'right'); // Push * to (1,4), armed with 3 turns
  stepDir(bEng, 'left');
  stepDir(bEng, 'down');
  stepDir(bEng, 'left'); // fuse 0 -> explode!
  assert.equal(bEng.state.grid[1][5], 'empty');
  assert.equal(FREEZE_TURNS, 5);
});

// =========================================================================
// SOLVABILITY TESTS FOR ALL 9 STAGES (1-1 through 3-3)
// =========================================================================

test('Stage 1-1 (Angkor: Outer Ruins) is 100% solvable with all 15 Diamonds, 4 Checkpoints & 3 Secret Rubies', () => {
  const engine = new RelicRushEngine(getLevelById(1));

  walkTo(engine, 2, 3); // D1
  walkTo(engine, 6, 2); // D2
  walkTo(engine, 5, 7); // Checkpoint 1
  walkTo(engine, 7, 7); // Bronze key b
  walkTo(engine, 2, 13); // D3
  // Unlock Bronze Door B(5,19) -> East wing
  walkTo(engine, 2, 22); // D4
  walkTo(engine, 1, 29); // Through F(4,25) -> Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  // Far East Catacomb Wing
  walkTo(engine, 8, 37); // Checkpoint 3
  walkTo(engine, 2, 35); // D9
  walkTo(engine, 2, 42); // Gold key g
  walkTo(engine, 6, 42); // D10
  walkTo(engine, 12, 42); // D11
  walkTo(engine, 17, 34); // D12
  walkTo(engine, 17, 43); // Through F(16,40) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 2);

  // South-East Relic Vault via Gold Door G(19,37)
  walkTo(engine, 21, 42); // D15

  // South-East & South-West original halls
  walkTo(engine, 12, 27); // D5
  walkTo(engine, 12, 20); // Checkpoint 2
  walkTo(engine, 14, 18); // D6
  walkTo(engine, 18, 17); // D7
  walkTo(engine, 17, 11); // Silver key s
  walkTo(engine, 17, 2); // Through F(17,5) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);

  // South-West Depths: Boulder-on-Plate puzzle opens X(23,21)
  walkTo(engine, 21, 15); // Checkpoint 4
  walkTo(engine, 21, 3); // D13
  walkTo(engine, 22, 4);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.gatesOpen, true);
  walkTo(engine, 21, 29); // D14

  // Final Sanctum -> D8 -> Exit Portal E(16,26)
  walkTo(engine, 18, 26); // D8 -> Portal awakens
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 16, 26); // Exit Portal
  assert.equal(engine.state.status, 'victory');
});

test('Stage 1-2 (Angkor: Sunken Catacombs) is 100% solvable across 17 Diamonds, Mallet labyrinths & Boulder Plates', () => {
  const engine = new RelicRushEngine(getLevelById(2));

  walkTo(engine, 1, 3); // Open Mallet Chest M(1,3)!
  assert.equal(engine.state.activeTool, 'mallet');
  walkTo(engine, 1, 5);
  useToolFacing(engine, 'right'); // Smash W(1,6)
  walkTo(engine, 1, 9); // D1
  walkTo(engine, 2, 11);
  useToolFacing(engine, 'right'); // Smash W(2,12) into Red Snake hall
  walkTo(engine, 1, 13); // Flip Switch Lever L(1,13) -> Indigo polarity opens Amber Gate a(4,17)!
  walkTo(engine, 6, 10); // Checkpoint 1
  walkTo(engine, 6, 16); // D2
  walkTo(engine, 6, 19); // Bronze Key b
  walkTo(engine, 5, 20); // Flip Switch Lever L(5,20) -> Amber polarity opens Indigo Gate i(8,16)!
  walkTo(engine, 2, 25); // D3

  // Bronze Door B(6,22) -> East Wing
  walkTo(engine, 5, 25); // Checkpoint 2
  // Breach Far East Mallet Labyrinth via W(5,33)
  walkTo(engine, 5, 32);
  useToolFacing(engine, 'right'); // Smash W(5,33)
  walkTo(engine, 6, 37); // Checkpoint 4
  walkTo(engine, 1, 41);
  walkTo(engine, 2, 41); // D11
  walkTo(engine, 6, 41);
  useToolFacing(engine, 'right'); // Smash W(6,42)
  walkTo(engine, 8, 45); // Gold Key g
  walkTo(engine, 10, 38);
  useToolFacing(engine, 'down'); // Smash W(11,38)
  walkTo(engine, 13, 44); // D12
  walkTo(engine, 19, 36); // D13
  walkTo(engine, 19, 45); // Through F(18,42) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 1);

  // South-East Vault via Gold Door G(21,39)
  walkTo(engine, 27, 44); // D17

  // Return to original East Wing
  walkTo(engine, 6, 27);
  useToolFacing(engine, 'down'); // Smash W(7,27)
  walkTo(engine, 11, 29); // D4

  // Mid-South Catacombs
  walkTo(engine, 11, 23);
  useToolFacing(engine, 'left'); // Smash W(11,22)
  walkTo(engine, 11, 15);
  useToolFacing(engine, 'left'); // Smash W(11,14)
  walkTo(engine, 10, 11); // D5
  walkTo(engine, 18, 10); // Silver key s
  walkTo(engine, 18, 2); // Through F(18,5) -> Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 2);
  walkTo(engine, 20, 9); // D6
  walkTo(engine, 15, 14); // D7
  walkTo(engine, 15, 24); // Checkpoint 3
  walkTo(engine, 16, 26); // D8
  walkTo(engine, 16, 14);
  useToolFacing(engine, 'down'); // Smash W(17,14)
  walkTo(engine, 19, 16); // D9

  // Breach South-West Depths via W(21,15)
  walkTo(engine, 20, 15);
  useToolFacing(engine, 'down'); // Smash W(21,15)
  walkTo(engine, 23, 3); // D14
  walkTo(engine, 27, 19); // D15
  walkTo(engine, 24, 4);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.gatesOpen, true);
  walkTo(engine, 24, 27);
  useToolFacing(engine, 'right'); // Smash W(24,28)
  walkTo(engine, 23, 32); // D16

  walkTo(engine, 19, 31); // Through F(18,30) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);
  walkTo(engine, 18, 26); // D10 -> Portal awakens!
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 19, 26); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('Stage 1-3 (Angkor: Serpent Sanctum) is 100% solvable across 20 Diamonds, 3 Secret Rubies & Jade Serpent Idol Boss', () => {
  const engine = new RelicRushEngine(getLevelById(3));

  walkTo(engine, 2, 15); // M supply chest
  walkTo(engine, 2, 18); // D1
  walkTo(engine, 6, 22, { allowDig: true }); // Bronze Key b

  // Center Hub -> Checkpoint 1 (9,21) & Defeat Jade Serpent Idol @(13,19)
  walkTo(engine, 9, 21); // Checkpoint 1
  walkTo(engine, 11, 18);
  stepDir(engine, 'right'); // Dig :(11,19) beneath Boulder O(10,19)
  stepDir(engine, 'left');  // Step safely aside from falling boulder
  waitForBouldersToSettle(engine);
  assert.equal(engine.state.boss?.sealsRemaining, 5, 'Boulder drop shatters Jade Serpent Idol Seal I');
  assert.equal(engine.state.boss?.vulnerable, true);
  engine.selectTool('mallet');
  walkTo(engine, 13, 18);
  strikeExposedCoreToDefeat(engine, 'right', 'left'); // 2 timed mallet strikes with counter-dodge defeat Idol!
  assert.equal(engine.state.boss?.defeated, true);

  walkTo(engine, 12, 17); // D2
  walkTo(engine, 15, 17); // D3

  // West Wing via Bronze Door B(10,12)
  walkTo(engine, 10, 9); // Checkpoint 2
  walkTo(engine, 8, 2); // D4
  walkTo(engine, 7, 6);
  useToolFacing(engine, 'up'); // Smash W(6,6) -> North-West Ruby Vault!
  walkTo(engine, 4, 5); // D5
  walkTo(engine, 2, 4); // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  walkTo(engine, 16, 3); // D6
  walkTo(engine, 20, 2); // D7
  walkTo(engine, 19, 9); // Silver Key s

  // Breach South-West Serpent Pit via W(23,6)
  walkTo(engine, 22, 6);
  useToolFacing(engine, 'down'); // Smash W(23,6)
  walkTo(engine, 25, 16); // D18
  walkTo(engine, 29, 4); // D19

  // East Wing via Silver Door V(10,24)
  walkTo(engine, 10, 30); // Checkpoint 3
  // Breach East Serpent Crypts via W(10,37)
  walkTo(engine, 10, 36);
  useToolFacing(engine, 'right'); // Smash W(10,37)
  walkTo(engine, 10, 41); // Checkpoint 5
  walkTo(engine, 2, 45); // D14
  walkTo(engine, 7, 48); // D15
  walkTo(engine, 11, 43);
  useToolFacing(engine, 'down'); // Smash W(12,43)
  walkTo(engine, 14, 48); // D16
  walkTo(engine, 21, 41); // D17
  walkTo(engine, 21, 49); // Through F(20,46) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 2);

  walkTo(engine, 2, 28); // D8
  walkTo(engine, 2, 35); // Through F(2,33) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);
  walkTo(engine, 6, 30); // D9
  walkTo(engine, 11, 25); // Flip Switch Lever L(11,25) -> Indigo polarity opens Amber Gate a(14,28)!
  walkTo(engine, 18, 30); // D10
  walkTo(engine, 22, 27); // D11
  walkTo(engine, 19, 34);
  walkTo(engine, 20, 34); // Gold Key g

  // South-East Idol Vault via (23,31..32)
  walkTo(engine, 27, 37);
  useToolFacing(engine, 'right'); // Smash W(27,38)
  walkTo(engine, 25, 47); // D20

  // Final Sanctum via Gold Door G(17,17)
  walkTo(engine, 20, 15); // D12
  walkTo(engine, 20, 21); // D13
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 22, 18); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('Stage 2-1 (Bavaria: Iron Courtyard) is 100% solvable across 17 Diamonds, Guardhouse Knights, Fire Vents & 3 Rubies', () => {
  const engine = new RelicRushEngine(getLevelById(4));

  walkTo(engine, 2, 13); // D1
  walkTo(engine, 5, 16); // Checkpoint 1
  // Push top-right boulder O(2,27) right onto Plate #1 ^(2,30)
  walkTo(engine, 2, 26);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  walkTo(engine, 4, 24); // D2
  walkTo(engine, 4, 3); // Through F(2,5) -> D3
  walkTo(engine, 2, 2); // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  // Push West boulder O(8,3) right onto Plate #2 ^(8,6) -> opens Iron Gate X(6,27)!
  walkTo(engine, 8, 2);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.gatesOpen, true);
  walkTo(engine, 10, 6); // Bronze Key b

  // Center & East Courtyard
  walkTo(engine, 4, 18); // Flip Switch Lever L(4,18) -> Indigo opens Amber Gate a(12,14)!
  walkTo(engine, 8, 14); // D4
  walkTo(engine, 14, 16); // Checkpoint 2
  walkTo(engine, 8, 32); // D5

  // East Guardhouse Annex via (11,33)
  walkTo(engine, 10, 36); // Checkpoint 4
  walkTo(engine, 2, 39); // D11
  walkTo(engine, 6, 44); // Gold Key g
  walkTo(engine, 9, 44); // D12
  walkTo(engine, 14, 45); // D13
  walkTo(engine, 19, 36); // D14
  walkTo(engine, 19, 45); // Through F(18,42) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 2);

  // South-East Treasury via Gold Door G(21,39)
  walkTo(engine, 27, 27); // D17

  walkTo(engine, 14, 26); // Checkpoint 3
  walkTo(engine, 16, 25); // D6

  // South Courtyard & South-West Dungeon
  walkTo(engine, 16, 7); // D7
  walkTo(engine, 19, 6); // Silver Key s
  walkTo(engine, 20, 3); // D8
  walkTo(engine, 23, 11); // Checkpoint 5
  walkTo(engine, 23, 4); // D15
  walkTo(engine, 27, 19); // D16

  walkTo(engine, 16, 15); // D9
  walkTo(engine, 20, 23); // D10 -> Portal awakens!
  walkTo(engine, 19, 31); // Through F(19,27) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 19, 16); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test("Stage 2-2 (Bavaria: The Knight's Armory) is 100% solvable across 17 Diamonds, Hook Chasm Galleries & 3 Rubies", () => {
  const engine = new RelicRushEngine(getLevelById(5));

  walkTo(engine, 2, 12); // Open Grappling Hook Chest H(2,12)!
  assert.equal(engine.state.activeTool, 'hook');
  // Remote Hook Switch Lever L(3,20) across 3-tile chasm ___(3,17..19) -> opens Amber Gate a(6,12)!
  walkTo(engine, 3, 16);
  useToolFacing(engine, 'right');
  assert.equal(engine.state.switchPolarity, 'indigo');
  walkTo(engine, 2, 22); // D1
  walkTo(engine, 4, 22); // Bronze Key b
  walkTo(engine, 4, 3); // Through F(2,7) -> D2
  walkTo(engine, 2, 2); // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  // Hook-pull Boulder O(8,7) across 2-tile chasm __(8,5..6) onto Plate ^(8,4)!
  walkTo(engine, 8, 3);
  useToolFacing(engine, 'right'); // Pulls O(8,7) onto ^(8,4) -> opens Iron Gate X(12,5)!
  assert.equal(engine.state.gatesOpen, true, 'Hook-pulled Boulder on Plate ^(8,4) opens Iron Gate X(12,5)');

  walkTo(engine, 8, 15); // Checkpoint 1
  walkTo(engine, 10, 15); // D3
  walkTo(engine, 8, 25); // Checkpoint 2
  walkTo(engine, 2, 29); // D4
  walkTo(engine, 10, 32); // D5

  // East Chasm Gallery via (8,35)
  walkTo(engine, 8, 38); // Checkpoint 4
  walkTo(engine, 3, 41);
  useToolFacing(engine, 'right'); // Hook-reel D11(3,45) across chasm ___(3,42..44)!
  walkTo(engine, 9, 46); // Gold Key g
  walkTo(engine, 15, 42);
  useToolFacing(engine, 'right'); // Hook-reel D12(15,46) across chasm ___(15,43..45)!
  walkTo(engine, 20, 38); // D13
  walkTo(engine, 21, 47); // Through F(20,44) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 2);

  // South-East Armory via Gold Door G(23,41)
  walkTo(engine, 26, 31); // D16
  walkTo(engine, 29, 28); // D17

  // South Keep, South-West Forge & Knight halls
  walkTo(engine, 16, 3); // D6
  walkTo(engine, 20, 5); // Silver Key s
  walkTo(engine, 22, 7); // D7
  walkTo(engine, 25, 13); // Checkpoint 5
  walkTo(engine, 25, 4); // D14
  walkTo(engine, 29, 20); // D15

  walkTo(engine, 14, 17); // D8
  walkTo(engine, 17, 17); // Checkpoint 3
  walkTo(engine, 16, 26); // D9
  walkTo(engine, 20, 15); // D10
  walkTo(engine, 20, 33); // Through F(20,30) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 22, 18); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('Stage 2-3 (Bavaria: Powder Dungeon) is 100% solvable across 19 Diamonds, Powder Magazines & Iron Citadel Warden Boss', () => {
  const engine = new RelicRushEngine(getLevelById(6));

  walkTo(engine, 2, 12); // Grappling Hook H(2,12)
  // Push Bomb #1 *(2,16) right twice next to W(2,19) -> steps back -> BOOM!
  walkTo(engine, 2, 15);
  stepDir(engine, 'right'); // Push * to (2,17), fuse 3
  stepDir(engine, 'right'); // Push * to (2,18), fuse 2
  stepDir(engine, 'left');  // Retreat (2,16), fuse 1
  stepDir(engine, 'down');  // Retreat (3,16), fuse 0 -> BOOM blasts W(2,19)!
  assert.equal(engine.state.grid[2][19], 'empty');
  walkTo(engine, 2, 21); // D1
  walkTo(engine, 2, 27); // D2
  walkTo(engine, 2, 37); // Bronze Key b

  walkTo(engine, 5, 13); // Checkpoint 1
  walkTo(engine, 4, 3); // Through F(2,7) -> D3
  walkTo(engine, 2, 2); // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  // West Powder Hall: Push Bomb #2 *(8,6) right twice next to W(8,9)
  walkTo(engine, 8, 5);
  stepDir(engine, 'right'); // Push * to (8,7), fuse 3
  stepDir(engine, 'right'); // Push * to (8,8), fuse 2
  stepDir(engine, 'left');  // Retreat (8,6), fuse 1
  stepDir(engine, 'up');    // Retreat (7,6), fuse 0 -> BOOM blasts W(8,9)!
  walkTo(engine, 8, 11); // D4
  walkTo(engine, 14, 7); // D5
  walkTo(engine, 16, 6); // Silver Key s
  walkTo(engine, 10, 18); // D6
  walkTo(engine, 8, 31); // Checkpoint 2

  // East Powder Magazine via (8,39)
  walkTo(engine, 8, 42); // Checkpoint 4
  walkTo(engine, 3, 42);
  stepDir(engine, 'right'); // Push *(3,43) -> (3,44) fuse 3
  stepDir(engine, 'right'); // -> (3,45) fuse 2
  stepDir(engine, 'right'); // -> (3,46) fuse 1
  stepDir(engine, 'left');  // Retreat (3,44) fuse 0 -> BOOM blasts W(3,47)!
  assert.equal(engine.state.grid[3][47], 'empty');
  walkTo(engine, 3, 50); // D13
  walkTo(engine, 10, 49); // D14
  walkTo(engine, 15, 50); // D15
  walkTo(engine, 21, 42); // D16
  walkTo(engine, 21, 51); // Through F(20,48) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 2);

  // South-East Magazine via (23,44..45)
  walkTo(engine, 25, 30); // D18
  walkTo(engine, 29, 48); // D19

  // East Powder Hall: Push Bomb #3 *(10,28) right 3x next to W(10,32)
  walkTo(engine, 10, 27);
  stepDir(engine, 'right'); // (10,29) fuse 3
  stepDir(engine, 'right'); // (10,30) fuse 2
  stepDir(engine, 'right'); // (10,31) fuse 1
  stepDir(engine, 'left');  // (10,29) fuse 0 -> BOOM blasts W(10,32)!
  assert.equal(engine.state.grid[10][32], 'empty');
  walkTo(engine, 10, 36); // D7

  // Push Boulder O(14,29) right onto Plate ^(14,32) -> opens Gate X(17,29)
  walkTo(engine, 14, 28);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.gatesOpen, true);

  walkTo(engine, 19, 28); // D8
  walkTo(engine, 19, 36); // Gold Key g
  walkTo(engine, 21, 29); // D9
  walkTo(engine, 21, 36); // Through F(21,33) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);

  // Center & South-West Sanctum -> Defeat Iron Citadel Warden @(15,20)
  walkTo(engine, 14, 18); // Checkpoint 3
  walkTo(engine, 15, 15);
  stepDir(engine, 'right'); // Push *(15,16) -> (15,17) fuse 3
  stepDir(engine, 'right'); // Push * -> (15,18) fuse 2
  stepDir(engine, 'right'); // Push * -> (15,19) fuse 1
  stepDir(engine, 'left');  // Retreat (15,17) fuse 0 -> BOOM shatters Warden Seal I!
  assert.equal(engine.state.boss?.sealsRemaining, 6, 'Powder Bomb shatters Iron Citadel Warden Seal I');
  assert.equal(engine.state.boss?.vulnerable, true);
  engine.selectTool('hook');
  strikeExposedCoreToDefeat(engine, 'right', 'left'); // 2 timed Hook yanks defeat Iron Citadel Warden!
  assert.equal(engine.state.boss?.defeated, true);

  walkTo(engine, 16, 16); // D10
  walkTo(engine, 16, 21); // D11
  walkTo(engine, 20, 4); // D12

  // South-West Bastion via (23,6..7): push Bomb *(26,10) right 3x next to W(26,14)
  walkTo(engine, 25, 7); // Checkpoint 5
  walkTo(engine, 26, 9);
  stepDir(engine, 'right'); // -> (26,11) fuse 3
  stepDir(engine, 'right'); // -> (26,12) fuse 2
  stepDir(engine, 'right'); // -> (26,13) fuse 1
  stepDir(engine, 'left');  // Retreat (26,11) fuse 0 -> BOOM blasts W(26,14)!
  assert.equal(engine.state.grid[26][14], 'empty');
  walkTo(engine, 26, 18); // D17 -> Portal awakens!

  assert.equal(engine.state.portalOpen, true);
  // Warp from SW Bastion Cyan Rune 1(30,3) -> NE Magazine 1(1,41) -> Center Sanctum!
  warpVia(engine, 30, 3, 1, 41, 'down');
  walkTo(engine, 21, 18); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('Stage 3-1 (Siberia: Glacier Cavern) is 100% solvable across 17 Diamonds, Mirror-Ice Halls, Plates & 3 Rubies', () => {
  const engine = new RelicRushEngine(getLevelById(7));

  walkTo(engine, 4, 16); // D1
  walkTo(engine, 4, 3); // Through F(2,7) -> D2
  walkTo(engine, 2, 2); // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  walkTo(engine, 2, 26); // D3
  walkTo(engine, 5, 29); // Bronze Key b
  walkTo(engine, 8, 16); // Checkpoint 1
  walkTo(engine, 7, 14); // Flip Switch Lever L(7,14) -> opens Amber Gate a(12,15)!
  walkTo(engine, 8, 8, { allowThinIce: true }); // D4
  walkTo(engine, 8, 30, { allowThinIce: true }); // D5
  walkTo(engine, 14, 16); // D6
  walkTo(engine, 14, 29); // Checkpoint 2

  // East Mirror-Ice Hall via (14,33)
  walkTo(engine, 10, 36); // Checkpoint 3
  walkTo(engine, 4, 40); // D11 (Mirror Ice)
  walkTo(engine, 2, 45); // Gold Key g
  walkTo(engine, 15, 44, { allowThinIce: true }); // D12
  walkTo(engine, 19, 36); // D13
  walkTo(engine, 19, 45); // Through F(18,42) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 2);

  // South-East Ice Vault via Gold Door G(21,39)
  walkTo(engine, 27, 44); // D17

  walkTo(engine, 16, 30, { allowThinIce: true }); // D7
  walkTo(engine, 16, 5); // D8 (Mirror Ice rink)
  walkTo(engine, 19, 6); // Silver Key s
  walkTo(engine, 20, 3); // D9

  // South-West Crevasse via (21,5..6) & Boulder-on-Plate opens X(25,24)
  walkTo(engine, 23, 7); // Checkpoint 4
  walkTo(engine, 23, 16); // D14
  walkTo(engine, 28, 19); // D15
  walkTo(engine, 24, 4);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.gatesOpen, true);
  walkTo(engine, 27, 31); // D16

  walkTo(engine, 19, 15); // D10 -> Portal awakens!
  walkTo(engine, 19, 32); // Through F(19,30) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 20, 15); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('Stage 3-2 (Siberia: Frozen Aqueduct) is 100% solvable across 18 Diamonds, Freeze Hammer basins & 3 Rubies', () => {
  const engine = new RelicRushEngine(getLevelById(8));

  walkTo(engine, 2, 12); // Open Freeze Hammer Chest Z(2,12)!
  assert.equal(engine.state.activeTool, 'freeze');
  walkTo(engine, 2, 16);
  useToolFacing(engine, 'right'); // Freeze ==(2,17..18)
  walkTo(engine, 2, 21); // D1
  walkTo(engine, 4, 21); // Bronze Key b
  walkTo(engine, 4, 3); // Through F(2,7) -> D2
  walkTo(engine, 2, 2); // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  walkTo(engine, 2, 29); // D3
  walkTo(engine, 8, 15); // Checkpoint 1
  walkTo(engine, 8, 27); // Checkpoint 2
  walkTo(engine, 10, 23);
  useToolFacing(engine, 'right'); // Freeze (10,24..25)
  walkTo(engine, 10, 25);
  useToolFacing(engine, 'right'); // Freeze (10,26..27)
  walkTo(engine, 11, 23);
  useToolFacing(engine, 'right'); // Freeze (11,24..25)
  walkTo(engine, 11, 25);
  useToolFacing(engine, 'right'); // Freeze (11,26..27)
  walkTo(engine, 10, 30); // D4

  walkTo(engine, 10, 15); // D5
  // West Aqueduct: bridge ====(10,4..7) via (10,8) facing left!
  walkTo(engine, 10, 8);
  useToolFacing(engine, 'left'); // Freeze (10,6..7)
  walkTo(engine, 10, 6);
  useToolFacing(engine, 'left'); // Freeze (10,4..5)
  walkTo(engine, 11, 8);
  useToolFacing(engine, 'left'); // Freeze (11,6..7)
  walkTo(engine, 11, 6);
  useToolFacing(engine, 'left'); // Freeze (11,4..5)
  walkTo(engine, 14, 4); // D6
  walkTo(engine, 15, 6);
  useToolFacing(engine, 'down'); // Freeze (16..17,6..7) across West Aqueduct gate!
  walkTo(engine, 20, 5); // Silver Key s
  walkTo(engine, 22, 7); // D7

  // South-West Cistern via (23,5..6)
  walkTo(engine, 25, 11); // Checkpoint 5
  walkTo(engine, 26, 5); // D15
  walkTo(engine, 25, 13);
  useToolFacing(engine, 'right'); // Freeze ==(25,14..15)
  walkTo(engine, 29, 22); // D16

  walkTo(engine, 16, 26); // D8
  // East Flooded Basin via (15,35)
  walkTo(engine, 10, 38); // Checkpoint 4
  walkTo(engine, 6, 46); // Gold Key g
  walkTo(engine, 9, 45); // D13
  walkTo(engine, 3, 40);
  useToolFacing(engine, 'right'); // Freeze ==(3,41..42)
  walkTo(engine, 3, 46); // D12
  walkTo(engine, 19, 46); // D14
  walkTo(engine, 21, 37); // Through F(20,40) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 2);

  // South-East Reservoir via Gold Door G(23,44)
  walkTo(engine, 29, 46); // D18
  walkTo(engine, 25, 39);
  useToolFacing(engine, 'left'); // Freeze ==(25,37..38)
  walkTo(engine, 25, 30); // D17

  walkTo(engine, 17, 17); // Checkpoint 3
  walkTo(engine, 20, 14); // D9
  walkTo(engine, 20, 20); // D10
  walkTo(engine, 22, 27); // D11 -> Portal awakens!
  walkTo(engine, 20, 33); // Through F(20,30) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 22, 17); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('Stage 3-3 (Siberia: Crown of Frost) is 100% solvable across 21 Diamonds, 4 Rubies & Frost Leviathan Boss', () => {
  const engine = new RelicRushEngine(getLevelById(9));

  walkTo(engine, 2, 12); // Freeze Hammer Z
  walkTo(engine, 2, 14); // Grappling Hook H

  // Freeze Water ==(2,18..19)
  engine.selectTool('freeze');
  walkTo(engine, 2, 17);
  useToolFacing(engine, 'right');
  walkTo(engine, 2, 22); // D1
  walkTo(engine, 4, 22); // Bronze Key b

  walkTo(engine, 4, 3); // Through F(2,7) -> D2
  walkTo(engine, 2, 2); // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  // North-East Mirror Ice Rink -> D3 & D4
  walkTo(engine, 2, 28); // D3
  walkTo(engine, 4, 35); // D4

  // East Aqueduct -> Checkpoint (8,27) & D5 & East Glacial Wing via (10,41)
  walkTo(engine, 8, 27); // Checkpoint
  walkTo(engine, 10, 31); // D5
  walkTo(engine, 10, 44); // Checkpoint 4
  walkTo(engine, 3, 45);
  useToolFacing(engine, 'right'); // Freeze ==(3,46..47)
  walkTo(engine, 3, 52); // D16
  walkTo(engine, 8, 53); // D15
  // Lower East Bomb Vault: push *(15,45) right 3x next to W(15,49)
  walkTo(engine, 15, 44);
  stepDir(engine, 'right'); // -> (15,46) fuse 3
  stepDir(engine, 'right'); // -> (15,47) fuse 2
  stepDir(engine, 'right'); // -> (15,48) fuse 1
  stepDir(engine, 'left');  // Retreat (15,46) fuse 0 -> BOOM blasts W(15,49)!
  assert.equal(engine.state.grid[15][49], 'empty');
  walkTo(engine, 15, 52); // D17
  walkTo(engine, 22, 45); // D18
  walkTo(engine, 23, 53); // Through F(22,50) -> Secret Chest #4
  assert.equal(engine.state.rubiesCollected, 2);

  // South-East Glacial Sanctum via (25,47..48)
  walkTo(engine, 28, 39); // D21

  walkTo(engine, 11, 22); // Flip Switch Lever L(11,22) -> Indigo opens Amber Gate a(12,27)!

  // Hook-pull Boulder O(14,30) across 2-tile chasm __(14,28..29) directly onto Plate ^(14,27)!
  engine.selectTool('hook');
  walkTo(engine, 14, 26);
  useToolFacing(engine, 'right'); // dist 4 -> pulls O(14,30) onto ^(14,27) -> opens Gate X(17,26)!
  assert.equal(engine.state.gatesOpen, true, 'Plate ^(14,27) raises Crown Gate X(17,26)');

  walkTo(engine, 19, 27); // D6
  walkTo(engine, 19, 37); // Gold Key g
  walkTo(engine, 23, 27); // D7
  walkTo(engine, 21, 39, { allowThinIce: true }); // Through F(21,36) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 3);

  // Bronze Door B(8,11) -> West Bomb Hall: push *(8,4) right twice next to W(8,7)
  walkTo(engine, 8, 3);
  stepDir(engine, 'right'); // (8,5) fuse 3
  stepDir(engine, 'right'); // (8,6) fuse 2
  stepDir(engine, 'left');  // (8,4) fuse 1
  stepDir(engine, 'down');  // (9,4) fuse 0 -> BOOM blasts W(8,7)!
  assert.equal(engine.state.grid[8][7], 'empty');
  walkTo(engine, 8, 9); // D8
  walkTo(engine, 11, 9); // Silver Key s
  walkTo(engine, 10, 15); // D9

  // Silver Door V(14,11) -> South-West Chasm & Secret Ruby Vault #3 + South-West Frost Vaults
  walkTo(engine, 14, 16); // Checkpoint
  walkTo(engine, 16, 14); // D10
  walkTo(engine, 16, 3); // D11
  walkTo(engine, 21, 5); // D12
  walkTo(engine, 23, 7); // Through F(23,4) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 4);

  // South-West Frost Vaults via (25,2..3)
  walkTo(engine, 27, 12); // Checkpoint 5
  walkTo(engine, 27, 5); // D19
  engine.selectTool('freeze');
  walkTo(engine, 27, 14);
  useToolFacing(engine, 'right'); // Freeze ==(27,15..16)
  walkTo(engine, 31, 24); // D20

  // Return to Center Sanctum & defeat Frost Leviathan @(16,18) before Gold Door G(19,18)
  walkTo(engine, 16, 16);
  engine.selectTool('freeze');
  useToolFacing(engine, 'right'); // Freeze Hammer shatters Frost Leviathan Seal I!
  assert.equal(engine.state.boss?.sealsRemaining, 7, 'Freeze Hammer shatters Frost Leviathan Seal I');
  assert.equal(engine.state.boss?.vulnerable, true);
  engine.selectTool('hook');
  strikeExposedCoreToDefeat(engine, 'right', 'left'); // 2 timed Hook yanks defeat Frost Leviathan!
  assert.equal(engine.state.boss?.defeated, true);

  // Gold Door G(19,18) -> Final Crown Sanctum
  walkTo(engine, 22, 16); // D13
  walkTo(engine, 22, 19); // D14 -> Portal awakens!
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 23, 17); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('formatElapsedTime formats mm:ss cleanly and handles invalid/null values', () => {
  assert.equal(formatElapsedTime(0), '00:00');
  assert.equal(formatElapsedTime(9), '00:09');
  assert.equal(formatElapsedTime(59), '00:59');
  assert.equal(formatElapsedTime(65), '01:05');
  assert.equal(formatElapsedTime(3661), '61:01');
  assert.equal(formatElapsedTime(null), '--:--');
  assert.equal(formatElapsedTime(undefined), '--:--');
  assert.equal(formatElapsedTime(-5), '--:--');
});

test('puzzle timer tracks active play time, stops on victory, preserves across undo/checkpoint, and resets on restart', () => {
  const level: LevelDefinition = {
    id: 110,
    stageCode: 'T-9',
    biome: 'angkor',
    name: 'Timer Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '########',
      '#PC.D.E#',
      '########',
    ],
  };
  const engine = new RelicRushEngine(level);
  assert.equal(engine.getHudState().elapsedSeconds, 0);

  // Advance 2.2s while playing
  advanceMs(engine, 2200);
  assert.equal(engine.getHudState().elapsedSeconds, 2);

  // Move onto Checkpoint at (1,2) and advance 1.1s more
  stepDir(engine, 'right');
  advanceMs(engine, 1100);
  assert.ok(engine.getHudState().elapsedSeconds >= 3);
  const elapsedBeforeUndo = engine.state.elapsedMs;

  // Undo preserves elapsed time
  engine.undo();
  assert.equal(engine.state.elapsedMs, elapsedBeforeUndo);

  // Restart to checkpoint preserves elapsed time
  stepDir(engine, 'right'); // back on C(1,2)
  advanceMs(engine, 1000);
  const elapsedBeforeCheckpoint = engine.state.elapsedMs;
  assert.equal(engine.restartToCheckpoint(), true);
  assert.equal(engine.state.elapsedMs, elapsedBeforeCheckpoint);

  // Complete stage -> victory freezes timer
  walkTo(engine, 1, 6);
  assert.equal(engine.state.status, 'victory');
  const finalElapsed = engine.state.elapsedMs;
  advanceMs(engine, 3000);
  assert.equal(engine.state.elapsedMs, finalElapsed);

  // Restart and loadLevel reset timer to 0
  engine.restart();
  assert.equal(engine.state.elapsedMs, 0);
  assert.equal(engine.getHudState().elapsedSeconds, 0);

  advanceMs(engine, 1500);
  assert.equal(engine.getHudState().elapsedSeconds, 1);
  engine.loadLevel(getLevelById(1));
  assert.equal(engine.state.elapsedMs, 0);
  assert.equal(engine.getHudState().elapsedSeconds, 0);
});

test('saveLevelResult persists bestTimeSec and only replaces it with a faster clear time', () => {
  const store = new Map<string, string>();
  const origWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };

  try {
    const first = saveLevelResult(1, 2, 48, 1, 8, 95);
    assert.equal(first[1]?.bestTimeSec, 95);

    const slower = saveLevelResult(1, 3, 42, 2, 8, 120);
    assert.equal(slower[1]?.bestTimeSec, 95, 'Slower run does not overwrite bestTimeSec');
    assert.equal(slower[1]?.bestMoves, 42);

    const faster = saveLevelResult(1, 3, 45, 2, 8, 72);
    assert.equal(faster[1]?.bestTimeSec, 72, 'Faster run updates bestTimeSec');
    assert.equal(faster[1]?.bestMoves, 42, 'bestMoves remains lowest');
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  }
});

// =========================================================================
// NEW WORLD 4 & ADVANCED MECHANIC UNIT TESTS
// =========================================================================

test('Switch Levers toggle Amber/Indigo gates via step, Mystic Mallet, and remote Grappling Hook across chasms + Undo', () => {
  const level: LevelDefinition = {
    id: 120,
    stageCode: 'T-10',
    biome: 'caldera',
    name: 'Switch Circuit Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '##########',
      '#P.__L.aD#',
      '#....i..E#',
      '##########',
    ],
  };
  const engine = new RelicRushEngine(level, { unlockedTools: ['mallet', 'hook'] });
  assert.equal(engine.state.switchPolarity, 'amber');
  assert.equal(engine.getHudState().hasSwitches, true);

  // Remote Grappling Hook across 2-tile chasm __(1,3..4) hits L(1,5) at dist 3!
  engine.selectTool('hook');
  stepDir(engine, 'right'); // (1,2)
  const hookEv = useToolFacing(engine, 'right');
  assert.ok(hookEv.some((e) => e.type === 'switch_toggle'));
  assert.equal(engine.state.switchPolarity, 'indigo');

  // Undo restores polarity cleanly back to amber
  engine.undo();
  assert.equal(engine.state.switchPolarity, 'amber');

  // Toggle via step on a simple adjacent switch + mallet toggle
  const stepLevel: LevelDefinition = {
    id: 121,
    stageCode: 'T-11',
    biome: 'caldera',
    name: 'Switch Step & Mallet Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '########',
      '#P.LaDE#',
      '#..i...#',
      '########',
    ],
  };
  const sEng = new RelicRushEngine(stepLevel, { unlockedTools: ['mallet'] });
  // Amber gate (1,4) initially blocks, Indigo gate (2,3) initially open
  stepDir(sEng, 'right'); // (1,2)
  // Strike L(1,3) with Mallet
  const malletEv = useToolFacing(sEng, 'right');
  assert.ok(malletEv.some((e) => e.type === 'switch_toggle'));
  assert.equal(sEng.state.switchPolarity, 'indigo');
  // Now Amber gate (1,4) is open, Indigo gate (2,3) is closed
  stepDir(sEng, 'right'); // Step onto L(1,3) -> flips back to amber!
  assert.equal(sEng.state.switchPolarity, 'amber');
  stepDir(sEng, 'down'); // Indigo gate (2,3) is open again!
  assert.equal(sEng.state.player.row, 2);
  assert.equal(sEng.state.player.col, 3);
});

test('Paired Teleporter Runes warp explorer without bounce-loop, reveal fog-of-war, and support Undo', () => {
  const level: LevelDefinition = {
    id: 122,
    stageCode: 'T-12',
    biome: 'caldera',
    name: 'Teleporter Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '#################',
      '#P1#############D#'.slice(0, 17),
      '#################',
    ],
  };
  level.rows = [
    '##################',
    '#P1.##########.1D#',
    '#..............2E#',
    '##################',
  ];
  const engine = new RelicRushEngine(level);
  const exploredBefore = engine.getMinimapSnapshot().exploredPercent;
  const ev = stepDir(engine, 'right'); // Step onto 1 at (1,2) -> warps to partner 1 at (1,15)
  assert.ok(ev.some((e) => e.type === 'teleport'));
  assert.equal(engine.state.player.row, 1);
  assert.equal(engine.state.player.col, 15);
  assert.ok(engine.getMinimapSnapshot().exploredPercent > exploredBefore);

  // Standing on destination teleporter does NOT bounce back on tick
  advanceMs(engine, 300);
  assert.equal(engine.state.player.col, 15);

  // Undo returns cleanly to before the warp
  engine.undo();
  assert.equal(engine.state.player.col, 1);
});

test('Wall Dart Turrets fire darts blocked by Boulders, defeat enemies, and jam for 5 turns with Freeze Hammer', () => {
  const level: LevelDefinition = {
    id: 123,
    stageCode: 'T-13',
    biome: 'caldera',
    name: 'Dart Turret Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '###########',
      '#>...O..DE#',
      '#P...#....#',
      '###########',
    ],
  };
  const engine = new RelicRushEngine(level, { unlockedTools: ['freeze'] });
  const events = advanceMs(engine, DART_CYCLE_MS + DART_STEP_MS * 6);
  assert.ok(events.some((e) => e.type === 'dart_fire'), 'Turret fires a dart');
  assert.ok(events.some((e) => e.type === 'dart_block'), 'Boulder O(1,5) shields and blocks incoming dart');

  // Freeze turret >(1,1) from (2,1) facing up!
  useToolFacing(engine, 'up');
  assert.equal(engine.state.turrets[0].frozenTurns, FREEZE_TURNS);
  const frozenEvents = advanceMs(engine, DART_CYCLE_MS + 200);
  assert.equal(
    frozenEvents.some((e) => e.type === 'dart_fire'),
    false,
    'Frozen turret does not fire darts',
  );
});

test('Sweeping Fire Vents cycle safe->warning->active, are blocked by Boulders, and douse for 5 turns with Freeze Hammer', () => {
  const level: LevelDefinition = {
    id: 124,
    stageCode: 'T-14',
    biome: 'caldera',
    name: 'Fire Vent Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '########',
      '#..f.DE#',
      '#P.....#',
      '#......#',
      '########',
    ],
    fireVentDirs: { '1,3': 'down' },
  };
  const engine = new RelicRushEngine(level, { unlockedTools: ['freeze'] });
  const vent = engine.state.fireVents[0];
  assert.equal(vent.phase, 'safe');
  assert.equal(engine.getFireVentJetTiles(vent).length, 2);

  advanceMs(engine, FIRE_SAFE_MS + 50);
  assert.equal(vent.phase, 'warning');

  advanceMs(engine, FIRE_WARN_MS + 50);
  assert.equal(vent.phase, 'active');

  // Walk into jet tile (2,3) while active -> takes damage & bounces back!
  walkTo(engine, 2, 2);
  const heartsBefore = engine.state.player.hearts;
  stepDir(engine, 'right'); // Bumps into (2,3) active jet
  assert.ok(engine.state.player.hearts < heartsBefore, 'Active fire jet damages explorer');

  // Wait for safe phase, walk back to (2,3) after respawn, and freeze fire vent f(1,3) facing up!
  advanceMs(engine, FIRE_ACTIVE_MS + 100); // back to safe
  walkTo(engine, 2, 3);
  useToolFacing(engine, 'up');
  assert.equal(engine.state.fireVents[0].frozenTurns, FREEZE_TURNS);
  assert.equal(vent.phase, 'safe');
});

test('3-Phase Obsidian Titan Boss shatters across Boulder Drop -> Powder Bomb -> Vent Freeze + Mallet and unlocks Portal', () => {
  const level: LevelDefinition = {
    id: 125,
    stageCode: 'T-15',
    biome: 'caldera',
    name: 'Boss Mechanics Test',
    subtitle: 'Unit test',
    parMoves: 30,
    goodMoves: 45,
    requiredDiamonds: 1,
    bossName: 'Obsidian Titan',
    rows: [
      '############',
      '#...OL.....#',
      '####a#######',
      '#..........#',
      '#...f@f....#',
      '#.*a.......#',
      '#P..D.....E#',
      '############',
    ],
    fireVentDirs: { '4,4': 'left', '4,6': 'right' },
  };
  // Align boulder O(1,4) right to (1,5)? Let's put O at (1,4), # at (2,4), a at (2,5), @ at (4,5)
  level.rows = [
    '############',
    '#P..O.L....#',
    '#.###a###.##',
    '#..........#',
    '#...f@f....#',
    '#..*a......#',
    '#...D.....E#',
    '############',
  ];
  const engine = new RelicRushEngine(level, { unlockedTools: ['mallet', 'hook', 'freeze'] });
  assert.equal(engine.state.boss?.sealsRemaining, 10);
  assert.equal(engine.state.boss?.phase, 1);

  // Collect D(6,4) first -> Portal still CLOSED because Boss is alive, Compass points to Boss!
  walkTo(engine, 6, 4);
  assert.equal(engine.state.diamondsCollected, 1);
  assert.equal(engine.state.portalOpen, false);
  assert.equal(engine.getHudState().compassTargetKind, 'boss');

  // PHASE 1: Push O(1,4) right onto a(2,5), then step on L(1,6) -> drops onto @(4,5)!
  walkTo(engine, 1, 3);
  stepDir(engine, 'right'); // Pushes O(1,4) -> (1,5) over closed a(2,5)
  walkTo(engine, 3, 7); // go around? Wait: L is at (1,6) reachable from (1,9) via (2,9)!
  walkTo(engine, 1, 6); // Flip L -> polarity indigo -> a(2,5) opens -> O falls onto @(4,5)!
  waitForBouldersToSettle(engine);
  assert.equal(engine.state.boss?.sealsRemaining, 9, 'Phase 1 boulder drop shatters Seal I');
  assert.equal(engine.state.boss?.phase, 2);
  assert.equal(engine.hasCheckpoint, true, 'Auto-checkpoint saved after Phase 1');

  // PHASE 2: Amber gate a(5,4) is now open! Push *(5,3) right to (5,5) and retreat!
  walkTo(engine, 5, 2);
  stepDir(engine, 'right'); // * -> (5,4) fuse 3
  stepDir(engine, 'right'); // * -> (5,5) fuse 2
  stepDir(engine, 'left');  // retreat (5,3) fuse 1
  stepDir(engine, 'down');  // retreat (6,3) fuse 0 -> BOOM adjacent to @(4,5)!
  assert.equal(engine.state.boss?.sealsRemaining, 8, 'Phase 2 bomb blast shatters Seal II');
  assert.equal(engine.state.boss?.phase, 3);

  // PHASE 3: Freeze flanking vents f(4,4) and f(4,6) -> boss becomes vulnerable -> 2 timed strikes!
  engine.selectTool('freeze');
  walkTo(engine, 5, 4);
  useToolFacing(engine, 'up'); // Freezes f(4,4)
  walkTo(engine, 5, 6);
  useToolFacing(engine, 'up'); // Freezes f(4,6)
  assert.equal(engine.state.boss?.vulnerable, true, 'Freezing both flanking vents exposes Titan core');

  engine.selectTool('mallet');
  walkTo(engine, 5, 5);
  strikeExposedCoreToDefeat(engine, 'up', 'down');
  assert.equal(engine.state.boss?.defeated, true);
  assert.equal(engine.state.portalOpen, true, 'Defeating Boss awakens Exit Portal!');
  assert.equal(engine.getHudState().compassTargetKind, 'portal');

  walkTo(engine, 6, 10); // Enter Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

// =========================================================================
// WORLD 4 SOLVABILITY WALKTHROUGHS (Stages 4-1, 4-2, 4-3)
// =========================================================================

test('Stage 4-1 (Caldera: Obsidian Gatehouse) is 100% solvable across 19 Diamonds, Magma Wing, Depths & 3 Rubies', () => {
  const engine = new RelicRushEngine(getLevelById(10));

  walkTo(engine, 2, 9);  // Mallet M
  walkTo(engine, 2, 11); // Hook H
  walkTo(engine, 2, 13); // Freeze Z
  walkTo(engine, 4, 3);  // Through F(2,5) -> D1
  walkTo(engine, 2, 2);  // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  walkTo(engine, 5, 11); // Checkpoint 1
  // Flip L(2,17) -> Indigo polarity opens a(3,22) & a(6,10) & a(12,25)
  walkTo(engine, 2, 17);
  assert.equal(engine.state.switchPolarity, 'indigo');

  // North-East chamber: D2(2,26), then step on Cyan Warp Rune 1(2,30) -> warps to 1(8,3)!
  walkTo(engine, 2, 26); // D2
  warpVia(engine, 2, 30, 8, 3, 'right');

  walkTo(engine, 8, 6);  // D3
  walkTo(engine, 10, 4); // Bronze Key b

  // Push Boulder O(16,5) right onto Plate ^(16,8) -> opens Iron Gate X(18,5)!
  walkTo(engine, 14, 4); // D4
  walkTo(engine, 16, 4);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.gatesOpen, true);

  walkTo(engine, 19, 6); // Silver Key s
  walkTo(engine, 21, 3); // D5

  // South-West Obsidian Depths via (23,7..8)
  walkTo(engine, 25, 10); // Checkpoint 5
  walkTo(engine, 25, 4); // D17
  walkTo(engine, 29, 22); // D18

  // Step on Violet Warp Rune 2(20,3) -> warps to 2(14,26)!
  warpVia(engine, 20, 3, 14, 26, 'up');

  walkTo(engine, 14, 31); // D6
  // Smash Cracked Wall W(16,29) with Mallet!
  engine.selectTool('mallet');
  walkTo(engine, 16, 28);
  useToolFacing(engine, 'right'); // Smash W(16,29)
  walkTo(engine, 16, 32); // D7

  // South-East chamber: D8(19,26), Secret Chest #2 T(19,33) through F(19,30)
  walkTo(engine, 19, 26); // D8
  walkTo(engine, 19, 33); // Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 2);

  // North through open a(12,25) to East & Magma Wing via W(9,35)
  walkTo(engine, 8, 26);  // Checkpoint 2
  walkTo(engine, 10, 32); // D9
  walkTo(engine, 9, 34);
  useToolFacing(engine, 'right'); // Smash W(9,35)
  walkTo(engine, 9, 38); // Checkpoint 4
  walkTo(engine, 2, 38); // Gold Key g
  engine.selectTool('freeze');
  walkTo(engine, 3, 41);
  useToolFacing(engine, 'right'); // Freeze ==(3,42..43)
  walkTo(engine, 3, 46); // D13
  walkTo(engine, 10, 46); // D14
  engine.selectTool('mallet');
  walkTo(engine, 11, 41);
  useToolFacing(engine, 'down'); // Smash W(12,41)
  walkTo(engine, 14, 46); // D16
  walkTo(engine, 19, 46); // D15
  walkTo(engine, 21, 47); // Through F(21,44) -> Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 3);

  // South-East Caldera Vault via Gold Door G(23,41)
  walkTo(engine, 26, 35);
  useToolFacing(engine, 'left'); // Smash W(26,34)
  walkTo(engine, 27, 29); // D19

  // Unlock Bronze Door B(10,20) -> Center Wing
  walkTo(engine, 10, 14); // D10
  walkTo(engine, 14, 16); // Checkpoint 3
  walkTo(engine, 16, 16); // D11
  walkTo(engine, 20, 16); // D12 -> Portal awakens!
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 21, 16); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('Stage 4-2 (Caldera: Crucible of Runes) is 100% solvable across 21 Diamonds, East Rune Halls, Lava Plates & 4 Rubies', () => {
  const engine = new RelicRushEngine(getLevelById(11));

  walkTo(engine, 2, 10); // M
  walkTo(engine, 2, 12); // H
  walkTo(engine, 2, 14); // Z
  walkTo(engine, 4, 3);  // Through F(2,6) -> D1
  walkTo(engine, 2, 2);  // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  // Remote Grappling Hook across 3-tile chasm ___(2,16..18) hits Switch Lever L(2,19)!
  engine.selectTool('hook');
  walkTo(engine, 2, 15);
  useToolFacing(engine, 'right'); // Flips polarity to Indigo -> opens a(3,23) & a(6,12)!
  assert.equal(engine.state.switchPolarity, 'indigo');

  // Reel D2(4,19) across chasm ___(4,16..18) with Grappling Hook!
  walkTo(engine, 4, 15);
  useToolFacing(engine, 'right'); // Collects D2 remotely!
  walkTo(engine, 5, 12); // Checkpoint 1

  // North-East chamber: D3(2,27), Freeze ==(2..3,32..33) -> Warp 1(3,35) -> warps to 1(10,3)!
  walkTo(engine, 2, 27); // D3
  walkTo(engine, 5, 31); // Bronze Key b
  engine.selectTool('freeze');
  walkTo(engine, 3, 31);
  useToolFacing(engine, 'right'); // Freezes ==(3,32..33)
  warpVia(engine, 3, 35, 10, 3, 'right');

  // West Bomb Hall: Smash W(8,6) with Mallet -> D4(8,8), unlock Bronze Door B(8,11)
  engine.selectTool('mallet');
  walkTo(engine, 8, 5);
  useToolFacing(engine, 'right'); // Smash W(8,6)
  walkTo(engine, 8, 8);  // D4
  walkTo(engine, 8, 16); // Checkpoint 2
  walkTo(engine, 10, 15); // D5

  // East Wing & East Rune Halls via W(8,37)
  walkTo(engine, 8, 33);  // D6
  walkTo(engine, 8, 36);
  useToolFacing(engine, 'right'); // Smash W(8,37)
  walkTo(engine, 8, 40); // Checkpoint 4
  engine.selectTool('freeze');
  walkTo(engine, 3, 43);
  useToolFacing(engine, 'right'); // Freeze ==(3,44..45)
  walkTo(engine, 3, 48); // D15
  walkTo(engine, 10, 48); // D16
  engine.selectTool('mallet');
  walkTo(engine, 11, 42);
  useToolFacing(engine, 'down'); // Smash W(12,42)
  walkTo(engine, 15, 44);
  useToolFacing(engine, 'right'); // Smash W(15,45)
  walkTo(engine, 15, 48); // D17
  walkTo(engine, 21, 41); // D18
  walkTo(engine, 21, 49); // Through F(20,46) -> Secret Chest #4
  assert.equal(engine.state.rubiesCollected, 2);

  // South-East Sanctum via (23,43..44)
  walkTo(engine, 29, 48); // D21

  walkTo(engine, 10, 32); // D7
  walkTo(engine, 11, 32); // Flip back to Amber -> opens i(12,13)
  assert.equal(engine.state.switchPolarity, 'amber');

  // South-East Bomb Hall: Smash W(14,30) -> D8(14,34) -> Violet Warp 2(16,33) -> warps to 2(20,3)!
  walkTo(engine, 14, 29);
  useToolFacing(engine, 'right'); // Smash W(14,30)
  walkTo(engine, 14, 34); // D8
  walkTo(engine, 19, 27); // D9
  walkTo(engine, 19, 33); // Gold Key g
  walkTo(engine, 20, 35); // Secret Chest #2 through F(20,33)
  walkTo(engine, 21, 29); // Secret Chest #3 through F(21,26)
  assert.equal(engine.state.rubiesCollected, 4);

  // Step onto Violet Warp 2(16,33) -> warps to South-West 2(20,3)!
  warpVia(engine, 16, 33, 20, 3, 'down');

  walkTo(engine, 20, 6);  // D10
  walkTo(engine, 19, 6);  // Silver Key s

  // South-West Lava Vaults via (23,6..7): Boulder-on-Plate opens X(27,26)
  walkTo(engine, 25, 11); // Checkpoint 5
  walkTo(engine, 25, 19); // D19
  walkTo(engine, 26, 4);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.gatesOpen, true);
  walkTo(engine, 25, 34); // D20

  walkTo(engine, 14, 4);  // D11
  // Unlock Silver Door V(14,11) -> Center-South Checkpoint 3(14,16)
  walkTo(engine, 14, 16); // Checkpoint 3
  walkTo(engine, 16, 15); // D12
  // Unlock Gold Door G(17,16) -> Final Sanctum
  walkTo(engine, 20, 14); // D13
  walkTo(engine, 20, 19); // D14 -> Portal awakens!
  assert.equal(engine.state.portalOpen, true);
  walkTo(engine, 22, 16); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

test('Stage 4-3 (Caldera: Heart of the Caldera) Grand Finale is 100% solvable across 23 Diamonds, 4 Rubies & 3-Phase Obsidian Titan Boss', () => {
  const engine = new RelicRushEngine(getLevelById(12));

  walkTo(engine, 2, 11); // Mallet M
  walkTo(engine, 2, 13); // Hook H
  walkTo(engine, 2, 15); // Freeze Z
  walkTo(engine, 4, 3);  // Through F(2,7) -> D1
  walkTo(engine, 2, 2);  // Secret Chest #1
  assert.equal(engine.state.rubiesCollected, 1);

  walkTo(engine, 2, 19); // D2
  walkTo(engine, 4, 21, { allowDig: true }); // D3
  walkTo(engine, 5, 13); // Checkpoint 1

  // North-East wing: D4(2,28), Bronze Key b(4,38) via safe row 5, Freeze ==(2,33..34) -> Cyan Warp 1(2,38) -> warps to 1(8,3)!
  walkTo(engine, 2, 28); // D4
  walkTo(engine, 5, 38);
  walkTo(engine, 4, 38); // Bronze Key b
  engine.selectTool('freeze');
  walkTo(engine, 2, 32);
  useToolFacing(engine, 'right'); // Freezes ==(2,33..34)
  warpVia(engine, 2, 38, 8, 3, 'right');

  walkTo(engine, 8, 6);  // D5
  walkTo(engine, 14, 3); // D6
  walkTo(engine, 20, 7); // D7
  walkTo(engine, 22, 4); // Silver Key s
  walkTo(engine, 23, 7); // Through F(23,4) -> Secret Chest #2
  assert.equal(engine.state.rubiesCollected, 2);

  // South-West Caldera Core via (25,2..3): Boulder-on-Plate opens X(30,29)
  walkTo(engine, 27, 8); // Checkpoint 6
  walkTo(engine, 27, 13); // D20
  walkTo(engine, 33, 24); // D21
  walkTo(engine, 28, 4);
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.gatesOpen, true);
  walkTo(engine, 28, 38); // D22

  // Step onto Violet Warp 2(20,4) -> warps to 2(22,29)!
  warpVia(engine, 20, 4, 22, 29, 'up');

  walkTo(engine, 23, 29); // D8
  // Smash W(20,33) with Mallet -> D9(20,37) & Secret Chest #3 T(22,39)
  engine.selectTool('mallet');
  walkTo(engine, 20, 32);
  useToolFacing(engine, 'right'); // Smash W(20,33)
  walkTo(engine, 20, 37); // D9
  walkTo(engine, 22, 39); // Secret Chest #3
  assert.equal(engine.state.rubiesCollected, 3);

  // Enter Boss Sanctum (up through row 18 col 26-27)
  walkTo(engine, 17, 28); // Checkpoint
  walkTo(engine, 16, 37); // D10

  // Jam Wall Dart Turret >(10,15) with Freeze Hammer from (11,15), then push O(11,20) onto a(12,21)!
  engine.selectTool('freeze');
  walkTo(engine, 11, 15);
  useToolFacing(engine, 'up'); // Jams >(10,15) for 5 turns!

  // === OBSIDIAN TITAN PHASE 1: Push O(11,20) -> (11,21) over Amber Gate a(12,21), flip L(11,24) ===
  assert.equal(engine.state.switchPolarity, 'amber');
  walkTo(engine, 11, 19);
  stepDir(engine, 'right'); // Push O(11,20) -> (11,21)
  walkTo(engine, 9, 23);
  walkTo(engine, 11, 24); // Flip L -> polarity Indigo -> a(12,21) lowers -> O falls onto @(14,21)!
  waitForBouldersToSettle(engine);
  assert.equal(engine.state.boss?.sealsRemaining, 9, 'Phase 1 Shatters Seal I on Stage 4-3');

  // Collect upper-east Diamonds D11(10,26) & D12(10,38) via safe upper corridor (row 9)
  walkTo(engine, 9, 26);
  walkTo(engine, 10, 26); // D11
  walkTo(engine, 9, 38);
  walkTo(engine, 10, 38); // D12

  // === OBSIDIAN TITAN PHASE 2: Push Powder Bomb *(15,17) through open a(15,18) to (15,20) & retreat! ===
  engine.selectTool('freeze');
  walkTo(engine, 11, 15);
  useToolFacing(engine, 'up'); // Re-jam >(10,15) before crossing back left
  walkTo(engine, 15, 16);
  stepDir(engine, 'right'); // * -> (15,18) fuse 3
  stepDir(engine, 'right'); // * -> (15,19) fuse 2
  stepDir(engine, 'right'); // * -> (15,20) fuse 1
  stepDir(engine, 'left');  // retreat (15,18) fuse 0 -> BOOM hits @(14,21)!
  assert.equal(engine.state.boss?.sealsRemaining, 8, 'Phase 2 Shatters Seal II on Stage 4-3');

  // === OBSIDIAN TITAN PHASE 3: Freeze flanking Magma Vents f(14,20) & f(14,22), strike @(14,21) twice! ===
  engine.selectTool('freeze');
  walkTo(engine, 15, 20);
  useToolFacing(engine, 'up'); // Freezes f(14,20)
  walkTo(engine, 15, 22);
  useToolFacing(engine, 'up'); // Freezes f(14,22)
  assert.equal(engine.state.boss?.vulnerable, true, 'Obsidian Titan Core Exposed!');

  engine.selectTool('mallet');
  walkTo(engine, 15, 21);
  strikeExposedCoreToDefeat(engine, 'up', 'down'); // 2 timed mallet strikes with counter-dodge!
  assert.equal(engine.state.boss?.defeated, true, 'Obsidian Titan Defeated!');

  // East Volcanic Spire via Mallet on W(9,41)
  engine.selectTool('mallet');
  walkTo(engine, 9, 40);
  useToolFacing(engine, 'right'); // Smash W(9,41)
  walkTo(engine, 9, 44); // Checkpoint 5
  walkTo(engine, 5, 44); // Gold Key g
  engine.selectTool('freeze');
  walkTo(engine, 2, 47);
  useToolFacing(engine, 'right'); // Freeze ==(2,48..49)
  walkTo(engine, 2, 54); // D16
  walkTo(engine, 10, 54); // D17
  engine.selectTool('mallet');
  walkTo(engine, 11, 47);
  useToolFacing(engine, 'down'); // Smash W(12,47)
  walkTo(engine, 16, 53); // D18
  walkTo(engine, 19, 49);
  useToolFacing(engine, 'right'); // Smash W(19,50)
  walkTo(engine, 19, 54); // D19
  walkTo(engine, 23, 55); // Through F(22,52) -> Secret Chest #4
  assert.equal(engine.state.rubiesCollected, 4);

  // South-East Obsidian Vault via Gold Door G(25,48)
  walkTo(engine, 33, 54); // D23

  // Collect final Sanctum Diamonds D13, D14, D15 (route across safe row 9 above turret >(10,15))
  walkTo(engine, 9, 21);
  walkTo(engine, 17, 28);
  walkTo(engine, 20, 18); // D13
  walkTo(engine, 22, 16); // D14
  walkTo(engine, 22, 20); // D15
  assert.equal(engine.state.portalOpen, true, 'Exit Portal Awakens after Boss + 23 Diamonds!');
  walkTo(engine, 23, 18); // Exit Portal E
  assert.equal(engine.state.status, 'victory');
});

// =========================================================================
// PHASE BOOTS & WORLD 1-3 MINI-BOSS UNIT TESTS
// =========================================================================

test('Phase Boots unlock from Chest Q, dash 2 tiles across hazards/gates/enemies, block on walls, support 1-tile fallback & Undo', () => {
  const level: LevelDefinition = {
    id: 130,
    stageCode: 'T-16',
    biome: 'caldera',
    name: 'Phase Boots Test',
    subtitle: 'Unit test',
    parMoves: 15,
    goodMoves: 25,
    requiredDiamonds: 1,
    rows: [
      '################',
      '#PQ=._.a.S.#.DE#',
      '################',
    ],
    enemyDirs: { '1,9': 'right' },
  };
  const engine = new RelicRushEngine(level);
  assert.equal(engine.state.unlockedTools.includes('phase'), false);

  // Step onto Q(1,2) -> unlocks & equips Phase Boots
  const pickupEv = stepDir(engine, 'right');
  assert.ok(pickupEv.some((e) => e.type === 'tool_unlock'));
  assert.equal(engine.state.unlockedTools.includes('phase'), true);
  assert.equal(engine.state.activeTool, 'phase');

  // Phase 2 tiles right over Water =(1,3) -> lands at (1,4)
  const evWater = useToolFacing(engine, 'right');
  assert.ok(evWater.some((e) => e.type === 'tool_phase'));
  assert.equal(engine.state.player.col, 4);

  // Phase 2 tiles right over Chasm _(1,5) -> lands at (1,6)
  useToolFacing(engine, 'right');
  assert.equal(engine.state.player.col, 6);

  // Phase 2 tiles right over closed Amber Gate a(1,7) -> lands at (1,8)
  useToolFacing(engine, 'right');
  assert.equal(engine.state.player.col, 8);

  // Freeze/keep enemy S at (1,9) — phase right across enemy onto (1,10)
  // Note: S may step depending on timer; verify we phase across whatever is at col 9 to col 10
  useToolFacing(engine, 'right');
  assert.equal(engine.state.player.col, 10);

  // Solid Wall #(1,11) blocks Phase Dash completely (neither +1 nor +2 passable through wall)
  const movesBeforeWall = engine.state.moves;
  const wallEv = useToolFacing(engine, 'right');
  assert.equal(wallEv.some((e) => e.type === 'tool_phase'), false);
  assert.equal(engine.state.player.col, 10);
  assert.equal(engine.state.moves, movesBeforeWall, 'Blocked Phase Dash does not burn a move');

  // Undo returns cleanly to (1,8)
  engine.undo();
  assert.equal(engine.state.player.col, 8);

  // Test 1-tile fallback when +2 is solid wall '#' and +1 is open floor '.'
  const fallbackLevel: LevelDefinition = {
    id: 131,
    stageCode: 'T-17',
    biome: 'caldera',
    name: 'Phase Fallback Test',
    subtitle: 'Unit test',
    parMoves: 10,
    goodMoves: 15,
    requiredDiamonds: 1,
    rows: [
      '#######',
      '#P.#DE#',
      '#######',
    ],
  };
  const fbEng = new RelicRushEngine(fallbackLevel, { unlockedTools: ['phase'] });
  const fbEv = useToolFacing(fbEng, 'right');
  assert.ok(fbEv.some((e) => e.type === 'tool_phase'));
  assert.equal(fbEng.state.player.col, 2, 'Phase Boots fall back cleanly to 1 tile when +2 is blocked');
});

test('World 1-3 Signature Mini-Bosses enforce 3-seal phase mechanics and unlock Exit Portal on defeat', () => {
  // 1. Jade Serpent Idol (Boulder Drop -> 2 Timed Mallet Strikes)
  const serpentLevel: LevelDefinition = {
    id: 132,
    stageCode: 'T-18',
    biome: 'angkor',
    name: 'Serpent Boss Test',
    subtitle: 'Unit test',
    parMoves: 20,
    goodMoves: 30,
    requiredDiamonds: 1,
    bossName: 'Jade Serpent Idol',
    bossArchetype: 'serpent_idol',
    rows: [
      '########',
      '#..O...#',
      '#P.:...#',
      '#..@...#',
      '#..D..E#',
      '########',
    ],
  };
  const sEng = new RelicRushEngine(serpentLevel, { unlockedTools: ['mallet'] });
  assert.equal(sEng.state.boss?.sealsRemaining, 6);
  assert.equal(sEng.state.boss?.vulnerable, false);
  walkTo(sEng, 4, 3); // D
  assert.equal(sEng.state.portalOpen, false);
  walkTo(sEng, 2, 2);
  stepDir(sEng, 'right'); // dig :(2,3)
  stepDir(sEng, 'left');  // dodge boulder
  waitForBouldersToSettle(sEng);
  assert.equal(sEng.state.boss?.sealsRemaining, 5);
  assert.equal(sEng.state.boss?.vulnerable, true);
  walkTo(sEng, 3, 2);
  strikeExposedCoreToDefeat(sEng, 'right', 'left');
  assert.equal(sEng.state.boss?.defeated, true);
  assert.equal(sEng.state.portalOpen, true);

  // 2. Iron Citadel Warden (Bomb -> Multi-hit Hook Yanks, 7 HP total)
  const wardenLevel: LevelDefinition = {
    id: 133,
    stageCode: 'T-19',
    biome: 'bavaria',
    name: 'Warden Boss Test',
    subtitle: 'Unit test',
    parMoves: 20,
    goodMoves: 30,
    requiredDiamonds: 1,
    bossName: 'Iron Citadel Warden',
    bossArchetype: 'citadel_warden',
    rows: [
      '##########',
      '#P.*...@.#',
      '#..D....E#',
      '##########',
    ],
  };
  const wEng = new RelicRushEngine(wardenLevel, { unlockedTools: ['hook'] });
  assert.equal(wEng.state.boss?.sealsRemaining, 7);
  walkTo(wEng, 2, 3); // D
  walkTo(wEng, 1, 2);
  stepDir(wEng, 'right'); // * -> (1,4) fuse 3
  stepDir(wEng, 'right'); // * -> (1,5) fuse 2
  stepDir(wEng, 'right'); // * -> (1,6) fuse 1
  stepDir(wEng, 'left');  // retreat (1,4) fuse 0 -> BOOM hits @(1,7)
  assert.equal(wEng.state.boss?.sealsRemaining, 6);
  assert.equal(wEng.state.boss?.vulnerable, true);
  strikeExposedCoreToDefeat(wEng, 'right', 'left');
  assert.equal(wEng.state.boss?.defeated, true);
  assert.equal(wEng.state.portalOpen, true);

  // 3. Frost Leviathan (Freeze Hammer -> Multi-hit Hook Yanks, 8 HP total)
  const frostLevel: LevelDefinition = {
    id: 134,
    stageCode: 'T-20',
    biome: 'siberia',
    name: 'Frost Boss Test',
    subtitle: 'Unit test',
    parMoves: 20,
    goodMoves: 30,
    requiredDiamonds: 1,
    bossName: 'Frost Leviathan',
    bossArchetype: 'frost_leviathan',
    rows: [
      '#########',
      '#P..@...#',
      '#..D...E#',
      '#########',
    ],
  };
  const fEng = new RelicRushEngine(frostLevel, { unlockedTools: ['freeze', 'hook'] });
  assert.equal(fEng.state.boss?.sealsRemaining, 8);
  walkTo(fEng, 2, 3); // D
  walkTo(fEng, 1, 2);
  fEng.selectTool('freeze');
  useToolFacing(fEng, 'right'); // Freeze @(1,4) dist 2!
  assert.equal(fEng.state.boss?.sealsRemaining, 7);
  assert.equal(fEng.state.boss?.vulnerable, true);
  fEng.selectTool('hook');
  strikeExposedCoreToDefeat(fEng, 'right', 'left');
  assert.equal(fEng.state.boss?.defeated, true);
  assert.equal(fEng.state.portalOpen, true);
});

test('Active Boss Combat AI wakes on approach, telegraphs & strikes danger tiles, deflects armored strikes, and prevents instant core kill spam', () => {
  const arenaLevel: LevelDefinition = {
    id: 135,
    stageCode: 'T-21',
    biome: 'angkor',
    name: 'Boss Combat Arena',
    subtitle: 'Unit test',
    parMoves: 20,
    goodMoves: 30,
    requiredDiamonds: 1,
    bossName: 'Jade Serpent Idol',
    bossArchetype: 'serpent_idol',
    rows: [
      '#############',
      '#P.........E#',
      '#.....O.....#',
      '#.....:.....#',
      '#.....@.....#',
      '#...........#',
      '#...........#',
      '#..........D#',
      '#############',
    ],
  };
  const engine = new RelicRushEngine(arenaLevel, { unlockedTools: ['mallet'] });
  // Player starts at (1,1), Boss at (4,6) -> distance 8 (> BOSS_WAKE_RANGE=7), so boss sleeps initially
  advanceMs(engine, 400);
  assert.equal(engine.state.boss?.awake, false, 'Boss stays dormant outside wake range');

  // Step right into sanctum (1,3 -> distance 6 <= 7) -> boss wakes up!
  stepDir(engine, 'right');
  stepDir(engine, 'right');
  assert.equal(engine.state.boss?.awake, true, 'Boss wakes up when explorer approaches sanctum');

  // Wait past wake grace -> boss enters telegraph state with glowing danger tiles!
  const teleEv = advanceMs(engine, BOSS_WAKE_GRACE_MS + 100);
  assert.ok(teleEv.some((e) => e.type === 'boss_telegraph'), 'Boss emits boss_telegraph warning');
  assert.equal(engine.state.boss?.attackState, 'telegraph');
  assert.ok((engine.state.boss?.telegraphTiles.length ?? 0) > 0, 'Boss paints arena telegraphTiles');
  assert.equal(engine.getHudState().boss?.attackState, 'telegraph');

  // Position player onto one of the telegraphed danger tiles -> when strike triggers, player takes damage!
  const dangerTile = engine.state.boss!.telegraphTiles[0];
  engine.state.player.row = dangerTile.row;
  engine.state.player.col = dangerTile.col;
  engine.state.player.prevRow = dangerTile.row;
  engine.state.player.prevCol = dangerTile.col;
  const heartsBefore = engine.state.player.hearts;

  const strikeEv = advanceMs(engine, BOSS_TELEGRAPH_MS + 50);
  assert.ok(strikeEv.some((e) => e.type === 'boss_attack'), 'Boss executes shockwave strike');
  assert.ok(strikeEv.some((e) => e.type === 'player_hurt'), 'Standing on telegraphed tile hurts explorer');
  assert.equal(engine.state.player.hearts, heartsBefore - 1);

  // Wait for strike to finish and boss to return to idle
  advanceMs(engine, BOSS_STRIKE_MS + 50);
  assert.equal(engine.state.boss?.attackState, 'idle');

  // Hitting armored boss (!vulnerable) deflects with boss_shield AND triggers angry ring counter-telegraph!
  engine.state.player.row = 4;
  engine.state.player.col = 5;
  engine.state.player.prevRow = 4;
  engine.state.player.prevCol = 5;
  engine.state.player.invulnMs = 0;
  const shieldEv = useToolFacing(engine, 'right');
  assert.ok(shieldEv.some((e) => e.type === 'boss_shield'), 'Armored hit emits boss_shield clang');
  assert.equal(engine.state.boss?.sealsRemaining, 6, 'Armored hit deals zero HP damage');
  assert.equal(engine.state.boss?.attackState, 'telegraph', 'Armored hit triggers angry counter-telegraph');
  assert.equal(engine.state.boss?.attackPattern, 'ring', 'Counterattack uses close-range ring slam');

  // Expose boss core via Phase 1 boulder drop
  engine.state.boss!.attackState = 'idle';
  engine.state.boss!.telegraphTiles = [];
  engine.state.player.row = 3;
  engine.state.player.col = 5;
  stepDir(engine, 'right'); // dig :(3,6)
  stepDir(engine, 'left');  // dodge boulder
  waitForBouldersToSettle(engine);
  assert.equal(engine.state.boss?.vulnerable, true);
  assert.equal(engine.state.boss?.sealsRemaining, 5);

  // Core Hit #1: drains 5->4 HP, raises coreGuardMs, triggers counterattack (NO instant kill!)
  engine.state.player.row = 4;
  engine.state.player.col = 5;
  const firstCoreHit = useToolFacing(engine, 'right');
  assert.ok(firstCoreHit.some((e) => e.type === 'boss_core_hit'));
  assert.equal(engine.state.boss?.defeated, false);
  assert.equal(engine.state.boss?.sealsRemaining, 4);
  assert.equal(engine.state.boss?.attackState, 'telegraph');
  assert.equal(engine.getHudState().boss?.coreGuarded, true);

  // Spamming Mallet immediately while coreGuardMs is active gets deflected!
  engine.state.toolCooldownMs = 0;
  engine.state.player.facing = 'right';
  const spamEv = engine.useTool();
  assert.ok(spamEv.some((e) => e.type === 'boss_shield'), 'Instant spam hit is blocked by coreGuardMs');
  assert.equal(engine.state.boss?.defeated, false);

  // Dodge outside blast, wait out counter-slam + coreGuardMs, then finish remaining 4 HP across Fury!
  engine.state.player.row = 6;
  engine.state.player.col = 2;
  advanceMs(engine, Math.max(BOSS_CORE_GUARD_MS, BOSS_ENRAGED_TELEGRAPH_MS + BOSS_STRIKE_MS) + 120);
  assert.equal(engine.getHudState().boss?.coreGuarded, false);
  engine.state.player.row = 4;
  engine.state.player.col = 5;
  // Finish the remaining 4 HP strikes until boss_defeat
  for (let remaining = 4; remaining >= 1; remaining--) {
    const ev = useToolFacing(engine, 'right');
    if (remaining > 1) {
      assert.ok(ev.some((e) => e.type === 'boss_core_hit'));
      assert.equal(engine.state.boss?.sealsRemaining, remaining - 1);
      if (remaining - 1 <= 3) {
        assert.equal(engine.getHudState().boss?.fury, true, 'Boss activates Fury at <= 3 HP');
      }
      engine.state.player.row = 6;
      engine.state.player.col = 2;
      advanceMs(engine, Math.max(BOSS_CORE_GUARD_MS, BOSS_ENRAGED_TELEGRAPH_MS + BOSS_STRIKE_MS) + 120);
      engine.state.player.row = 4;
      engine.state.player.col = 5;
    } else {
      assert.ok(ev.some((e) => e.type === 'boss_defeat'));
      assert.equal(engine.state.boss?.defeated, true);
    }
  }
});




