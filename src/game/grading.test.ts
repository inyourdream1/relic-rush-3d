import test from 'node:test';
import assert from 'node:assert/strict';
import { RelicRushEngine } from './engine';
import {
  evaluatePerformance,
  formatSignedMoveDelta,
  formatSignedTimeDelta,
  getHigherGrade,
  isBetterGrade,
} from './grading';
import { getLevelRubyCount, getLevelSecretWallCount, LEVELS } from './levels';
import { LevelDefinition } from './types';

test('all 12 campaign levels define explicit parTimeSec and hidden secrets', () => {
  for (const level of LEVELS) {
    assert.ok(
      typeof level.parTimeSec === 'number' && level.parTimeSec >= 60,
      `Level ${level.stageCode} should define parTimeSec >= 60`,
    );
    assert.ok(
      getLevelSecretWallCount(level) >= 2,
      `Level ${level.stageCode} should have at least 2 hidden false walls`,
    );
    assert.ok(
      getLevelRubyCount(level) >= 2,
      `Level ${level.stageCode} should have at least 2 hidden rubies`,
    );
  }
});

test('evaluatePerformance awards S grade (100/100) for flawless under-par all-secrets run', () => {
  const res = evaluatePerformance({
    elapsedSeconds: 78,
    parTimeSec: 95,
    moves: 140,
    parMoves: 170,
    goodMoves: 240,
    secretWallsFound: 2,
    totalSecretWalls: 2,
    rubiesCollected: 2,
    totalRubies: 2,
    purpleDiamondsCollected: 4,
    totalPurpleDiamonds: 4,
    hearts: 4,
    maxHearts: 4,
    damageTaken: 0,
  });

  assert.equal(res.grade, 'S');
  assert.equal(res.efficiencyScore, 100);
  assert.equal(res.timeDeltaSec, -17);
  assert.equal(res.moveDelta, -30);
  assert.equal(res.secretsFound, 4);
  assert.equal(res.totalSecrets, 4);
  assert.equal(res.flawless, true);
});

test('evaluatePerformance grades A, B, C, and D across efficiency tiers', () => {
  // Grade A: fast & efficient, missed half the secrets, flawless
  const gradeA = evaluatePerformance({
    elapsedSeconds: 92,
    parTimeSec: 95,
    moves: 165,
    parMoves: 170,
    goodMoves: 240,
    secretWallsFound: 1,
    totalSecretWalls: 2,
    rubiesCollected: 1,
    totalRubies: 2,
    purpleDiamondsCollected: 2,
    totalPurpleDiamonds: 4,
    hearts: 4,
    maxHearts: 4,
    damageTaken: 0,
  });
  assert.equal(gradeA.grade, 'A');
  assert.ok(gradeA.efficiencyScore >= 76 && gradeA.efficiencyScore < 90);

  // Grade B: slightly over par time & moves, found half secrets, 1 hit
  const gradeB = evaluatePerformance({
    elapsedSeconds: 120,
    parTimeSec: 95,
    moves: 215,
    parMoves: 170,
    goodMoves: 240,
    secretWallsFound: 1,
    totalSecretWalls: 2,
    rubiesCollected: 1,
    totalRubies: 2,
    purpleDiamondsCollected: 1,
    totalPurpleDiamonds: 4,
    hearts: 3,
    maxHearts: 4,
    damageTaken: 1,
  });
  assert.equal(gradeB.grade, 'B');
  assert.ok(gradeB.efficiencyScore >= 60 && gradeB.efficiencyScore < 76);

  // Grade C: over par, no secrets, 2 hits
  const gradeC = evaluatePerformance({
    elapsedSeconds: 130,
    parTimeSec: 95,
    moves: 230,
    parMoves: 170,
    goodMoves: 240,
    secretWallsFound: 0,
    totalSecretWalls: 2,
    rubiesCollected: 0,
    totalRubies: 2,
    purpleDiamondsCollected: 0,
    totalPurpleDiamonds: 4,
    hearts: 2,
    maxHearts: 4,
    damageTaken: 2,
  });
  assert.equal(gradeC.grade, 'C');
  assert.ok(gradeC.efficiencyScore >= 42 && gradeC.efficiencyScore < 60);

  // Grade D: far over par time & moves, no secrets, 3 hits
  const gradeD = evaluatePerformance({
    elapsedSeconds: 260,
    parTimeSec: 95,
    moves: 360,
    parMoves: 170,
    goodMoves: 240,
    secretWallsFound: 0,
    totalSecretWalls: 2,
    rubiesCollected: 0,
    totalRubies: 2,
    purpleDiamondsCollected: 0,
    totalPurpleDiamonds: 4,
    hearts: 1,
    maxHearts: 4,
    damageTaken: 3,
  });
  assert.equal(gradeD.grade, 'D');
  assert.ok(gradeD.efficiencyScore < 42);
});

