import React from 'react';
import { GRADE_META } from '../game/grading';
import { BIOME_ORDER, BIOMES, getLevelRubyCount, getLevelsByBiome, LEVELS } from '../game/levels';
import { formatSpeedrunTime } from '../game/speedrun';
import { formatElapsedTime } from '../game/storage';
import { ChamberSplit, HudState, ProgressMap } from '../game/types';
import {
  ArmorIcon,
  ClockIcon,
  DiamondIcon,
  PurpleDiamondIcon,
  RubyIcon,
  SettingsIcon,
  SoundIcon,
  StarIcon,
  StopwatchIcon,
} from './GameIcons';
import { VictoryModal } from './VictoryModal';

export type ModalKind = 'pause' | 'victory' | 'defeat' | 'levels';

interface StatusModalProps {
  kind: ModalKind;
  hud: HudState;
  progress: ProgressMap;
  walletDiamonds: number;
  muted?: boolean;
  isNewBestTime?: boolean;
  isNewBestGrade?: boolean;
  speedrunMode?: boolean;
  speedrunSplits?: ChamberSplit[];
  speedrunBestSplits?: Record<number, number>;
  latestSplit?: ChamberSplit | null;
  onResume: () => void;
  onRestart: () => void;
  onRestartCheckpoint?: () => void;
  onNextLevel: () => void;
  onSelectLevel: (levelId: number) => void;
  onOpenLevels: () => void;
  onOpenArmorShop: () => void;
  onOpenSettings?: () => void;
  onToggleSpeedrunMode?: () => void;
  onToggleMute?: () => void;
  onReturnTitle: () => void;
}

