import React from 'react';
import {
  evaluatePerformance,
  formatSignedMoveDelta,
  formatSignedTimeDelta,
  GRADE_META,
} from '../game/grading';
import { BIOMES, LEVELS } from '../game/levels';
import {
  formatSignedMsDelta,
  formatSpeedrunTime,
  getCumulativeSplitsMs,
} from '../game/speedrun';
import { formatElapsedTime } from '../game/storage';
import { ChamberSplit, HudState, LevelProgress, PerformanceGrade } from '../game/types';
import { ArmorIcon, PurpleDiamondIcon, StarIcon, StopwatchIcon } from './GameIcons';

interface VictoryModalProps {
  hud: HudState;
  levelRecord?: LevelProgress;
  walletDiamonds: number;
  isNewBestTime: boolean;
  isNewBestGrade: boolean;
  speedrunMode?: boolean;
  speedrunSplits?: ChamberSplit[];
  bestSplitMs?: number | null;
  latestSplit?: ChamberSplit | null;
  onNextLevel: () => void;
  onRestart: () => void;
  onOpenLevels: () => void;
  onOpenArmorShop: () => void;
  onReturnTitle: () => void;
}

function GradeCrestSvg({ grade, score }: { grade: PerformanceGrade; score: number }) {
  const meta = GRADE_META[grade];
  return (
    <div
      data-testid="victory-grade-badge"
      data-grade={grade}
      className="flex flex-col items-center shrink-0"
      aria-label={`Efficiency Grade ${grade}, ${score} out of 100`}
    >
      <svg
        viewBox="0 0 88 94"
        className="w-[74px] h-[79px] sm:w-[84px] sm:h-[90px]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`grade-fill-${grade}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={meta.secondaryHex} stopOpacity="0.26" />
            <stop offset="100%" stopColor={meta.primaryHex} stopOpacity="0.06" />
          </linearGradient>
        </defs>
        {/* Carved Temple Octagonal Seal */}
        <polygon
          points="44,3 80,19 80,62 44,90 8,62 8,19"
          fill="#0b1222"
          stroke={meta.borderHex}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <polygon
          points="44,9 74,23 74,59 44,83 14,59 14,23"
          fill={`url(#grade-fill-${grade})`}
          stroke={meta.primaryHex}
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Crown Facet Accent */}
        <polygon points="44,12 52,18 44,23 36,18" fill={meta.primaryHex} opacity="0.88" />
        {/* Grade Letter */}
        <text
          x="44"
          y="61"
          textAnchor="middle"
          fontFamily="Georgia, 'Palatino Linotype', serif"
          fontWeight="900"
          fontSize="40"
          fill={meta.primaryHex}
          stroke="#060b16"
          strokeWidth="5"
          style={{ paintOrder: 'stroke fill' }}
        >
          {grade}
        </text>
      </svg>
      <span
        data-testid="victory-efficiency-score"
        className="mt-0.5 text-xs font-semibold text-slate-300 tabular-nums tracking-tight"
      >
        {score} / 100
      </span>
    </div>
  );
}

interface MetricRowProps {
  testId: string;
  label: string;
  primaryValue: string;
  comparison: string;
  statusText: string;
  statusTone: 'positive' | 'warning' | 'neutral';
  detailLine?: string;
  points: number;
  maxPoints: number;
  barColor: string;
}

function MetricRow({
  testId,
  label,
  primaryValue,
  comparison,
  statusText,
  statusTone,
  detailLine,
  points,
  maxPoints,
  barColor,
}: MetricRowProps) {
  const pct = maxPoints > 0 ? Math.max(4, Math.min(100, Math.round((points / maxPoints) * 100))) : 100;
  const statusColorClass =
    statusTone === 'positive'
      ? 'text-[#67e8f9]'
      : statusTone === 'warning'
        ? 'text-amber-300'
        : 'text-slate-300';

  return (
    <div data-testid={testId} className="py-2.5 sm:py-3 first:pt-2 last:pb-2 text-left">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
          <span className="text-[13px] font-semibold text-slate-100">{label}</span>
          <span className="text-xs text-slate-400 tabular-nums">
            <strong className="font-semibold text-slate-100">{primaryValue}</strong>
            {' '}
            <span>{comparison}</span>
          </span>
        </div>
        <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums">
          <span className={`text-xs font-medium ${statusColorClass}`}>{statusText}</span>
          <span className="text-xs font-semibold text-slate-400 w-10 text-right">
            {points}/{maxPoints}
          </span>
        </div>
      </div>

      {detailLine && (
        <p className="mt-0.5 text-[11.5px] text-slate-400 tabular-nums leading-snug">
          {detailLine}
        </p>
      )}

      <div className="mt-1.5 h-1.5 w-full rounded-full overflow-hidden bg-slate-800/95">
        <div
          className="h-full rounded-full"
          style={{
            width: `${pct}%`,
            backgroundColor: barColor,
          }}
        />
      </div>
    </div>
  );
}

