import React, { useEffect, useRef, useState } from 'react';
import { DpadController } from '../game/dpadController';
import { BIOMES } from '../game/levels';
import {
  formatSignedMsDelta,
  formatSpeedrunTime,
  getCumulativeSplitsMs,
} from '../game/speedrun';
import { formatElapsedTime } from '../game/storage';
import {
  ChamberSplit,
  Direction,
  HudState,
  MinimapSnapshot,
  RelicBannerInfo,
  ToolId,
} from '../game/types';
import {
  ArrowChevron,
  ClockIcon,
  DiamondIcon,
  FreezeIcon,
  HeartIcon,
  HookIcon,
  KeyIcon,
  MalletIcon,
  MapIcon,
  PauseIcon,
  PhaseBootsIcon,
  PurpleDiamondIcon,
  RestartIcon,
  RubyIcon,
  SettingsIcon,
  SoundIcon,
  StopwatchIcon,
  UndoIcon,
} from './GameIcons';
import { Minimap } from './Minimap';
import { SpeedrunClock } from './SpeedrunClock';

interface GameHudProps {
  hud: HudState;
  walletDiamonds: number;
  minimap: MinimapSnapshot | null;
  showMinimap: boolean;
  relicBanner: RelicBannerInfo | null;
  muted: boolean;
  showDpad: boolean;
  speedrunMode: boolean;
  speedrunSplits: ChamberSplit[];
  isPlaying: boolean;
  getLiveElapsedMs?: () => number;
  onUndo: () => void;
  onRestartCheckpoint: () => void;
  onToggleMinimap: () => void;
  onOpenLevels: () => void;
  onOpenSettings: () => void;
  onClearSplits: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onToggleDpad: () => void;
  onDpadStep: (dir: Direction) => void;
  onSelectTool: (tool: ToolId) => void;
  onUseTool: () => void;
}

const TOOL_META: Array<{ id: ToolId; keyNum: string; label: string; shortLabel: string; chapterHint: string }> = [
  { id: 'mallet', keyNum: '1', label: 'Mystic Mallet', shortLabel: 'Mallet', chapterHint: '1-2' },
  { id: 'hook', keyNum: '2', label: 'Grappling Hook', shortLabel: 'Hook', chapterHint: '2-2' },
  { id: 'freeze', keyNum: '3', label: 'Freeze Hammer', shortLabel: 'Freeze', chapterHint: '3-2' },
  { id: 'phase', keyNum: '4', label: 'Phase Boots', shortLabel: 'Phase', chapterHint: '4-1' },
];

function renderToolIcon(tool: ToolId, className = 'w-5 h-5') {
  if (tool === 'mallet') return <MalletIcon className={className} />;
  if (tool === 'hook') return <HookIcon className={className} />;
  if (tool === 'freeze') return <FreezeIcon className={className} />;
  return <PhaseBootsIcon className={className} />;
}

function getBossAccent(archetype: string) {
  if (archetype === 'serpent_idol') {
    return {
      border: 'rgba(52, 211, 153, 0.8)',
      title: '#a7f3d0',
      pip: '#10b981',
      pipBorder: '#a7f3d0',
      badgeBg: 'rgba(6, 78, 59, 0.55)',
      badgeText: '#6ee7b7',
    };
  }
  if (archetype === 'citadel_warden') {
    return {
      border: 'rgba(251, 113, 133, 0.82)',
      title: '#fecdd3',
      pip: '#f43f5e',
      pipBorder: '#fecdd3',
      badgeBg: 'rgba(136, 19, 55, 0.55)',
      badgeText: '#fda4af',
    };
  }
  if (archetype === 'frost_leviathan') {
    return {
      border: 'rgba(56, 189, 248, 0.82)',
      title: '#bae6fd',
      pip: '#38bdf8',
      pipBorder: '#e0f2fe',
      badgeBg: 'rgba(12, 74, 110, 0.55)',
      badgeText: '#7dd3fc',
    };
  }
  return {
    border: 'rgba(251, 146, 60, 0.78)',
    title: '#fed7aa',
    pip: '#f97316',
    pipBorder: '#fde68a',
    badgeBg: 'rgba(124, 45, 18, 0.55)',
    badgeText: '#fdba74',
  };
}