test('evaluatePerformance handles zero-secret custom stages without NaN', () => {
  const res = evaluatePerformance({
    elapsedSeconds: 30,
    parTimeSec: 45,
    moves: 10,
    parMoves: 15,
    goodMoves: 25,
    secretWallsFound: 0,
    totalSecretWalls: 0,
    rubiesCollected: 0,
    totalRubies: 0,
    purpleDiamondsCollected: 0,
    totalPurpleDiamonds: 0,
    hearts: 4,
    maxHearts: 4,
    damageTaken: 0,
  });
  assert.equal(Number.isFinite(res.efficiencyScore), true);
  assert.equal(res.grade, 'S');
  assert.equal(res.secretsPoints, 25);
});

test('grade comparison and signed delta formatters work accurately', () => {
  assert.equal(isBetterGrade('S', 'A'), true);
  assert.equal(isBetterGrade('B', 'A'), false);
  assert.equal(isBetterGrade('C', undefined), true);
  assert.equal(getHigherGrade('B', 'S'), 'S');
  assert.equal(getHigherGrade('A', 'C'), 'A');
  assert.equal(formatSignedTimeDelta(-17), '-00:17');
  assert.equal(formatSignedTimeDelta(65), '+01:05');
  assert.equal(formatSignedTimeDelta(0), '00:00');
  assert.equal(formatSignedMoveDelta(-12), '-12');
  assert.equal(formatSignedMoveDelta(8), '+8');
  assert.equal(formatSignedMoveDelta(0), '0');
});

test('engine tracks secretWallsFound, purple diamonds, damageTaken, and restores on undo', () => {
  const mini: LevelDefinition = {
    id: 901,
    stageCode: 'T-1',
    biome: 'angkor',
    name: 'Secret Vault Test',
    subtitle: 'Secret wall & ruby tracking',
    parMoves: 12,
    goodMoves: 20,
    parTimeSec: 30,
    requiredDiamonds: 1,
    rows: [
      '#########',
      '#P.F.T.p#',
      '#..D...E#',
      '#########',
    ],
  };

  const engine = new RelicRushEngine(mini);
  const startHud = engine.getHudState();
  assert.equal(startHud.totalSecretWalls, 1);
  assert.equal(startHud.secretWallsFound, 0);
  assert.equal(startHud.totalRubies, 1);
  assert.equal(startHud.totalPurpleDiamonds, 1);
  assert.equal(startHud.parTimeSec, 30);

  const step = (dir: 'up' | 'down' | 'left' | 'right') => {
    engine.move(dir);
    for (let t = 0; t < 4; t++) engine.tick(50);
  };

  // Step right, then through false wall 'F'
  step('right');
  step('right');
  assert.equal(engine.getHudState().secretWallsFound, 1);

  // Undo restores false wall count cleanly
  engine.undo();
  assert.equal(engine.getHudState().secretWallsFound, 0);

  // Redo through secret wall, collect ruby chest 'T' and purple diamond 'p'
  for (let i = 0; i < 5; i++) {
    step('right');
  }

  // Go down to collect diamond and enter exit
  step('down');
  for (let i = 0; i < 4; i++) {
    step('left');
  }
  for (let i = 0; i < 4; i++) {
    step('right');
  }

  const finalHud = engine.getHudState();
  assert.equal(finalHud.status, 'victory');
  assert.equal(finalHud.secretWallsFound, 1);
  assert.equal(finalHud.rubiesCollected, 1);
  assert.equal(finalHud.purpleDiamondsCollected, 1);
  assert.equal(finalHud.damageTaken, 0);

  const evalResult = evaluatePerformance({
    elapsedSeconds: finalHud.elapsedSeconds,
    parTimeSec: finalHud.parTimeSec,
    moves: finalHud.moves,
    parMoves: finalHud.parMoves,
    goodMoves: finalHud.goodMoves,
    secretWallsFound: finalHud.secretWallsFound,
    totalSecretWalls: finalHud.totalSecretWalls,
    rubiesCollected: finalHud.rubiesCollected,
    totalRubies: finalHud.totalRubies,
    purpleDiamondsCollected: finalHud.purpleDiamondsCollected,
    totalPurpleDiamonds: finalHud.totalPurpleDiamonds,
    hearts: finalHud.hearts,
    maxHearts: finalHud.maxHearts,
    damageTaken: finalHud.damageTaken,
  });
  assert.equal(evalResult.grade, 'S');
  assert.equal(evalResult.secretsFound, 2);
  assert.equal(evalResult.totalSecrets, 2);
});
