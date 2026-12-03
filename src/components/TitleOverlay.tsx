import React from 'react';
import { GRADE_META } from '../game/grading';
import { BIOME_ORDER, BIOMES, getLevelRubyCount, getLevelsByBiome, LEVELS } from '../game/levels';
import { formatElapsedTime } from '../game/storage';
import { BiomeId, ProgressMap } from '../game/types';
import {
  ArmorIcon,
  ClockIcon,
  DiamondIcon,
  PurpleDiamondIcon,
  RelicRushLogo,
  RubyIcon,
  SettingsIcon,
  SoundIcon,
  StarIcon,
  StopwatchIcon,
} from './GameIcons';

interface TitleOverlayProps {
  selectedLevelId: number;
  progress: ProgressMap;
  walletDiamonds: number;
  maxHearts: number;
  muted: boolean;
  speedrunMode: boolean;
  onSelectLevel: (levelId: number) => void;
  onStartGame: (levelId: number) => void;
  onOpenArmorShop: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  selectedLevelId,
  progress,
  walletDiamonds,
  maxHearts,
  muted,
  speedrunMode,
  onSelectLevel,
  onStartGame,
  onOpenArmorShop,
  onOpenSettings,
  onToggleMute,
}: TitleOverlayProps) {
  const selectedLevel = LEVELS.find((l) => l.id === selectedLevelId) ?? LEVELS[0];
  const activeBiome: BiomeId = selectedLevel.biome;
  const worldStages = getLevelsByBiome(activeBiome);
  const activeBiomeMeta = BIOMES[activeBiome];

  const totalStars = LEVELS.reduce((acc, l) => acc + (progress[l.id]?.stars ?? 0), 0);
  const maxStars = LEVELS.length * 3;
  const totalRubies = LEVELS.reduce(
    (acc, l) => acc + (progress[l.id]?.rubiesFound ?? (progress[l.id]?.rubyFound ? 1 : 0)),
    0,
  );
  const maxRubies = LEVELS.reduce((acc, l) => acc + getLevelRubyCount(l), 0);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(9,15,28,0.95) 0%, rgba(15,23,42,0.82) 42%, rgba(15,23,42,0.22) 70%, rgba(9,15,28,0.06) 100%)',
      }}
    >
      {/* Top-right compact audio button & expedition totals */}
      <div className="flex items-center justify-end gap-2 sm:gap-3 px-3 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-6 sm:pt-5 shrink-0">
        <div
          className="pointer-events-auto flex items-center gap-2.5 sm:gap-3 px-3 py-1.5 rounded-lg border border-slate-600/70 text-xs font-semibold tracking-wide text-slate-100 tabular-nums shadow-[inset_0_1px_0_rgba(148,163,184,0.16),0_6px_18px_rgba(2,6,23,0.6)]"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
        >
          <span className="flex items-center gap-1" title="Shop Diamonds">
            <PurpleDiamondIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="text-purple-200">{walletDiamonds}</span>
          </span>
          <span className="w-px h-3.5 bg-slate-600/60" />
          <span className="flex items-center gap-1" title="Total Expedition Stars">
            <StarIcon filled className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {totalStars}/{maxStars}
          </span>
          <span className="w-px h-3.5 bg-slate-600/60" />
          <span className="flex items-center gap-1" title="Secret Crimson Rubies">
            <RubyIcon active={totalRubies > 0} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {totalRubies}/{maxRubies}
          </span>
          {speedrunMode && (
            <>
              <span className="w-px h-3.5 bg-slate-600/60" />
              <span
                data-testid="title-speedrun-indicator"
                className="flex items-center gap-1 text-[#67e8f9] uppercase tracking-wider text-[10px] font-extrabold"
                title="Speedrun Mode Active"
              >
                <StopwatchIcon className="w-3.5 h-3.5 text-[#22d3ee]" />
                <span>Speedrun</span>
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          data-testid="open-settings-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenSettings();
          }}
          aria-label="Open settings"
          title="Settings"
          className="pointer-events-auto w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg border text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(148,163,184,0.16)]"
          style={{
            backgroundColor: speedrunMode ? 'rgba(14, 44, 68, 0.94)' : 'rgba(15, 23, 42, 0.92)',
            borderColor: speedrunMode ? 'rgba(34, 211, 238, 0.78)' : 'rgba(71, 85, 105, 0.7)',
            color: speedrunMode ? '#67e8f9' : undefined,
          }}
        >
          <SettingsIcon className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg border border-slate-600/70 text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(148,163,184,0.16)]"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
        >
          <SoundIcon muted={muted} className="w-4 h-4" />
        </button>
      </div>

      {/* Main Left-Third Title & 4-World x 3-Stage Selector */}
      <main className="flex-1 flex items-start sm:items-center px-3.5 sm:px-8 lg:px-12 py-2 overflow-y-auto">
        <div className="pointer-events-auto w-full max-w-[492px] mx-auto sm:mx-0 flex flex-col gap-2.5 sm:gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-0">
          {/* Bespoke Inline SVG Title Lockup */}
          <div className="flex flex-col items-start">
            <RelicRushLogo className="w-[196px] sm:w-[292px] h-auto -ml-1.5 sm:-ml-2 drop-shadow-[0_6px_18px_rgba(2,6,23,0.9)]" />
          </div>

          {/* 4-World Selector Tabs */}
          <div
            role="tablist"
            aria-label="Select Expedition World"
            className="grid grid-cols-2 gap-2"
          >
            {BIOME_ORDER.map((biomeId, worldIdx) => {
              const meta = BIOMES[biomeId];
              const stages = getLevelsByBiome(biomeId);
              const worldStars = stages.reduce((acc, s) => acc + (progress[s.id]?.stars ?? 0), 0);
              const isWorldActive = biomeId === activeBiome;

              return (
                <button
                  key={biomeId}
                  type="button"
                  role="tab"
                  aria-selected={isWorldActive}
                  data-testid={`world-tab-${biomeId}`}
                  onClick={() => onSelectLevel(stages[0].id)}
                  className="px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-0.5"
                  style={{
                    backgroundColor: isWorldActive ? 'rgba(30, 41, 59, 0.96)' : 'rgba(15, 23, 42, 0.86)',
                    borderColor: isWorldActive ? '#22d3ee' : `${meta.borderHex}55`,
                    boxShadow: isWorldActive
                      ? 'inset 0 1px 0 rgba(103,232,249,0.22), 0 6px 18px rgba(2,6,23,0.65)'
                      : 'none',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-[10px] font-bold uppercase tracking-widest"
                      style={{ color: meta.accentHex }}
                    >
                      World {worldIdx + 1}
                    </span>
                    <span className="flex items-center gap-0.5 text-[10px] font-bold text-slate-300 tabular-nums">
                      <StarIcon filled={worldStars > 0} className="w-3 h-3" />
                      {worldStars}/9
                    </span>
                  </div>
                  <span className="font-display font-bold text-xs sm:text-[13px] text-slate-50 truncate">
                    {meta.title}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-100/95 px-0.5 leading-snug hud-text-shadow">
            {activeBiomeMeta.tagline}
          </p>

          {/* 3 Stages inside the Active World */}
          <div role="listbox" aria-label={`${activeBiomeMeta.title} Stages`} className="flex flex-col gap-2">
            {worldStages.map((lvl) => {
              const isSelected = lvl.id === selectedLevel.id;
              const rec = progress[lvl.id];
              const stars = rec?.stars ?? 0;
              const stageMaxRubies = getLevelRubyCount(lvl);
              const rubiesFound = rec?.rubiesFound ?? (rec?.rubyFound ? 1 : 0);
              const diamondsDone = rec?.diamondsCollected ?? (rec?.completed ? lvl.requiredDiamonds : 0);

              return (
                <button
                  key={lvl.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-testid={`title-stage-${lvl.stageCode}`}
                  onClick={() => onSelectLevel(lvl.id)}
                  aria-label={`Select Stage ${lvl.stageCode}: ${lvl.name}`}
                  className="w-full p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2.5 sm:gap-3"
                  style={{
                    backgroundColor: isSelected ? 'rgba(30, 41, 59, 0.96)' : 'rgba(15, 23, 42, 0.88)',
                    borderColor: isSelected ? '#22d3ee' : `${activeBiomeMeta.borderHex}55`,
                    boxShadow: isSelected
                      ? 'inset 0 1px 0 rgba(103,232,249,0.22), 0 8px 22px rgba(2,6,23,0.68)'
                      : 'inset 0 1px 0 rgba(148,163,184,0.1)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border"
                        style={{
                          backgroundColor: activeBiomeMeta.badgeBg,
                          borderColor: `${activeBiomeMeta.borderHex}75`,
                          color: activeBiomeMeta.accentHex,
                        }}
                      >
                        Stage {lvl.stageCode}
                      </span>
                      <span className="font-display font-bold text-[15px] text-slate-50 truncate">
                        {lvl.name}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-slate-400 truncate mt-1">
                      {lvl.subtitle.replace(/\s*·\s*\d+\s*Diamonds$/i, '')}
                    </p>
                    <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-300 tabular-nums">
                      <span className="flex items-center gap-1" title="Cyan Diamonds Collected / Required">
                        <DiamondIcon className="w-3.5 h-3.5" />
                        {diamondsDone}/{lvl.requiredDiamonds}
                      </span>
                      <span
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded border"
                        style={{
                          backgroundColor: rubiesFound > 0 ? 'rgba(136, 19, 55, 0.4)' : 'rgba(15, 23, 42, 0.7)',
                          borderColor: rubiesFound >= stageMaxRubies ? 'rgba(251, 113, 133, 0.7)' : 'rgba(71, 85, 105, 0.6)',
                        }}
                        title="Secret Crimson Rubies"
                      >
                        <RubyIcon active={rubiesFound > 0} className="w-3 h-3" />
                        <span className={rubiesFound > 0 ? 'text-[#fda4af] font-bold' : 'text-slate-400'}>
                          {rubiesFound}/{stageMaxRubies}
                        </span>
                      </span>
                      {rec?.bestMoves != null ? (
                        <span className="text-[#67e8f9]">Best: {rec.bestMoves}m</span>
                      ) : (
                        <span className="text-slate-400">Par: {lvl.parMoves}m</span>
                      )}
                      {rec?.bestTimeSec != null && (
                        <span
                          data-testid={`title-stage-best-time-${lvl.stageCode}`}
                          className="flex items-center gap-1 text-[#a5f3fc]"
                          title="Best Clear Time"
                        >
                          <ClockIcon className="w-3 h-3 text-[#22d3ee]" />
                          {formatElapsedTime(rec.bestTimeSec)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {rec?.bestGrade && (
                      <span
                        data-testid={`title-stage-grade-${lvl.stageCode}`}
                        className="font-display text-sm font-bold"
                        style={{ color: GRADE_META[rec.bestGrade].primaryHex }}
                        title={`Best Efficiency Grade: ${rec.bestGrade}`}
                      >
                        {rec.bestGrade}
                      </span>
                    )}
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3].map((n) => (
                        <StarIcon key={n} filled={stars >= n} className="w-4 h-4" />
                      ))}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Primary Electric Cyan CTA + Explorer Armor Shop Button */}
          <div className="pt-0.5 sm:pt-1 flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={() => onStartGame(selectedLevel.id)}
              className="flex-1 min-h-[48px] py-3 px-4 sm:px-5 rounded-xl font-display font-bold text-sm sm:text-base tracking-wider uppercase text-[#062033] bg-[#22d3ee] hover:bg-[#38e8ff] active:translate-y-[1px] border-2 border-[#a5f3fc] shadow-[0_6px_24px_rgba(34,211,238,0.28)] transition-colors cursor-pointer"
            >
              Enter Stage {selectedLevel.stageCode}
            </button>
            <button
              type="button"
              data-testid="open-armor-shop"
              onClick={onOpenArmorShop}
              className="min-h-[48px] py-3 px-3.5 sm:px-4 rounded-xl border border-slate-500/80 hover:border-[#22d3ee] text-slate-100 hover:text-[#a5f3fc] font-display font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(148,163,184,0.18),0_6px_18px_rgba(2,6,23,0.6)] shrink-0"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.94)' }}
              title={`Open Armor Forge (${maxHearts} Max HP)`}
            >
              <ArmorIcon className="w-4.5 h-4.5" />
              <span>Armor</span>
            </button>
          </div>
        </div>
      </main>

      {/* Single flat borderless control-hint line on desktop */}
      <footer className="hidden md:flex px-8 pb-4 items-center justify-between text-[12px] text-slate-300/85 hud-text-shadow">
        <span>WASD Move · Space Tool · 1-4 Swap · Z Undo · R Checkpoint · M Map · Esc Pause</span>
      </footer>
    </div>
  );
}