export function GameHud({
  hud,
  walletDiamonds,
  minimap,
  showMinimap,
  relicBanner,
  muted,
  showDpad,
  speedrunMode,
  speedrunSplits,
  isPlaying,
  getLiveElapsedMs,
  onUndo,
  onRestartCheckpoint,
  onToggleMinimap,
  onOpenLevels,
  onOpenSettings,
  onClearSplits,
  onPause,
  onToggleMute,
  onToggleDpad,
  onDpadStep,
  onSelectTool,
  onUseTool,
}: GameHudProps) {
  const biomeMeta = BIOMES[hud.biome];
  const [bossHintExpanded, setBossHintExpanded] = useState(false);
  const [splitsExpanded, setSplitsExpanded] = useState(true);
  const [mobileSplitsOpen, setMobileSplitsOpen] = useState(false);
  const liveClockActive = speedrunMode && isPlaying && hud.status === 'playing';
  const cumulativeCompletedMs = getCumulativeSplitsMs(speedrunSplits);

  const dpadControllerRef = useRef<DpadController | null>(null);
  if (!dpadControllerRef.current) {
    dpadControllerRef.current = new DpadController(onDpadStep);
  }
  dpadControllerRef.current.setOnStep(onDpadStep);

  useEffect(() => {
    setBossHintExpanded(false);
  }, [hud.levelId, hud.boss?.phase]);

  // Always cancel any held D-Pad repeat if D-Pad hides, game stops playing, window blurs, or pointer lifts anywhere
  useEffect(() => {
    const controller = dpadControllerRef.current;
    if (!showDpad || hud.status !== 'playing') {
      controller?.cancel();
    }
  }, [showDpad, hud.status]);

  useEffect(() => {
    const cancelDpad = () => dpadControllerRef.current?.cancel();
    window.addEventListener('blur', cancelDpad);
    window.addEventListener('pointerup', cancelDpad);
    window.addEventListener('pointercancel', cancelDpad);
    document.addEventListener('visibilitychange', cancelDpad);
    return () => {
      cancelDpad();
      window.removeEventListener('blur', cancelDpad);
      window.removeEventListener('pointerup', cancelDpad);
      window.removeEventListener('pointercancel', cancelDpad);
      document.removeEventListener('visibilitychange', cancelDpad);
    };
  }, []);

  const handleDpadPointerDown = (dir: Direction) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dpadControllerRef.current?.startPress(dir, e.pointerId);
  };

  const handleDpadPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    dpadControllerRef.current?.endPress(e.pointerId);
  };

  const handleMobileActionPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hud.activeTool) return;
    onUseTool();
  };

  const utilBtnClass =
    'pointer-events-auto w-10 h-10 flex items-center justify-center rounded-lg border border-slate-600/75 text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] active:scale-95 transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(148,163,184,0.16),0_4px_14px_rgba(2,6,23,0.55)]';

  const mobileUtilBtnClass =
    'pointer-events-auto w-9 h-9 flex items-center justify-center rounded-lg border border-slate-600/70 text-slate-100 active:scale-95 transition-transform cursor-pointer';

  const mobileDpadBtnClass =
    'touch-none w-11 h-11 rounded-xl border border-slate-400/50 text-slate-100 active:border-[#22d3ee] active:bg-[#0e3048] flex items-center justify-center active:scale-95 transition-transform cursor-pointer select-none shadow-[inset_0_1px_0_rgba(148,163,184,0.18)]';

  const desktopDpadBtnClass =
    'touch-none w-11 h-11 rounded-xl border border-slate-500/65 text-slate-100 hover:border-[#22d3ee]/80 active:border-[#22d3ee] flex items-center justify-center active:scale-95 transition-transform cursor-pointer select-none shadow-[inset_0_1px_0_rgba(148,163,184,0.18)]';

  const heartSizeClass = hud.maxHearts > 5 ? 'w-4 h-4 sm:w-4.5 sm:h-4.5' : 'w-4.5 h-4.5 sm:w-5.5 sm:h-5.5';
  const compassColor =
    hud.compassTargetKind === 'portal'
      ? '#34d399'
      : hud.compassTargetKind === 'boss'
        ? '#fb923c'
        : '#22d3ee';
  const compassBorderColor =
    hud.compassTargetKind === 'portal'
      ? 'rgba(52, 211, 153, 0.72)'
      : hud.compassTargetKind === 'boss'
        ? 'rgba(251, 146, 60, 0.78)'
        : 'rgba(34, 211, 238, 0.58)';
  const compassLabel =
    hud.compassTargetKind === 'portal' ? 'Exit' : hud.compassTargetKind === 'boss' ? 'Boss' : 'Gem';
  const bossActive = Boolean(hud.boss && !hud.boss.defeated);
  const activeToolMeta = TOOL_META.find((t) => t.id === hud.activeTool) ?? null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
      {/* Subtle dark atmospheric edge vignette framing the torchlit exploration window */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(6, 10, 20, 0) 56%, rgba(6, 10, 20, 0.48) 100%)',
        }}
      />

      {/* Peripheral crimson damage flash vignette */}
      {hud.hurtFlash && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 92px 30px rgba(244, 63, 94, 0.58)',
          }}
        />
      )}

      {/* ===================================================================== */}
      {/* MOBILE TOP HUD (< 768px): Ultra-Compact Single Dock + Slim Boss Strip */}
      {/* ===================================================================== */}
      <div className="md:hidden relative flex flex-col px-2 pt-[max(0.375rem,env(safe-area-inset-top))]">
        {/* Unified 2-Line Compact Top Bar (~64px total) */}
        <div
          className="pointer-events-auto rounded-xl border px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(148,163,184,0.16),0_6px_18px_rgba(2,6,23,0.72)]"
          style={{
            backgroundColor: 'rgba(13, 20, 36, 0.9)',
            borderColor: `${biomeMeta.borderHex}70`,
          }}
        >
          {/* Line 1: Stage Title + 4 Essential Action Icons */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-baseline gap-1.5">
              <span
                className="text-[11px] font-extrabold uppercase tracking-wider shrink-0"
                style={{ color: biomeMeta.accentHex }}
              >
                {hud.stageCode}
              </span>
              <span className="font-display font-bold text-[13px] text-slate-50 truncate">
                {hud.levelName}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                disabled={!hud.canUndo}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onUndo();
                }}
                aria-label="Undo move"
                className={`${mobileUtilBtnClass} ${!hud.canUndo ? 'opacity-35 cursor-not-allowed' : ''}`}
                style={{ backgroundColor: 'rgba(24, 34, 56, 0.9)' }}
              >
                <UndoIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestartCheckpoint();
                }}
                aria-label={hud.hasCheckpoint ? 'Restart to checkpoint' : 'Restart stage'}
                className={mobileUtilBtnClass}
                style={{ backgroundColor: 'rgba(24, 34, 56, 0.9)' }}
              >
                <RestartIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="mobile-minimap-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMinimap();
                }}
                aria-label={showMinimap ? 'Hide minimap' : 'Show minimap'}
                className={mobileUtilBtnClass}
                style={{
                  backgroundColor: showMinimap ? 'rgba(14, 48, 72, 0.95)' : 'rgba(24, 34, 56, 0.9)',
                  borderColor: showMinimap ? '#22d3ee' : undefined,
                  color: showMinimap ? '#67e8f9' : undefined,
                }}
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                  <line x1="9" y1="3" x2="9" y2="18" />
                  <line x1="15" y1="6" x2="15" y2="21" />
                </svg>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                aria-label="Pause game"
                className={mobileUtilBtnClass}
                style={{ backgroundColor: 'rgba(24, 34, 56, 0.9)' }}
              >
                <PauseIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Line 2: Single Unwrapped Telemetry Strip + Integrated Mini Compass */}
          <div className="flex items-center justify-between gap-1.5 mt-1 pt-1 border-t border-slate-700/60 tabular-nums text-[11px] font-bold">
            <div className="flex items-center gap-2 min-w-0 overflow-hidden">
              {/* Hearts */}
              <div
                data-testid="mobile-hearts-bar"
                className="flex items-center gap-0.5 shrink-0"
                aria-label={`Hearts: ${hud.hearts} of ${hud.maxHearts}`}
              >
                {hud.maxHearts <= 5 ? (
                  Array.from({ length: hud.maxHearts }, (_, idx) => (
                    <HeartIcon key={idx} filled={hud.hearts >= idx + 1} className="w-3.5 h-3.5" />
                  ))
                ) : (
                  <span className="flex items-center gap-0.5 text-[#fda4af]">
                    <HeartIcon filled className="w-3.5 h-3.5" />
                    {hud.hearts}/{hud.maxHearts}
                  </span>
                )}
              </div>

              {/* Cyan Diamonds */}
              <span
                className="flex items-center gap-0.5 shrink-0"
                style={{ color: hud.portalOpen ? '#34d399' : '#cffafe' }}
                aria-label={`Diamonds: ${hud.diamondsCollected} of ${hud.requiredDiamonds}`}
              >
                <DiamondIcon className="w-3.5 h-3.5" />
                {hud.diamondsCollected}/{hud.requiredDiamonds}
              </span>

              {/* Secret Rubies */}
              {hud.totalRubies > 0 && (
                <span
                  className="flex items-center gap-0.5 text-[#fda4af] shrink-0"
                  aria-label={`Secret Rubies: ${hud.rubiesCollected} of ${hud.totalRubies}`}
                >
                  <RubyIcon active={hud.rubiesCollected > 0} className="w-3.5 h-3.5" />
                  {hud.rubiesCollected}/{hud.totalRubies}
                </span>
              )}

              {/* Held Keys (inline only when held) */}
              {hud.keys.bronze > 0 && (
                <span className="flex items-center gap-0.5 text-[#f2a05e] shrink-0">
                  <KeyIcon color="bronze" className="w-3.5 h-3.5" />
                  {hud.keys.bronze}
                </span>
              )}
              {hud.keys.silver > 0 && (
                <span className="flex items-center gap-0.5 text-slate-200 shrink-0">
                  <KeyIcon color="silver" className="w-3.5 h-3.5" />
                  {hud.keys.silver}
                </span>
              )}
              {hud.keys.gold > 0 && (
                <span className="flex items-center gap-0.5 text-[#ffd24c] shrink-0">
                  <KeyIcon color="gold" className="w-3.5 h-3.5" />
                  {hud.keys.gold}
                </span>
              )}

              {/* Compact Switch Polarity */}
              {hud.hasSwitches && (
                <span
                  className="flex items-center gap-1 shrink-0 text-[10px] uppercase tracking-wider"
                  style={{ color: hud.switchPolarity === 'amber' ? '#fcd34d' : '#a5b4fc' }}
                >
                  <span
                    className="inline-block w-2 h-2 rotate-45 border"
                    style={{
                      backgroundColor: hud.switchPolarity === 'amber' ? '#f59e0b' : '#818cf8',
                      borderColor: hud.switchPolarity === 'amber' ? '#fef08a' : '#e0e7ff',
                    }}
                  />
                  {hud.switchPolarity === 'amber' ? 'Amb' : 'Ind'}
                </span>
              )}
            </div>

            {/* Right: Timer + Compact Rotating Compass */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="mobile-hud-timer"
                className={`flex items-center gap-0.5 ${
                  speedrunMode ? 'text-[#67e8f9] font-mono text-[10.5px]' : 'text-[#cffafe]'
                }`}
                aria-label={`Elapsed time: ${
                  speedrunMode
                    ? formatSpeedrunTime(hud.elapsedMs)
                    : formatElapsedTime(hud.elapsedSeconds)
                }`}
              >
                {speedrunMode ? (
                  <>
                    <StopwatchIcon className="w-3 h-3 text-[#22d3ee] shrink-0" />
                    <SpeedrunClock
                      testId="mobile-speedrun-timer"
                      fallbackMs={hud.elapsedMs}
                      active={liveClockActive}
                      getLiveElapsedMs={getLiveElapsedMs}
                      className="min-w-[58px] text-right"
                    />
                  </>
                ) : (
                  <>
                    <ClockIcon className="w-3 h-3 text-[#22d3ee]" />
                    {formatElapsedTime(hud.elapsedSeconds)}
                  </>
                )}
              </span>

              <div
                className="relative w-6 h-6 rounded-full border flex items-center justify-center"
                style={{
                  backgroundColor: 'rgba(9, 15, 28, 0.96)',
                  borderColor: compassBorderColor,
                }}
                aria-label={`Compass pointing to ${compassLabel}`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-4.5 h-4.5 transition-transform duration-150"
                  style={{ transform: `rotate(${hud.compassAngleDeg}deg)` }}
                  aria-hidden="true"
                >
                  <polygon points="12,2.5 15.4,12 12,10.2 8.6,12" fill={compassColor} />
                  <polygon points="12,21.5 14.5,12.5 12,14 9.5,12.5" fill="#475569" />
                  <circle cx="12" cy="12" r="2" fill="#f8fafc" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Ultra-Slim Mobile Boss Strip (tappable to expand full hint if needed) */}
        {hud.boss && !hud.boss.defeated && (() => {
          const b = hud.boss;
          const accent = getBossAccent(b.archetype);
          const isDanger = b.attackState === 'telegraph' || b.attackState === 'strike';
          const isStunned = b.attackState === 'stunned';
          const badgeText = isDanger
            ? 'DODGE!'
            : isStunned
              ? 'Stunned'
              : b.coreGuarded
                ? 'Guarded'
                : b.fury
                  ? 'FURY!'
                  : b.vulnerable
                    ? 'Exposed'
                    : `P${b.phase}`;
          const badgeBg = isDanger
            ? 'rgba(159, 18, 57, 0.75)'
            : isStunned
              ? 'rgba(120, 53, 15, 0.65)'
              : b.coreGuarded
                ? 'rgba(124, 45, 18, 0.65)'
                : b.fury
                  ? 'rgba(153, 27, 27, 0.78)'
                  : b.vulnerable
                    ? 'rgba(14, 116, 144, 0.45)'
                    : accent.badgeBg;
          const badgeBorder = isDanger
            ? 'rgba(251, 113, 133, 0.95)'
            : isStunned
              ? 'rgba(251, 191, 36, 0.85)'
              : b.coreGuarded
                ? 'rgba(251, 146, 60, 0.85)'
                : b.fury
                  ? 'rgba(248, 113, 113, 0.95)'
                  : b.vulnerable
                    ? 'rgba(34, 211, 238, 0.75)'
                    : accent.border;
          const badgeColor = isDanger
            ? '#ffe4e6'
            : isStunned
              ? '#fde68a'
              : b.coreGuarded
                ? '#fed7aa'
                : b.fury
                  ? '#fecaca'
                  : b.vulnerable
                    ? '#a5f3fc'
                    : accent.badgeText;
          const fillHex = b.fury ? '#f43f5e' : b.vulnerable ? '#22d3ee' : accent.pip;
          return (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-boss-hud-bar"
              onClick={() => setBossHintExpanded((v) => !v)}
              className="pointer-events-auto mt-1 w-full rounded-lg border px-2.5 py-1 text-left shadow-[0_6px_18px_rgba(2,6,23,0.72)] cursor-pointer transition-colors"
              style={{
                backgroundColor: isDanger
                  ? 'rgba(38, 12, 24, 0.94)'
                  : b.fury
                    ? 'rgba(30, 12, 22, 0.93)'
                    : 'rgba(13, 18, 30, 0.92)',
                borderColor: isDanger
                  ? 'rgba(251, 113, 133, 0.95)'
                  : b.fury
                    ? 'rgba(244, 63, 94, 0.88)'
                    : b.vulnerable
                      ? 'rgba(34, 211, 238, 0.9)'
                      : accent.border,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span
                    className="font-display font-extrabold text-[11px] tracking-wide uppercase truncate"
                    style={{ color: accent.title }}
                  >
                    {b.name}
                  </span>
                  <div
                    className="flex items-center gap-0.5 flex-1 max-w-[92px] shrink-0"
                    aria-label={`Boss HP: ${b.sealsRemaining} of ${b.maxSeals}`}
                  >
                    {Array.from({ length: b.maxSeals }, (_, i) => i + 1).map((idx) => {
                      const intact = idx <= b.sealsRemaining;
                      return (
                        <span
                          key={idx}
                          className="h-1.5 flex-1 rounded-[1.5px] transition-colors"
                          style={{
                            backgroundColor: intact ? fillHex : 'rgba(30, 41, 59, 0.85)',
                          }}
                        />
                      );
                    })}
                  </div>
                  <span
                    data-testid="mobile-boss-hp-value"
                    className="text-[10px] font-mono font-bold tabular-nums text-slate-200 shrink-0"
                  >
                    {b.sealsRemaining}/{b.maxSeals}
                  </span>
                </div>
                <span
                  data-testid="mobile-boss-state-badge"
                  className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 ${
                    isDanger || b.fury ? 'animate-pulse' : ''
                  }`}
                  style={{
                    backgroundColor: badgeBg,
                    borderColor: badgeBorder,
                    color: badgeColor,
                  }}
                >
                  {badgeText}
                </span>
              </div>
              <p
                className={`text-[10.5px] font-medium text-slate-200/95 leading-snug mt-0.5 ${
                  bossHintExpanded ? '' : 'truncate'
                }`}
              >
                {b.objectiveHint}
              </p>
            </button>
          );
        })()}

        {/* Mobile Awakened Portal Banner (cleanly tucked at top, never fighting bottom controls) */}
        {hud.portalOpen && (
          <div className="flex justify-center mt-1">
            <div
              className="px-2.5 py-0.5 rounded-md border border-[#34d399]/75 text-[10.5px] font-bold tracking-wide text-[#a7f3d0] shadow-[0_0_14px_rgba(52,211,153,0.22)]"
              style={{ backgroundColor: 'rgba(6, 42, 34, 0.92)' }}
            >
              Exit Portal Open
            </div>
          </div>
        )}

        {/* Mobile Speedrun Splits Chip & Drawer + Floating Minimap Row */}
        {(speedrunMode || showMinimap) && (
          <div className="mt-1.5 flex items-start justify-between gap-2">
            {speedrunMode ? (
              <div className="pointer-events-auto flex flex-col items-start max-w-[218px]">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="mobile-splits-toggle"
                  aria-expanded={mobileSplitsOpen}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setMobileSplitsOpen((v) => !v);
                  }}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#22d3ee]/60 text-[10px] font-bold text-[#a5f3fc] shadow-[0_4px_14px_rgba(2,6,23,0.65)] tabular-nums cursor-pointer"
                  style={{ backgroundColor: 'rgba(10, 22, 40, 0.92)' }}
                >
                  <StopwatchIcon className="w-3 h-3 text-[#22d3ee] shrink-0" />
                  <span className="uppercase tracking-wider">Splits ({speedrunSplits.length})</span>
                  {speedrunSplits.length > 0 && (
                    <span className="font-mono text-slate-100">
                      {formatSpeedrunTime(cumulativeCompletedMs)}
                    </span>
                  )}
                </button>

                {mobileSplitsOpen && (
                  <div
                    data-testid="mobile-splits-drawer"
                    className="mt-1 w-[212px] rounded-xl border border-slate-600/80 p-2 text-[10.5px] tabular-nums shadow-[0_10px_28px_rgba(2,6,23,0.82)]"
                    style={{ backgroundColor: 'rgba(11, 18, 34, 0.96)' }}
                  >
                    {speedrunSplits.length === 0 ? (
                      <p className="text-slate-400 text-left leading-snug">
                        Complete chambers to log millisecond splits.
                      </p>
                    ) : (
                      <ul className="max-h-28 overflow-y-auto divide-y divide-slate-800/80">
                        {speedrunSplits.slice(-5).map((s) => {
                          const deltaClass =
                            s.deltaMs == null
                              ? 'text-[#67e8f9]'
                              : s.deltaMs < 0
                                ? 'text-emerald-300'
                                : s.deltaMs > 0
                                  ? 'text-amber-300'
                                  : 'text-slate-300';
                          return (
                            <li key={s.id} className="flex items-center justify-between gap-1.5 py-1">
                              <span className="font-bold text-[#22d3ee] shrink-0">{s.stageCode}</span>
                              <span className="truncate text-slate-200 flex-1 text-left">{s.levelName}</span>
                              <span className={`font-mono text-[9.5px] font-semibold shrink-0 ${deltaClass}`}>
                                {s.deltaMs == null ? 'PB' : formatSignedMsDelta(s.deltaMs)}
                              </span>
                              <span className="font-mono font-bold text-slate-100 shrink-0">
                                {formatSpeedrunTime(s.splitMs)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {speedrunSplits.length > 0 && (
                      <div className="mt-1.5 pt-1.5 border-t border-slate-700/70 flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold text-[#a5f3fc]">
                          Run {formatSpeedrunTime(cumulativeCompletedMs)}
                        </span>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onClearSplits();
                          }}
                          className="text-[9.5px] font-bold uppercase tracking-wider text-slate-300 hover:text-rose-300 cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div />
            )}

            {showMinimap && (
              <div className="shrink-0">
                <Minimap data={minimap} biome={hud.biome} onToggle={onToggleMinimap} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* DESKTOP TOP HUD (>= 768px): Full Spacious Explorer Bar                */}
      {/* ===================================================================== */}
      <div className="hidden md:flex relative flex-col">
        <div className="relative flex flex-row items-start justify-between gap-2 p-4">
          <div className="flex items-start gap-2">
            {/* Top-Left Carved Slate Status Bar subtly tinted to Active Biome */}
            <div
              className="pointer-events-auto flex flex-wrap items-center justify-start gap-x-3 gap-y-1 px-4 py-2.5 rounded-xl border shadow-[inset_0_1px_0_rgba(148,163,184,0.18),0_8px_22px_rgba(2,6,23,0.68)]"
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                borderColor: `${biomeMeta.borderHex}80`,
              }}
            >
              {/* Biome + Level Title */}
              <div className="flex flex-col leading-tight pr-2.5 border-r border-slate-700/80">
                <span
                  className="text-[10px] font-bold uppercase tracking-widest"
                  style={{ color: biomeMeta.accentHex }}
                >
                  {biomeMeta.title}
                </span>
                <span className="font-display font-bold text-[15px] text-slate-50">
                  {hud.stageCode} · {hud.levelName}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Hearts (4 to 8 sockets depending on equipped Armor) */}
                <div
                  data-testid="hearts-bar"
                  className="flex items-center gap-0.5"
                  aria-label={`Hearts: ${hud.hearts} of ${hud.maxHearts}`}
                >
                  {Array.from({ length: hud.maxHearts }, (_, idx) => {
                    const n = idx + 1;
                    return <HeartIcon key={n} filled={hud.hearts >= n} className={heartSizeClass} />;
                  })}
                </div>

                {/* Required Cyan Diamonds, Persistent Purple Diamond Wallet & Secret Rubies */}
                <div className="flex items-center gap-2 tabular-nums">
                  <div
                    className="flex items-center gap-1"
                    title="Required Cyan Diamonds"
                    aria-label={`Diamonds: ${hud.diamondsCollected} of ${hud.requiredDiamonds}`}
                  >
                    <DiamondIcon className="w-4.5 h-4.5" />
                    <span
                      className="font-bold text-base hud-text-shadow"
                      style={{ color: hud.portalOpen ? '#34d399' : '#cffafe' }}
                    >
                      {hud.diamondsCollected}/{hud.requiredDiamonds}
                    </span>
                  </div>

                  <div
                    data-testid="hud-wallet"
                    className="flex items-center gap-1"
                    title="Shop Diamonds (Purple Diamonds +1, Rubies +5)"
                    aria-label={`Shop Diamonds: ${walletDiamonds}`}
                  >
                    <PurpleDiamondIcon className="w-4.5 h-4.5" />
                    <span className="font-bold text-sm text-purple-200 hud-text-shadow">
                      {walletDiamonds}
                    </span>
                  </div>

                  {hud.totalRubies > 0 && (
                    <div
                      className="flex items-center gap-1"
                      title="Secret Crimson Rubies (+5 Shop Diamonds)"
                      aria-label={`Secret Rubies: ${hud.rubiesCollected} of ${hud.totalRubies}`}
                    >
                      <RubyIcon active={hud.rubiesCollected > 0} className="w-4.5 h-4.5" />
                      <span className="font-bold text-sm text-[#fda4af] hud-text-shadow">
                        {hud.rubiesCollected}/{hud.totalRubies}
                      </span>
                    </div>
                  )}
                </div>

                {/* Held Keys */}
                {(hud.keys.bronze > 0 || hud.keys.silver > 0 || hud.keys.gold > 0) && (
                  <div className="flex items-center gap-1.5 pl-2 border-l border-slate-700/80 tabular-nums">
                    {hud.keys.bronze > 0 && (
                      <span className="flex items-center gap-0.5 text-xs font-bold text-[#f2a05e]">
                        <KeyIcon color="bronze" className="w-4 h-4" />
                        {hud.keys.bronze}
                      </span>
                    )}
                    {hud.keys.silver > 0 && (
                      <span className="flex items-center gap-0.5 text-xs font-bold text-slate-200">
                        <KeyIcon color="silver" className="w-4 h-4" />
                        {hud.keys.silver}
                      </span>
                    )}
                    {hud.keys.gold > 0 && (
                      <span className="flex items-center gap-0.5 text-xs font-bold text-[#ffd24c]">
                        <KeyIcon color="gold" className="w-4 h-4" />
                        {hud.keys.gold}
                      </span>
                    )}
                  </div>
                )}

                {/* Switch Gate Polarity Indicator */}
                {hud.hasSwitches && (
                  <div
                    data-testid="switch-polarity-hud"
                    className="flex items-center gap-1.5 pl-2 border-l border-slate-700/80"
                    title={
                      hud.switchPolarity === 'amber'
                        ? 'Polarity: Amber Gates Raised · Indigo Gates Open'
                        : 'Polarity: Indigo Gates Raised · Amber Gates Open'
                    }
                  >
                    <span
                      className="inline-block w-2.5 h-2.5 rotate-45 border"
                      style={{
                        backgroundColor: hud.switchPolarity === 'amber' ? '#f59e0b' : '#818cf8',
                        borderColor: hud.switchPolarity === 'amber' ? '#fef08a' : '#e0e7ff',
                      }}
                    />
                    <span
                      className="text-xs font-extrabold uppercase tracking-wider"
                      style={{ color: hud.switchPolarity === 'amber' ? '#fcd34d' : '#a5b4fc' }}
                    >
                      {hud.switchPolarity === 'amber' ? 'Amber' : 'Indigo'}
                    </span>
                  </div>
                )}

                {/* Moves & Real-Time Timer Readout */}
                <div className="flex items-center gap-2.5 pl-2 border-l border-slate-700/80 tabular-nums">
                  <div className="flex items-baseline gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Moves</span>
                    <span className="font-bold text-base text-slate-100">{hud.moves}</span>
                  </div>
                  <div
                    data-testid="hud-timer"
                    className="flex items-center gap-1.5 pl-2 border-l border-slate-700/70"
                    title={speedrunMode ? 'Speedrun Millisecond Timer' : 'Elapsed Stage Time'}
                    aria-label={`Elapsed time: ${
                      speedrunMode
                        ? formatSpeedrunTime(hud.elapsedMs)
                        : formatElapsedTime(hud.elapsedSeconds)
                    }`}
                  >
                    {speedrunMode ? (
                      <>
                        <StopwatchIcon className="w-4 h-4 text-[#22d3ee] shrink-0" />
                        <SpeedrunClock
                          testId="speedrun-hud-timer"
                          fallbackMs={hud.elapsedMs}
                          active={liveClockActive}
                          getLiveElapsedMs={getLiveElapsedMs}
                          className="font-mono font-bold text-[15px] text-[#67e8f9] min-w-[82px]"
                        />
                      </>
                    ) : (
                      <>
                        <ClockIcon className="w-4 h-4 text-[#22d3ee]" />
                        <span className="font-bold text-base text-[#cffafe]">
                          {formatElapsedTime(hud.elapsedSeconds)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Sleek Rotating Compass Dial */}
            <div
              data-testid="compass-hud"
              title={
                hud.compassTargetKind === 'portal'
                  ? 'Compass: Awakened Exit Portal'
                  : hud.compassTargetKind === 'boss'
                    ? `Compass: ${hud.boss?.name ?? 'Temple Guardian'}`
                    : 'Compass: Nearest Cyan Diamond'
              }
              aria-label={
                hud.compassTargetKind === 'portal'
                  ? 'Compass pointing to awakened exit portal'
                  : hud.compassTargetKind === 'boss'
                    ? 'Compass pointing to temple guardian boss'
                    : 'Compass pointing to nearest required diamond'
              }
              className="pointer-events-auto shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl border shadow-[inset_0_1px_0_rgba(148,163,184,0.18),0_8px_20px_rgba(2,6,23,0.65)]"
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                borderColor: compassBorderColor,
              }}
            >
              <div
                className="relative w-9 h-9 rounded-full border border-slate-600/80 flex items-center justify-center"
                style={{ backgroundColor: 'rgba(9, 15, 28, 0.96)' }}
              >
                <span className="absolute top-0.5 text-[7px] font-bold text-slate-500 leading-none">N</span>
                <svg
                  viewBox="0 0 24 24"
                  className="w-6 h-6 transition-transform duration-150"
                  style={{ transform: `rotate(${hud.compassAngleDeg}deg)` }}
                  aria-hidden="true"
                >
                  <polygon points="12,2.5 15.2,12 12,10.2 8.8,12" fill={compassColor} />
                  <polygon points="12,21.5 14.5,12.5 12,14 9.5,12.5" fill="#475569" />
                  <circle cx="12" cy="12" r="2" fill="#f8fafc" />
                </svg>
              </div>
              <div className="flex flex-col leading-tight pr-0.5">
                <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Compass</span>
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: compassColor }}>
                  {compassLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Top-Right Compact Carved Slate Utility Buttons */}
          <div className="flex items-center justify-end gap-1.5 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              disabled={!hud.canUndo}
              onClick={(e) => {
                e.currentTarget.blur();
                onUndo();
              }}
              aria-label="Undo move (Z)"
              title="Undo (Z)"
              className={`${utilBtnClass} ${!hud.canUndo ? 'opacity-40 cursor-not-allowed' : ''}`}
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
            >
              <UndoIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestartCheckpoint();
              }}
              aria-label={hud.hasCheckpoint ? 'Restart to last checkpoint (R)' : 'Restart stage (R)'}
              title={hud.hasCheckpoint ? 'Restart to Checkpoint (R)' : 'Restart Stage (R)'}
              className={utilBtnClass}
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
            >
              <RestartIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenLevels();
              }}
              aria-label="World & Stage select"
              title="World & Stage Select"
              className={utilBtnClass}
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
            >
              <MapIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause game (Esc)"
              title="Pause (Esc)"
              className={utilBtnClass}
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
            >
              <PauseIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-settings-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              aria-label="Open settings"
              title="Settings"
              className={utilBtnClass}
              style={{
                backgroundColor: speedrunMode ? 'rgba(14, 44, 68, 0.94)' : 'rgba(15, 23, 42, 0.92)',
                borderColor: speedrunMode ? 'rgba(34, 211, 238, 0.78)' : undefined,
                color: speedrunMode ? '#67e8f9' : undefined,
              }}
            >
              <SettingsIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute sound (N)' : 'Mute sound (N)'}
              title="Toggle Sound (N)"
              className={utilBtnClass}
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
            >
              <SoundIcon muted={muted} className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Desktop Floating Chamber Splits Panel (tucked cleanly top-right below utility buttons) */}
        {speedrunMode && (
          <aside
            data-testid="speedrun-splits-panel"
            aria-label="Speedrun chamber splits"
            className="pointer-events-auto absolute right-4 top-[66px] w-[252px] rounded-xl border border-[#22d3ee]/50 shadow-[inset_0_1px_0_rgba(103,232,249,0.16),0_10px_28px_rgba(2,6,23,0.75)] overflow-hidden"
            style={{ backgroundColor: 'rgba(10, 17, 32, 0.92)' }}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-expanded={splitsExpanded}
              onClick={(e) => {
                e.currentTarget.blur();
                setSplitsExpanded((v) => !v);
              }}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-800/45 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#67e8f9]">
                <StopwatchIcon className="w-3.5 h-3.5 text-[#22d3ee] shrink-0" />
                <span>Splits</span>
                <span className="text-slate-400 font-semibold">({speedrunSplits.length})</span>
              </span>
              <span className="flex items-center gap-1.5 font-mono text-xs font-bold text-slate-100 tabular-nums">
                {hud.status === 'playing' ? (
                  <SpeedrunClock
                    testId="speedrun-cumulative-clock"
                    fallbackMs={hud.elapsedMs}
                    offsetMs={cumulativeCompletedMs}
                    active={liveClockActive}
                    getLiveElapsedMs={getLiveElapsedMs}
                  />
                ) : (
                  <span data-testid="speedrun-cumulative-clock">
                    {formatSpeedrunTime(cumulativeCompletedMs)}
                  </span>
                )}
                <span className="text-[10px] text-slate-400" aria-hidden="true">
                  {splitsExpanded ? '▾' : '▸'}
                </span>
              </span>
            </button>

            {splitsExpanded && (
              <div className="border-t border-slate-700/70 px-2.5 py-2 text-[11px] tabular-nums">
                {speedrunSplits.length > 0 && (
                  <ul
                    data-testid="hud-splits-list"
                    className="max-h-36 overflow-y-auto divide-y divide-slate-800/80 mb-1.5"
                  >
                    {speedrunSplits.slice(-6).map((s) => {
                      const deltaClass =
                        s.deltaMs == null
                          ? 'text-[#67e8f9]'
                          : s.deltaMs < 0
                            ? 'text-emerald-300'
                            : s.deltaMs > 0
                              ? 'text-amber-300'
                              : 'text-slate-300';
                      return (
                        <li key={s.id} className="flex items-center justify-between gap-1.5 py-1">
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span className="text-[10px] font-extrabold text-[#22d3ee] shrink-0">
                              {s.stageCode}
                            </span>
                            <span className="text-slate-300 truncate">{s.levelName}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 font-mono">
                            <span className={`text-[10px] font-semibold ${deltaClass}`}>
                              {s.deltaMs == null ? 'PB' : formatSignedMsDelta(s.deltaMs)}
                            </span>
                            <span className="font-bold text-slate-100">
                              {formatSpeedrunTime(s.splitMs)}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Active Live Chamber Split Row (hidden once current chamber is already logged on victory) */}
                {hud.status === 'playing' && (
                  <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border border-[#22d3ee]/40 bg-[#0d2236]/80">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="text-[10px] font-extrabold text-[#67e8f9] shrink-0">
                        {hud.stageCode}
                      </span>
                      <span className="text-slate-100 font-semibold truncate">{hud.levelName}</span>
                    </div>
                    <SpeedrunClock
                      fallbackMs={hud.elapsedMs}
                      active={liveClockActive}
                      getLiveElapsedMs={getLiveElapsedMs}
                      className="font-mono font-bold text-[#67e8f9] shrink-0"
                    />
                  </div>
                )}

                {speedrunSplits.length > 0 && (
                  <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">
                      Completed: <strong className="font-mono text-slate-200">{formatSpeedrunTime(cumulativeCompletedMs)}</strong>
                    </span>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="hud-reset-splits-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onClearSplits();
                      }}
                      className="font-bold uppercase tracking-wider text-slate-400 hover:text-rose-300 cursor-pointer transition-colors"
                    >
                      Reset Run
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}

        {/* Desktop Temple Guardian Boss Bar */}
        {hud.boss && !hud.boss.defeated && (() => {
          const b = hud.boss;
          const accent = getBossAccent(b.archetype);
          const isDanger = b.attackState === 'telegraph' || b.attackState === 'strike';
          const isStunned = b.attackState === 'stunned';
          const totalPhases = b.archetype === 'obsidian_titan' ? 3 : 2;
          const badgeText = isDanger
            ? 'DODGE!'
            : isStunned
              ? 'Stunned'
              : b.coreGuarded
                ? 'Guarded'
                : b.fury
                  ? 'FURY!'
                  : b.vulnerable
                    ? 'Exposed'
                    : `Phase ${b.phase}/${totalPhases}`;
          const badgeBg = isDanger
            ? 'rgba(159, 18, 57, 0.78)'
            : isStunned
              ? 'rgba(120, 53, 15, 0.65)'
              : b.coreGuarded
                ? 'rgba(124, 45, 18, 0.65)'
                : b.fury
                  ? 'rgba(153, 27, 27, 0.8)'
                  : b.vulnerable
                    ? 'rgba(14, 116, 144, 0.45)'
                    : accent.badgeBg;
          const badgeBorder = isDanger
            ? 'rgba(251, 113, 133, 0.95)'
            : isStunned
              ? 'rgba(251, 191, 36, 0.85)'
              : b.coreGuarded
                ? 'rgba(251, 146, 60, 0.85)'
                : b.fury
                  ? 'rgba(248, 113, 113, 0.95)'
                  : b.vulnerable
                    ? 'rgba(34, 211, 238, 0.75)'
                    : accent.border;
          const badgeColor = isDanger
            ? '#ffe4e6'
            : isStunned
              ? '#fde68a'
              : b.coreGuarded
                ? '#fed7aa'
                : b.fury
                  ? '#fecaca'
                  : b.vulnerable
                    ? '#a5f3fc'
                    : accent.badgeText;
          const fillHex = b.fury ? '#f43f5e' : b.vulnerable ? '#22d3ee' : accent.pip;
          const fillBorderHex = b.fury ? '#fda4af' : b.vulnerable ? '#a5f3fc' : accent.pipBorder;
          return (
            <div className="pointer-events-none flex justify-center px-3 pb-1 -mt-1.5">
              <div
                data-testid="boss-hud-bar"
                className="px-3.5 py-2 rounded-xl border flex flex-row items-center gap-3.5 max-w-full shadow-[inset_0_1px_0_rgba(148,163,184,0.22),0_10px_28px_rgba(2,6,23,0.82)] transition-colors"
                style={{
                  backgroundColor: isDanger
                    ? 'rgba(38, 12, 24, 0.95)'
                    : b.fury
                      ? 'rgba(30, 12, 22, 0.94)'
                      : 'rgba(15, 20, 32, 0.94)',
                  borderColor: isDanger
                    ? 'rgba(251, 113, 133, 0.95)'
                    : b.fury
                      ? 'rgba(244, 63, 94, 0.9)'
                      : b.vulnerable
                        ? 'rgba(34, 211, 238, 0.9)'
                        : accent.border,
                }}
              >
                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className="font-display font-extrabold text-sm tracking-wide uppercase whitespace-nowrap"
                    style={{ color: accent.title }}
                  >
                    {b.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div
                      data-testid="boss-hp-bar"
                      className="flex items-center gap-1"
                      aria-label={`Boss HP: ${b.sealsRemaining} of ${b.maxSeals}`}
                    >
                      {Array.from({ length: b.maxSeals }, (_, i) => i + 1).map((idx) => {
                        const intact = idx <= b.sealsRemaining;
                        return (
                          <span
                            key={idx}
                            className={`inline-block h-2.5 rounded-[2px] border transition-colors ${
                              b.maxSeals >= 9 ? 'w-2.5' : 'w-3'
                            }`}
                            style={{
                              backgroundColor: intact ? fillHex : 'rgba(30, 41, 59, 0.85)',
                              borderColor: intact ? fillBorderHex : 'rgba(100, 116, 139, 0.5)',
                            }}
                          />
                        );
                      })}
                    </div>
                    <span
                      data-testid="boss-hp-value"
                      className="text-[11px] font-mono font-bold tabular-nums text-slate-200 whitespace-nowrap"
                    >
                      {b.sealsRemaining}/{b.maxSeals} HP
                    </span>
                  </div>
                  <span
                    data-testid="boss-state-badge"
                    className={`text-[10px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded border whitespace-nowrap ${
                      isDanger || b.fury ? 'animate-pulse' : ''
                    }`}
                    style={{
                      backgroundColor: badgeBg,
                      borderColor: badgeBorder,
                      color: badgeColor,
                    }}
                  >
                    {badgeText}
                  </span>
                </div>
                <span className="text-xs font-medium text-slate-200 text-left leading-snug">
                  {b.objectiveHint}
                </span>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Floating Relic / Tool Celebration Banner (responsive width & vertical clearance) */}
      {relicBanner && (
        <div
          data-testid="relic-banner"
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 ${
            bossActive ? 'top-[120px] md:top-32' : 'top-[78px] md:top-20'
          } z-20 max-w-[calc(100vw-1.5rem)] flex items-center gap-2.5 sm:gap-3 px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-xl border shadow-[inset_0_1px_0_rgba(148,163,184,0.22),0_12px_32px_rgba(2,6,23,0.78)]`}
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.94)',
            borderColor:
              relicBanner.kind === 'ruby'
                ? 'rgba(244, 63, 94, 0.85)'
                : relicBanner.kind === 'diamond' || relicBanner.kind === 'freeze'
                  ? 'rgba(34, 211, 238, 0.85)'
                  : relicBanner.kind === 'hook'
                    ? 'rgba(96, 165, 250, 0.85)'
                    : relicBanner.kind === 'phase'
                      ? 'rgba(192, 132, 252, 0.85)'
                      : 'rgba(251, 191, 36, 0.85)',
            boxShadow:
              relicBanner.kind === 'ruby'
                ? '0 0 28px rgba(244, 63, 94, 0.35), 0 12px 32px rgba(2, 6, 23, 0.78)'
                : relicBanner.kind === 'phase'
                  ? '0 0 28px rgba(192, 132, 252, 0.38), 0 12px 32px rgba(2, 6, 23, 0.78)'
                  : '0 0 28px rgba(34, 211, 238, 0.35), 0 12px 32px rgba(2, 6, 23, 0.78)',
          }}
        >
          <div className="shrink-0">
            {relicBanner.kind === 'ruby' ? (
              <RubyIcon active className="w-6 h-6 sm:w-7 sm:h-7" />
            ) : relicBanner.kind === 'diamond' ? (
              <DiamondIcon className="w-6 h-6 sm:w-7 sm:h-7" />
            ) : relicBanner.kind === 'mallet' ? (
              <MalletIcon className="w-6 h-6 sm:w-7 sm:h-7" />
            ) : relicBanner.kind === 'hook' ? (
              <HookIcon className="w-6 h-6 sm:w-7 sm:h-7" />
            ) : relicBanner.kind === 'freeze' ? (
              <FreezeIcon className="w-6 h-6 sm:w-7 sm:h-7" />
            ) : relicBanner.kind === 'phase' ? (
              <PhaseBootsIcon className="w-6 h-6 sm:w-7 sm:h-7" />
            ) : (
              <KeyIcon color="gold" className="w-6 h-6 sm:w-7 sm:h-7" />
            )}
          </div>
          <div className="flex flex-col leading-tight min-w-0">
            <span
              className="font-display font-extrabold text-xs sm:text-base tracking-wide truncate"
              style={{
                color:
                  relicBanner.kind === 'ruby'
                    ? '#fda4af'
                    : relicBanner.kind === 'diamond' || relicBanner.kind === 'freeze'
                      ? '#a5f3fc'
                      : relicBanner.kind === 'hook'
                        ? '#bfdbfe'
                        : relicBanner.kind === 'phase'
                          ? '#e9d5ff'
                          : '#fde68a',
              }}
            >
              {relicBanner.title}
            </span>
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-300 truncate">
              {relicBanner.subtitle}
            </span>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MOBILE BOTTOM CONTROLS (< 768px): Dual-Thumb Handheld Ergonomics      */}
      {/* Left Thumb = 44px Cross D-Pad | Right Thumb = 2x2 Tools + 68px Action */}
      {/* ===================================================================== */}
      <div className="md:hidden relative flex items-end justify-between gap-2 px-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {/* Bottom-Left: Ergonomic Left-Thumb Translucent Cross D-Pad */}
        {showDpad ? (
          <div
            data-testid="mobile-dpad"
            className="pointer-events-auto touch-none select-none grid grid-cols-3 grid-rows-3 gap-1 p-1.5 rounded-2xl border border-slate-500/45 shadow-[0_8px_24px_rgba(2,6,23,0.58)]"
            style={{ backgroundColor: 'rgba(13, 20, 36, 0.54)' }}
            aria-label="On-screen directional controls"
            onContextMenu={(e) => e.preventDefault()}
          >
            <div />
            <button
              type="button"
              tabIndex={-1}
              data-testid="dpad-up"
              aria-label="Move up"
              onPointerDown={handleDpadPointerDown('up')}
              onPointerUp={handleDpadPointerEnd}
              onPointerLeave={handleDpadPointerEnd}
              onPointerCancel={handleDpadPointerEnd}
              onContextMenu={(e) => e.preventDefault()}
              className={mobileDpadBtnClass}
              style={{ backgroundColor: 'rgba(30, 41, 59, 0.78)' }}
            >
              <ArrowChevron dir="up" />
            </button>
            <div />

            <button
              type="button"
              tabIndex={-1}
              data-testid="dpad-left"
              aria-label="Move left"
              onPointerDown={handleDpadPointerDown('left')}
              onPointerUp={handleDpadPointerEnd}
              onPointerLeave={handleDpadPointerEnd}
              onPointerCancel={handleDpadPointerEnd}
              onContextMenu={(e) => e.preventDefault()}
              className={mobileDpadBtnClass}
              style={{ backgroundColor: 'rgba(30, 41, 59, 0.78)' }}
            >
              <ArrowChevron dir="left" />
            </button>
            <div className="w-11 h-11 rounded-xl flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-[#22d3ee]/45" />
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="dpad-right"
              aria-label="Move right"
              onPointerDown={handleDpadPointerDown('right')}
              onPointerUp={handleDpadPointerEnd}
              onPointerLeave={handleDpadPointerEnd}
              onPointerCancel={handleDpadPointerEnd}
              onContextMenu={(e) => e.preventDefault()}
              className={mobileDpadBtnClass}
              style={{ backgroundColor: 'rgba(30, 41, 59, 0.78)' }}
            >
              <ArrowChevron dir="right" />
            </button>

            <div />
            <button
              type="button"
              tabIndex={-1}
              data-testid="dpad-down"
              aria-label="Move down"
              onPointerDown={handleDpadPointerDown('down')}
              onPointerUp={handleDpadPointerEnd}
              onPointerLeave={handleDpadPointerEnd}
              onPointerCancel={handleDpadPointerEnd}
              onContextMenu={(e) => e.preventDefault()}
              className={mobileDpadBtnClass}
              style={{ backgroundColor: 'rgba(30, 41, 59, 0.78)' }}
            >
              <ArrowChevron dir="down" />
            </button>
            <div />
          </div>
        ) : (
          <div />
        )}

        {/* Bottom-Right: Compact 2x2 Tool Switcher + Large Right-Thumb Action Button */}
        <div className="pointer-events-auto flex items-end gap-2">
          {/* Compact 2x2 Relic Tool Grid (sits cleanly beside Action button, never floats over playfield) */}
          <div
            data-testid="mobile-toolbelt"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-slate-500/50 shadow-[0_8px_22px_rgba(2,6,23,0.62)]"
            style={{ backgroundColor: 'rgba(13, 20, 36, 0.72)' }}
            aria-label="Equippable tools"
          >
            {TOOL_META.map((slot) => {
              const unlocked = hud.unlockedTools.includes(slot.id);
              const active = hud.activeTool === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  tabIndex={-1}
                  disabled={!unlocked}
                  data-testid={`mobile-tool-slot-${slot.id}`}
                  aria-label={unlocked ? `Select ${slot.label}` : `${slot.label} locked until ${slot.chapterHint}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (!unlocked) return;
                    if (active) {
                      onUseTool();
                    } else {
                      onSelectTool(slot.id);
                    }
                  }}
                  className={`relative w-10 h-10 rounded-lg border flex flex-col items-center justify-center overflow-hidden transition-transform select-none ${
                    unlocked ? 'cursor-pointer active:scale-95' : 'opacity-35 cursor-not-allowed'
                  }`}
                  style={{
                    backgroundColor: active ? 'rgba(14, 48, 72, 0.96)' : 'rgba(30, 41, 59, 0.78)',
                    borderColor: active ? '#22d3ee' : unlocked ? 'rgba(100, 116, 139, 0.65)' : 'rgba(51, 65, 85, 0.55)',
                    boxShadow: active ? '0 0 12px rgba(34, 211, 238, 0.32)' : 'none',
                  }}
                >
                  {renderToolIcon(slot.id, 'w-5 h-5')}
                  {!unlocked && (
                    <span className="text-[7.5px] font-bold text-slate-300 leading-none mt-0.5">
                      {slot.chapterHint}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Primary 68x68px Right-Thumb Tool Action Button */}
          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-action-btn"
            disabled={!hud.activeTool}
            aria-label={activeToolMeta ? `Use ${activeToolMeta.label}` : 'No tool equipped'}
            onPointerDown={handleMobileActionPointerDown}
            onContextMenu={(e) => e.preventDefault()}
            className={`relative touch-none select-none w-[68px] h-[68px] rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 overflow-hidden transition-transform ${
              hud.activeTool
                ? 'border-[#22d3ee] text-[#a5f3fc] active:scale-95 cursor-pointer shadow-[0_8px_26px_rgba(34,211,238,0.3)]'
                : 'border-slate-700/80 text-slate-500 opacity-45 cursor-not-allowed'
            }`}
            style={{ backgroundColor: hud.activeTool ? 'rgba(12, 36, 56, 0.88)' : 'rgba(15, 23, 42, 0.68)' }}
          >
            {hud.activeTool ? (
              renderToolIcon(hud.activeTool, 'w-7 h-7')
            ) : (
              <MalletIcon className="w-6 h-6 opacity-45" />
            )}
            <span className="text-[9px] font-extrabold uppercase tracking-wider leading-none">
              {activeToolMeta ? activeToolMeta.shortLabel : 'Tool'}
            </span>
            {hud.activeTool && hud.toolCooldownRatio > 0 && (
              <div
                className="absolute inset-x-0 bottom-0 pointer-events-none"
                style={{
                  height: `${Math.round(hud.toolCooldownRatio * 100)}%`,
                  backgroundColor: 'rgba(34, 211, 238, 0.34)',
                }}
              />
            )}
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* DESKTOP BOTTOM HUD (>= 768px): Minimap Left, Toolbelt Center, Pad R   */}
      {/* ===================================================================== */}
      <div className="hidden md:flex relative flex-row items-end justify-between gap-2 px-5 pb-4">
        {/* Bottom-Left: Awakened Banner + Fog-of-War Minimap + Keyboard Hints */}
        <div className="order-1 flex flex-col items-start gap-2">
          {hud.portalOpen && (
            <div
              className="px-3 py-1 rounded-lg border border-[#22d3ee]/70 text-xs font-bold tracking-wide text-[#a5f3fc] shadow-[0_0_16px_rgba(34,211,238,0.22)]"
              style={{ backgroundColor: 'rgba(12, 34, 52, 0.92)' }}
            >
              Exit Portal Awakened
            </div>
          )}

          {showMinimap ? (
            <Minimap data={minimap} biome={hud.biome} onToggle={onToggleMinimap} />
          ) : (
            <button
              type="button"
              tabIndex={-1}
              data-testid="minimap-restore-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMinimap();
              }}
              className="pointer-events-auto px-2.5 py-1.5 rounded-lg border border-slate-600/75 text-[11px] font-bold uppercase tracking-wider text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] cursor-pointer shadow-[inset_0_1px_0_rgba(148,163,184,0.16),0_4px_14px_rgba(2,6,23,0.55)]"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.86)' }}
            >
              Map [M]
            </button>
          )}

          <div className="hidden lg:flex items-center gap-3 text-[11px] text-slate-300/85 hud-text-shadow">
            <span>WASD Move · Space Tool · 1-4 Swap · Z Undo · R Checkpoint · M Map</span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleDpad();
              }}
              className="pointer-events-auto underline decoration-[#22d3ee]/60 hover:text-[#67e8f9] cursor-pointer"
            >
              {showDpad ? 'Hide Pad' : 'Show Pad'}
            </button>
          </div>
        </div>

        {/* Bottom-Center: Desktop 4-Slot Equippable Toolbelt */}
        <div
          data-testid="toolbelt"
          className="order-2 self-end pointer-events-auto flex items-center gap-1.5 p-1.5 rounded-xl border border-slate-600/75 shadow-[inset_0_1px_0_rgba(148,163,184,0.18),0_10px_28px_rgba(2,6,23,0.72)]"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
          aria-label="Equippable tools"
        >
          {TOOL_META.map((slot) => {
            const unlocked = hud.unlockedTools.includes(slot.id);
            const active = hud.activeTool === slot.id;
            const onCooldown = active && hud.toolCooldownRatio > 0;

            return (
              <button
                key={slot.id}
                type="button"
                tabIndex={-1}
                disabled={!unlocked}
                data-testid={`tool-slot-${slot.id}`}
                data-unlocked={unlocked ? 'true' : 'false'}
                data-active={active ? 'true' : 'false'}
                title={unlocked ? `${slot.label} [${slot.keyNum}] — Space to use` : `${slot.label} (Find in ${slot.chapterHint})`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (!unlocked) return;
                  if (active) {
                    onUseTool();
                  } else {
                    onSelectTool(slot.id);
                  }
                }}
                className={`relative w-14 h-13 rounded-lg border flex flex-col items-center justify-center gap-0.5 overflow-hidden transition-all select-none ${
                  unlocked ? 'cursor-pointer active:scale-95' : 'opacity-45 cursor-not-allowed'
                }`}
                style={{
                  backgroundColor: active ? 'rgba(14, 48, 72, 0.96)' : 'rgba(30, 41, 59, 0.85)',
                  borderColor: active ? '#22d3ee' : unlocked ? 'rgba(100, 116, 139, 0.7)' : 'rgba(51, 65, 85, 0.65)',
                  boxShadow: active ? '0 0 14px rgba(34, 211, 238, 0.3)' : 'none',
                }}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-bold text-slate-400">
                  {slot.keyNum}
                </span>
                {renderToolIcon(slot.id, 'w-5.5 h-5.5')}
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-200 leading-none">
                  {unlocked ? slot.shortLabel : slot.chapterHint}
                </span>

                {onCooldown && (
                  <div
                    className="absolute inset-x-0 bottom-0 pointer-events-none"
                    style={{
                      height: `${Math.round(hud.toolCooldownRatio * 100)}%`,
                      backgroundColor: 'rgba(34, 211, 238, 0.3)',
                    }}
                  />
                )}
              </button>
            );
          })}

          {hud.activeTool && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="toolbelt-use-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onUseTool();
              }}
              className="flex flex-col items-center justify-center px-2.5 h-13 rounded-lg border border-[#22d3ee]/70 text-[#a5f3fc] hover:bg-[#22d3ee]/15 active:scale-95 transition-all cursor-pointer"
              style={{ backgroundColor: 'rgba(12, 34, 52, 0.92)' }}
              title="Use Equipped Tool (Space)"
            >
              <span className="text-[10px] font-extrabold uppercase tracking-wider">Use</span>
              <span className="text-[9px] font-semibold text-slate-300">[Space]</span>
            </button>
          )}
        </div>

        {/* Bottom-Right: Optional Desktop On-Screen D-Pad */}
        {showDpad ? (
          <div className="order-3 pointer-events-auto flex items-end gap-2">
            <div
              className="touch-none select-none grid grid-cols-3 grid-rows-3 gap-1.5 p-1.5 rounded-2xl border border-slate-600/60 shadow-[0_8px_24px_rgba(2,6,23,0.6)]"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.62)' }}
              aria-label="On-screen directional controls"
              onContextMenu={(e) => e.preventDefault()}
            >
              <div />
              <button
                type="button"
                tabIndex={-1}
                aria-label="Move up"
                onPointerDown={handleDpadPointerDown('up')}
                onPointerUp={handleDpadPointerEnd}
                onPointerLeave={handleDpadPointerEnd}
                onPointerCancel={handleDpadPointerEnd}
                onContextMenu={(e) => e.preventDefault()}
                className={desktopDpadBtnClass}
                style={{ backgroundColor: 'rgba(30, 41, 59, 0.84)' }}
              >
                <ArrowChevron dir="up" />
              </button>
              <div />

              <button
                type="button"
                tabIndex={-1}
                aria-label="Move left"
                onPointerDown={handleDpadPointerDown('left')}
                onPointerUp={handleDpadPointerEnd}
                onPointerLeave={handleDpadPointerEnd}
                onPointerCancel={handleDpadPointerEnd}
                onContextMenu={(e) => e.preventDefault()}
                className={desktopDpadBtnClass}
                style={{ backgroundColor: 'rgba(30, 41, 59, 0.84)' }}
              >
                <ArrowChevron dir="left" />
              </button>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center">
                <div className="w-2.5 h-2.5 rounded-full bg-[#22d3ee]/60" />
              </div>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Move right"
                onPointerDown={handleDpadPointerDown('right')}
                onPointerUp={handleDpadPointerEnd}
                onPointerLeave={handleDpadPointerEnd}
                onPointerCancel={handleDpadPointerEnd}
                onContextMenu={(e) => e.preventDefault()}
                className={desktopDpadBtnClass}
                style={{ backgroundColor: 'rgba(30, 41, 59, 0.84)' }}
              >
                <ArrowChevron dir="right" />
              </button>

              <div />
              <button
                type="button"
                tabIndex={-1}
                aria-label="Move down"
                onPointerDown={handleDpadPointerDown('down')}
                onPointerUp={handleDpadPointerEnd}
                onPointerLeave={handleDpadPointerEnd}
                onPointerCancel={handleDpadPointerEnd}
                onContextMenu={(e) => e.preventDefault()}
                className={desktopDpadBtnClass}
                style={{ backgroundColor: 'rgba(30, 41, 59, 0.84)' }}
              >
                <ArrowChevron dir="down" />
              </button>
              <div />
            </div>
          </div>
        ) : (
          <div className="order-3 w-28" />
        )}
      </div>
    </div>
  );
}