export function StatusModal({
  kind,
  hud,
  progress,
  walletDiamonds,
  muted = false,
  isNewBestTime = false,
  isNewBestGrade = false,
  speedrunMode = false,
  speedrunSplits = [],
  speedrunBestSplits = {},
  latestSplit = null,
  onResume,
  onRestart,
  onRestartCheckpoint,
  onNextLevel,
  onSelectLevel,
  onOpenLevels,
  onOpenArmorShop,
  onOpenSettings,
  onToggleSpeedrunMode,
  onToggleMute,
  onReturnTitle,
}: StatusModalProps) {
  const biomeMeta = BIOMES[hud.biome];
  const levelRecord = progress[hud.levelId];

  if (kind === 'victory') {
    return (
      <VictoryModal
        hud={hud}
        levelRecord={levelRecord}
        walletDiamonds={walletDiamonds}
        isNewBestTime={isNewBestTime}
        isNewBestGrade={isNewBestGrade}
        speedrunMode={speedrunMode}
        speedrunSplits={speedrunSplits}
        bestSplitMs={speedrunBestSplits[hud.levelId] ?? null}
        latestSplit={latestSplit}
        onNextLevel={onNextLevel}
        onRestart={onRestart}
        onOpenLevels={onOpenLevels}
        onOpenArmorShop={onOpenArmorShop}
        onReturnTitle={onReturnTitle}
      />
    );
  }

  if (kind === 'levels') {
    const totalStars = LEVELS.reduce((acc, l) => acc + (progress[l.id]?.stars ?? 0), 0);
    const maxStars = LEVELS.length * 3;
    const totalRubies = LEVELS.reduce(
      (acc, l) => acc + (progress[l.id]?.rubiesFound ?? (progress[l.id]?.rubyFound ? 1 : 0)),
      0,
    );
    const maxRubies = LEVELS.reduce((acc, l) => acc + getLevelRubyCount(l), 0);

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5"
        style={{ backgroundColor: 'rgba(6, 10, 20, 0.84)' }}
        role="dialog"
        aria-modal="true"
        aria-label="World & Stage Select"
        data-testid="level-select-modal"
      >
        <div
          className="w-full max-w-4xl rounded-2xl border border-slate-600/80 p-4 sm:p-6 shadow-[inset_0_1px_0_rgba(148,163,184,0.2),0_24px_56px_rgba(2,6,23,0.9)] max-h-[90vh] overflow-y-auto"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.98)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-700/75">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-50">
                World &amp; Stage Select
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                4 Worlds · 12 Full-Length Expedition Stages
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div
                className="flex items-center gap-3 px-3 py-1.5 rounded-lg border border-slate-600/70 text-xs font-semibold text-slate-100 tabular-nums"
                style={{ backgroundColor: 'rgba(30, 41, 59, 0.85)' }}
              >
                <span className="flex items-center gap-1">
                  <StarIcon filled className="w-3.5 h-3.5" />
                  {totalStars}/{maxStars}
                </span>
                <span className="w-px h-3.5 bg-slate-600/60" />
                <span className="flex items-center gap-1">
                  <RubyIcon active={totalRubies > 0} className="w-3.5 h-3.5" />
                  {totalRubies}/{maxRubies}
                </span>
              </div>
              <button
                type="button"
                data-testid="close-level-select"
                onClick={onResume}
                className="px-3 py-1.5 rounded-lg border border-slate-600/80 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] cursor-pointer"
                style={{ backgroundColor: 'rgba(30, 41, 59, 0.9)' }}
              >
                Close
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {BIOME_ORDER.map((biomeId, worldIdx) => {
              const bMeta = BIOMES[biomeId];
              const stages = getLevelsByBiome(biomeId);
              const worldStars = stages.reduce((acc, s) => acc + (progress[s.id]?.stars ?? 0), 0);

              return (
                <section
                  key={biomeId}
                  className="rounded-xl border p-3 sm:p-4"
                  style={{
                    backgroundColor: 'rgba(11, 18, 34, 0.9)',
                    borderColor: `${bMeta.borderHex}48`,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-widest border"
                        style={{
                          backgroundColor: bMeta.badgeBg,
                          borderColor: `${bMeta.borderHex}75`,
                          color: bMeta.accentHex,
                        }}
                      >
                        World {worldIdx + 1}
                      </span>
                      <h3 className="font-display font-bold text-sm sm:text-base text-slate-50">
                        {bMeta.title}
                      </h3>
                    </div>
                    <span className="flex items-center gap-1 text-xs font-bold text-slate-300 tabular-nums">
                      <StarIcon filled={worldStars > 0} className="w-3.5 h-3.5" />
                      {worldStars}/9 Stars
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {stages.map((lvl) => {
                      const rec = progress[lvl.id];
                      const stars = rec?.stars ?? 0;
                      const stageMaxRubies = getLevelRubyCount(lvl);
                      const rubiesFound = rec?.rubiesFound ?? (rec?.rubyFound ? 1 : 0);
                      const diamondsDone = rec?.diamondsCollected ?? (rec?.completed ? lvl.requiredDiamonds : 0);
                      const isCurrent = lvl.id === hud.levelId;

                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          data-testid={`modal-stage-${lvl.stageCode}`}
                          onClick={() => onSelectLevel(lvl.id)}
                          className="p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 hover:border-[#22d3ee] shadow-[inset_0_1px_0_rgba(148,163,184,0.12)]"
                          style={{
                            backgroundColor: isCurrent ? 'rgba(30, 41, 59, 0.98)' : 'rgba(15, 23, 42, 0.94)',
                            borderColor: isCurrent ? '#22d3ee' : `${bMeta.borderHex}45`,
                          }}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                                <span
                                  className="text-[10px] font-extrabold uppercase tracking-widest"
                                  style={{ color: bMeta.accentHex }}
                                >
                                  Stage {lvl.stageCode}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {rec?.bestGrade && (
                                    <span
                                      data-testid={`modal-stage-grade-${lvl.stageCode}`}
                                      className="font-display text-xs font-bold tabular-nums"
                                      style={{ color: GRADE_META[rec.bestGrade].primaryHex }}
                                      title={`Best Efficiency Grade: ${rec.bestGrade}`}
                                    >
                                      Rank {rec.bestGrade}
                                    </span>
                                  )}
                                  <div className="flex items-center gap-0.5">
                                    {[1, 2, 3].map((n) => (
                                      <StarIcon key={n} filled={stars >= n} className="w-3.5 h-3.5" />
                                    ))}
                                  </div>
                                </div>
                            </div>
                            <div className="font-display font-bold text-sm text-slate-50 mt-0.5 truncate">
                              {lvl.name}
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums pt-1 border-t border-slate-700/60">
                            <span className="flex items-center gap-1" title="Cyan Diamonds Collected">
                              <DiamondIcon className="w-3.5 h-3.5" />
                              {diamondsDone}/{lvl.requiredDiamonds}
                            </span>

                            <span
                              className="flex items-center gap-1 px-1.5 py-0.5 rounded border"
                              style={{
                                backgroundColor: rubiesFound > 0 ? 'rgba(136, 19, 55, 0.4)' : 'rgba(15, 23, 42, 0.75)',
                                borderColor: rubiesFound >= stageMaxRubies ? 'rgba(251, 113, 133, 0.75)' : 'rgba(71, 85, 105, 0.6)',
                              }}
                              title="Secret Ruby Badge"
                            >
                              <RubyIcon active={rubiesFound > 0} className="w-3 h-3" />
                              <span className={rubiesFound > 0 ? 'text-[#fda4af] font-bold' : 'text-slate-400'}>
                                {rubiesFound}/{stageMaxRubies}
                              </span>
                            </span>

                            <div className="flex items-center gap-2">
                              {rec?.bestTimeSec != null && (
                                <span
                                  data-testid={`modal-stage-best-time-${lvl.stageCode}`}
                                  className="flex items-center gap-0.5 text-[#a5f3fc]"
                                  title="Best Clear Time"
                                >
                                  <ClockIcon className="w-3 h-3 text-[#22d3ee]" />
                                  {formatElapsedTime(rec.bestTimeSec)}
                                </span>
                              )}
                              {rec?.bestMoves != null ? (
                                <span className="text-[#67e8f9]" title="Best Moves">
                                  {rec.bestMoves}m
                                </span>
                              ) : (
                                <span className="text-slate-500" title="Par Moves">
                                  {lvl.parMoves}m
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const title = kind === 'defeat' ? 'Expedition Fallen' : 'Expedition Paused';

  const subtitle =
    kind === 'defeat'
      ? 'Your hearts were depleted inside the temple.'
      : `${biomeMeta.title} · Stage ${hud.stageCode}`;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 10, 20, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-[468px] max-h-[92dvh] overflow-y-auto rounded-2xl border border-slate-600/80 p-4 sm:p-6 shadow-[inset_0_1px_0_rgba(148,163,184,0.2),0_24px_56px_rgba(2,6,23,0.9)] text-center"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.98)' }}
      >
        <p
          className="text-[11px] font-bold uppercase tracking-widest mb-1"
          style={{ color: kind === 'defeat' ? '#fb7185' : biomeMeta.accentHex }}
        >
          {subtitle}
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50">{title}</h2>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-4 tabular-nums">
          <div
            className="rounded-xl border border-slate-700/80 p-2.5 flex flex-col items-center"
            style={{ backgroundColor: 'rgba(30, 41, 59, 0.78)' }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Diamonds</span>
            <span className="flex items-center gap-1 mt-1 font-bold text-sm sm:text-base text-[#cffafe]">
              <DiamondIcon className="w-4 h-4" />
              {hud.diamondsCollected}/{hud.requiredDiamonds}
            </span>
          </div>
          <div
            className="rounded-xl border border-slate-700/80 p-2.5 flex flex-col items-center"
            style={{ backgroundColor: 'rgba(30, 41, 59, 0.78)' }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Moves</span>
            <span className="mt-1 font-bold text-sm sm:text-base text-slate-100">
              {hud.moves}
              <span className="text-xs font-normal text-slate-400">/{hud.parMoves}</span>
            </span>
          </div>
          <div
            data-testid="modal-time"
            className="rounded-xl border border-slate-700/80 p-2.5 flex flex-col items-center"
            style={{ backgroundColor: 'rgba(30, 41, 59, 0.78)' }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {speedrunMode ? 'Speedrun' : 'Time'}
            </span>
            <span
              className={`flex items-center gap-1 mt-1 font-bold text-[#a5f3fc] ${
                speedrunMode ? 'font-mono text-xs sm:text-[13px]' : 'text-sm sm:text-base'
              }`}
            >
              {speedrunMode ? (
                <StopwatchIcon className="w-3.5 h-3.5 text-[#22d3ee] shrink-0" />
              ) : (
                <ClockIcon className="w-3.5 h-3.5 text-[#22d3ee] shrink-0" />
              )}
              {speedrunMode
                ? formatSpeedrunTime(hud.elapsedMs)
                : formatElapsedTime(hud.elapsedSeconds)}
            </span>
          </div>
          <div
            className="rounded-xl border border-slate-700/80 p-2.5 flex flex-col items-center"
            style={{ backgroundColor: 'rgba(30, 41, 59, 0.78)' }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Rubies</span>
            <span className="flex items-center gap-1 mt-1 font-bold text-sm sm:text-base text-slate-100">
              <RubyIcon active={hud.rubiesCollected > 0} className="w-4 h-4" />
              {hud.rubiesCollected}/{hud.totalRubies}
            </span>
          </div>
        </div>

        {(levelRecord?.bestTimeSec != null || levelRecord?.bestMoves != null) && (
          <div
            data-testid="modal-best-record"
            className="flex flex-wrap items-center justify-center gap-2.5 mb-4 px-3 py-2 rounded-xl border border-slate-700/80 text-xs tabular-nums"
            style={{ backgroundColor: 'rgba(11, 18, 34, 0.78)' }}
          >
            <span className="flex items-center gap-1.5 text-slate-300">
              <ClockIcon className="w-3.5 h-3.5 text-[#22d3ee]" />
              <span className="text-slate-400 uppercase font-bold text-[10px] tracking-wider">Best Time</span>
              <span className="font-bold text-[#a5f3fc]">
                {formatElapsedTime(levelRecord?.bestTimeSec ?? null)}
              </span>
            </span>
            {levelRecord?.bestMoves != null && (
              <>
                <span className="w-px h-3.5 bg-slate-700" />
                <span className="text-slate-300">
                  <span className="text-slate-400 uppercase font-bold text-[10px] tracking-wider mr-1">Best Moves</span>
                  <span className="font-bold text-slate-100">{levelRecord.bestMoves}m</span>
                </span>
              </>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5">
          {kind === 'pause' && (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 rounded-xl font-display font-bold uppercase tracking-wider text-[#062033] bg-[#22d3ee] hover:bg-[#38e8ff] border-2 border-[#a5f3fc] shadow-[0_6px_20px_rgba(34,211,238,0.25)] cursor-pointer"
            >
              Resume Expedition
            </button>
          )}

          {kind === 'pause' && hud.hasCheckpoint && onRestartCheckpoint && (
            <button
              type="button"
              onClick={onRestartCheckpoint}
              className="w-full min-h-[44px] py-2.5 rounded-xl border border-[#22d3ee]/60 text-xs font-bold uppercase tracking-wider text-[#a5f3fc] hover:border-[#22d3ee] hover:text-white cursor-pointer"
              style={{ backgroundColor: 'rgba(14, 44, 68, 0.85)' }}
            >
              Return to Last Checkpoint <span className="hidden sm:inline">(R)</span>
            </button>
          )}

          {kind === 'defeat' && (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 rounded-xl font-display font-bold uppercase tracking-wider text-[#062033] bg-[#22d3ee] hover:bg-[#38e8ff] border-2 border-[#a5f3fc] shadow-[0_6px_20px_rgba(34,211,238,0.25)] cursor-pointer"
            >
              Try Again
            </button>
          )}

          <button
            type="button"
            data-testid="modal-armor-shop"
            onClick={onOpenArmorShop}
            className="w-full py-2.5 px-4 rounded-xl border border-purple-400/60 hover:border-[#22d3ee] text-xs font-bold uppercase tracking-wider text-purple-100 hover:text-[#a5f3fc] flex items-center justify-center gap-2 cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(30, 27, 75, 0.85)' }}
          >
            <ArmorIcon className="w-4 h-4" />
            <span>Armor Forge</span>
            <span className="flex items-center gap-1 ml-1 px-2 py-0.5 rounded-md bg-slate-900/75 text-purple-200 tabular-nums">
              <PurpleDiamondIcon className="w-3.5 h-3.5" />
              {walletDiamonds}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] py-2.5 rounded-xl border border-slate-600/80 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] cursor-pointer"
              style={{ backgroundColor: 'rgba(30, 41, 59, 0.92)' }}
            >
              {kind === 'pause' ? 'Full Restart' : 'Restart'}
            </button>
            <button
              type="button"
              onClick={onOpenLevels}
              className="min-h-[44px] py-2.5 rounded-xl border border-slate-600/80 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] cursor-pointer"
              style={{ backgroundColor: 'rgba(30, 41, 59, 0.92)' }}
            >
              Stages
            </button>
          </div>

          {kind === 'pause' && onToggleSpeedrunMode && (
            <div
              className="w-full py-2.5 px-3.5 rounded-xl border border-slate-600/80 flex items-center justify-between gap-3"
              style={{ backgroundColor: 'rgba(18, 28, 46, 0.9)' }}
            >
              <div className="flex items-center gap-2 text-left min-w-0">
                <StopwatchIcon className="w-4 h-4 text-[#22d3ee] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-100">
                    Speedrun Mode
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Millisecond timer &amp; chamber splits
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={speedrunMode}
                aria-label="Speedrun Mode"
                data-testid="pause-speedrun-toggle"
                onClick={onToggleSpeedrunMode}
                className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer"
                style={{
                  backgroundColor: speedrunMode
                    ? 'rgba(14, 116, 144, 0.92)'
                    : 'rgba(15, 23, 42, 0.95)',
                  borderColor: speedrunMode ? '#22d3ee' : 'rgba(100, 116, 139, 0.65)',
                }}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full transition-transform ${
                    speedrunMode ? 'translate-x-5.5 bg-[#a5f3fc]' : 'translate-x-1 bg-slate-400'
                  }`}
                />
              </button>
            </div>
          )}

          {kind === 'pause' && (onToggleMute || onOpenSettings) && (
            <div className="grid grid-cols-2 gap-2.5">
              {onToggleMute && (
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl border border-slate-600/80 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: 'rgba(30, 41, 59, 0.84)' }}
                >
                  <SoundIcon muted={muted} className="w-4 h-4 shrink-0" />
                  <span>{muted ? 'Unmute' : 'Mute'}</span>
                </button>
              )}
              {onOpenSettings && (
                <button
                  type="button"
                  data-testid="pause-open-settings"
                  onClick={onOpenSettings}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl border border-slate-600/80 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: 'rgba(30, 41, 59, 0.84)' }}
                >
                  <SettingsIcon className="w-4 h-4 shrink-0" />
                  <span>Settings</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="mt-0.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            Back to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}