export function VictoryModal({
  hud,
  levelRecord,
  walletDiamonds,
  isNewBestTime,
  isNewBestGrade,
  speedrunMode = false,
  speedrunSplits = [],
  bestSplitMs = null,
  latestSplit = null,
  onNextLevel,
  onRestart,
  onOpenLevels,
  onOpenArmorShop,
  onReturnTitle,
}: VictoryModalProps) {
  const hasNextLevel = hud.levelId < LEVELS.length;
  const biomeMeta = BIOMES[hud.biome];

  const evaluation = evaluatePerformance({
    elapsedSeconds: hud.elapsedSeconds,
    parTimeSec: hud.parTimeSec,
    moves: hud.moves,
    parMoves: hud.parMoves,
    goodMoves: hud.goodMoves,
    secretWallsFound: hud.secretWallsFound,
    totalSecretWalls: hud.totalSecretWalls,
    rubiesCollected: hud.rubiesCollected,
    totalRubies: hud.totalRubies,
    purpleDiamondsCollected: hud.purpleDiamondsCollected,
    totalPurpleDiamonds: hud.totalPurpleDiamonds,
    hearts: hud.hearts,
    maxHearts: hud.maxHearts,
    damageTaken: hud.damageTaken,
  });

  const gradeMeta = GRADE_META[evaluation.grade];
  const underOrOnTimePar = evaluation.timeDeltaSec <= 0;
  const underOrOnMovePar = evaluation.moveDelta <= 0;
  const allSecretsFound =
    evaluation.totalSecrets > 0 && evaluation.secretsFound >= evaluation.totalSecrets;

  const timeStatus = underOrOnTimePar
    ? evaluation.timeDeltaSec === 0
      ? 'On par'
      : `${formatSignedTimeDelta(evaluation.timeDeltaSec)} under par`
    : `${formatSignedTimeDelta(evaluation.timeDeltaSec)} over par`;

  const moveStatus = underOrOnMovePar
    ? evaluation.moveDelta === 0
      ? 'On par'
      : `${formatSignedMoveDelta(evaluation.moveDelta)} under par`
    : `${formatSignedMoveDelta(evaluation.moveDelta)} over par`;

  const secretsStatus = allSecretsFound
    ? 'All secrets found'
    : `${evaluation.totalSecrets - evaluation.secretsFound} missed`;

  const secretParts: string[] = [];
  if (hud.totalSecretWalls > 0) {
    secretParts.push(`${hud.secretWallsFound}/${hud.totalSecretWalls} Secret Walls`);
  }
  if (hud.totalRubies > 0) {
    secretParts.push(`${hud.rubiesCollected}/${hud.totalRubies} Rubies`);
  }
  if (hud.totalPurpleDiamonds > 0) {
    secretParts.push(`${hud.purpleDiamondsCollected}/${hud.totalPurpleDiamonds} Bonus Gems`);
  }

  const vitalityStatus = evaluation.flawless
    ? 'Flawless'
    : `${hud.damageTaken} ${hud.damageTaken === 1 ? 'hit' : 'hits'} taken`;

  const bestTimeDisplay = speedrunMode
    ? formatSpeedrunTime(bestSplitMs ?? hud.elapsedMs)
    : formatElapsedTime(levelRecord?.bestTimeSec ?? hud.elapsedSeconds);
  const bestMovesDisplay = levelRecord?.bestMoves ?? hud.moves;
  const bestGradeDisplay = levelRecord?.bestGrade ?? evaluation.grade;
  const cumulativeSplitsMs = getCumulativeSplitsMs(speedrunSplits);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: 'rgba(5, 9, 18, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Stage ${hud.stageCode} Cleared`}
      data-testid="victory-modal"
    >
      <div
        className="w-full max-w-[536px] max-h-[92dvh] overflow-y-auto rounded-2xl border p-4 sm:p-6 shadow-[inset_0_1px_0_rgba(148,163,184,0.22),0_26px_60px_rgba(2,6,23,0.94)]"
        style={{
          backgroundColor: 'rgba(12, 19, 34, 0.98)',
          borderColor: `${biomeMeta.borderHex}66`,
        }}
      >
        {/* Top Hero: Stage Title + Stars on left, Carved Grade Seal on right */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-700/60">
          <div className="min-w-0 text-left">
            <p className="text-xs font-medium text-slate-300 flex items-center gap-1.5 flex-wrap">
              <span style={{ color: biomeMeta.accentHex }} className="font-semibold">
                {biomeMeta.title}
              </span>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="truncate">{hud.levelName}</span>
            </p>

            <h2
              className="font-display text-2xl sm:text-[28px] font-bold text-slate-50 leading-tight mt-0.5"
              style={{ textWrap: 'balance' }}
            >
              Stage {hud.stageCode} Cleared
            </h2>

            <div className="flex items-center gap-2.5 mt-2 flex-wrap">
              <div
                className="flex items-center gap-1"
                aria-label={`Earned ${hud.starsEarned} of 3 stars`}
              >
                {[1, 2, 3].map((n) => (
                  <StarIcon key={n} filled={hud.starsEarned >= n} className="w-5 h-5" />
                ))}
              </div>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span
                className="text-xs font-semibold whitespace-nowrap"
                style={{ color: gradeMeta.primaryHex }}
              >
                {evaluation.gradeTitle}
              </span>
            </div>

            {(isNewBestGrade || isNewBestTime) && (
              <p
                data-testid="new-best-time-badge"
                className="mt-1 text-xs font-semibold text-[#67e8f9]"
              >
                {isNewBestGrade && isNewBestTime
                  ? 'New Best Time & Rank'
                  : isNewBestTime
                    ? 'New Best Time'
                    : 'New Best Rank'}
              </p>
            )}
          </div>

          <GradeCrestSvg grade={evaluation.grade} score={evaluation.efficiencyScore} />
        </div>

        {/* Performance Breakdown Ledger (Clean Hairlines, Tabular Numerals, Zero Nested Cards) */}
        <div
          data-testid="victory-breakdown"
          className="my-3.5 px-3.5 py-1 rounded-xl border border-slate-700/65 divide-y divide-slate-700/50"
          style={{ backgroundColor: 'rgba(8, 13, 25, 0.78)' }}
        >
          <MetricRow
            testId="victory-time-row"
            label="Time vs Par"
            primaryValue={
              speedrunMode
                ? formatSpeedrunTime(hud.elapsedMs)
                : formatElapsedTime(hud.elapsedSeconds)
            }
            comparison={`/ ${formatElapsedTime(hud.parTimeSec)} par`}
            statusText={timeStatus}
            statusTone={underOrOnTimePar ? 'positive' : 'warning'}
            points={evaluation.timePoints}
            maxPoints={evaluation.maxTimePoints}
            barColor={underOrOnTimePar ? '#22d3ee' : '#f59e0b'}
          />

          <MetricRow
            testId="victory-moves-row"
            label="Move Efficiency"
            primaryValue={`${hud.moves}`}
            comparison={`/ ${hud.parMoves} par`}
            statusText={moveStatus}
            statusTone={underOrOnMovePar ? 'positive' : 'warning'}
            points={evaluation.movePoints}
            maxPoints={evaluation.maxMovePoints}
            barColor={underOrOnMovePar ? '#38bdf8' : '#f59e0b'}
          />

          <MetricRow
            testId="victory-secrets-row"
            label="Hidden Secrets"
            primaryValue={`${evaluation.secretsFound}/${evaluation.totalSecrets}`}
            comparison="found"
            statusText={secretsStatus}
            statusTone={allSecretsFound ? 'positive' : evaluation.secretsFound > 0 ? 'neutral' : 'warning'}
            detailLine={secretParts.join(' · ')}
            points={evaluation.secretsPoints}
            maxPoints={evaluation.maxSecretsPoints}
            barColor={allSecretsFound ? '#34d399' : '#f43f5e'}
          />

          <MetricRow
            testId="victory-vitality-row"
            label="Vitality & Relics"
            primaryValue={`${hud.hearts}/${hud.maxHearts} HP`}
            comparison={`· ${hud.diamondsCollected}/${hud.requiredDiamonds} Diamonds`}
            statusText={vitalityStatus}
            statusTone={evaluation.flawless ? 'positive' : 'neutral'}
            detailLine={`Map Explored ${hud.exploredPercent}%${hud.boss?.defeated ? ` · ${hud.boss.name} Vanquished` : ''}`}
            points={evaluation.vitalityPoints}
            maxPoints={evaluation.maxVitalityPoints}
            barColor={evaluation.flawless ? '#34d399' : '#94a3b8'}
          />
        </div>

        {/* Speedrun Chamber Splits Ledger (shown when Speedrun Mode is enabled) */}
        {speedrunMode && speedrunSplits.length > 0 && (
          <div
            data-testid="victory-speedrun-splits"
            className="mb-3.5 px-3.5 py-2.5 rounded-xl border border-[#22d3ee]/45 text-left"
            style={{ backgroundColor: 'rgba(8, 16, 30, 0.88)' }}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-700/60">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#67e8f9]">
                <StopwatchIcon className="w-3.5 h-3.5 text-[#22d3ee]" />
                <span>Chamber Splits ({speedrunSplits.length})</span>
              </div>
              <span className="text-xs font-mono font-bold text-slate-100 tabular-nums">
                Total {formatSpeedrunTime(cumulativeSplitsMs)}
              </span>
            </div>

            <ul className="mt-1.5 max-h-28 overflow-y-auto divide-y divide-slate-800/80 text-xs tabular-nums">
              {speedrunSplits.slice(-4).map((split) => {
                const isLatest = latestSplit?.id === split.id;
                const deltaColor =
                  split.deltaMs == null
                    ? 'text-[#67e8f9]'
                    : split.deltaMs < 0
                      ? 'text-emerald-300'
                      : split.deltaMs > 0
                        ? 'text-amber-300'
                        : 'text-slate-300';
                return (
                  <li
                    key={split.id}
                    className={`flex items-center justify-between gap-2 py-1 ${
                      isLatest ? 'text-slate-50 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#22d3ee] shrink-0">
                        {split.stageCode}
                      </span>
                      <span className="truncate">{split.levelName}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono">
                      <span className={`text-[10.5px] font-semibold ${deltaColor}`}>
                        {split.deltaMs == null ? 'PB' : formatSignedMsDelta(split.deltaMs)}
                      </span>
                      <span className="font-bold text-slate-100">
                        {formatSpeedrunTime(split.splitMs)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Quiet Unboxed Personal Best Metadata Strip */}
        <div
          data-testid="modal-best-record"
          className="flex items-center justify-center gap-x-2 mb-4 text-xs text-slate-400 tabular-nums whitespace-nowrap"
        >
          <span className="text-slate-300 font-medium">Best</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span data-testid="modal-time">
            <strong className="text-[#a5f3fc] font-semibold">{bestTimeDisplay}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>
            <strong className="text-slate-100 font-semibold">{bestMovesDisplay}</strong> moves
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>
            Grade{' '}
            <strong
              className="font-display font-bold"
              style={{ color: GRADE_META[bestGradeDisplay].primaryHex }}
            >
              {bestGradeDisplay}
            </strong>
          </span>
        </div>

        {/* Primary & Secondary Actions */}
        <div className="flex flex-col gap-2.5">
          {hasNextLevel ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="w-full min-h-[48px] py-3 px-4 rounded-xl font-display font-bold text-sm sm:text-base uppercase tracking-wider text-[#062033] bg-[#22d3ee] hover:bg-[#38e8ff] border-2 border-[#a5f3fc] shadow-[0_6px_22px_rgba(34,211,238,0.26)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Next Stage
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full min-h-[48px] py-3 px-4 rounded-xl font-display font-bold text-sm sm:text-base uppercase tracking-wider text-[#062033] bg-[#22d3ee] hover:bg-[#38e8ff] border-2 border-[#a5f3fc] shadow-[0_6px_22px_rgba(34,211,238,0.26)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Replay Heart of the Caldera
            </button>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] py-2.5 px-2 rounded-xl border border-slate-600/80 text-xs font-semibold text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] transition-colors cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'rgba(24, 34, 52, 0.94)' }}
            >
              Replay
            </button>
            <button
              type="button"
              data-testid="modal-armor-shop"
              onClick={onOpenArmorShop}
              className="min-h-[44px] py-2.5 px-2 rounded-xl border border-purple-400/55 hover:border-[#22d3ee] text-xs font-semibold text-purple-100 hover:text-[#a5f3fc] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums"
              style={{ backgroundColor: 'rgba(30, 27, 75, 0.88)' }}
            >
              <ArmorIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Armor</span>
              <span className="flex items-center gap-0.5 text-purple-200">
                <PurpleDiamondIcon className="w-3 h-3 shrink-0" />
                {walletDiamonds}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenLevels}
              className="min-h-[44px] py-2.5 px-2 rounded-xl border border-slate-600/80 text-xs font-semibold text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] transition-colors cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'rgba(24, 34, 52, 0.94)' }}
            >
              Stages
            </button>
          </div>

          <button
            type="button"
            onClick={onReturnTitle}
            className="mt-0.5 py-2 text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
          >
            Back to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}
