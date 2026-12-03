import React from 'react';
import { GRADE_META } from '../game/grading';
import { BIOMES } from '../game/levels';
import { MUSIC_TRACKS, MusicTrackId } from '../game/music';
import {
  formatSignedMsDelta,
  formatSpeedrunTime,
  getCumulativeSplitsMs,
} from '../game/speedrun';
import { ChamberSplit } from '../game/types';
import { SettingsIcon, StopwatchIcon } from './GameIcons';

interface SettingsModalProps {
  speedrunMode: boolean;
  muted: boolean;
  musicVolume: number;
  currentTrackId: MusicTrackId;
  showDpad: boolean;
  splits: ChamberSplit[];
  onToggleSpeedrunMode: () => void;
  onToggleMute: () => void;
  onChangeMusicVolume: (volume: number) => void;
  onToggleDpad: () => void;
  onClearSplits: () => void;
  onClose: () => void;
}

interface SwitchRowProps {
  title: string;
  description: string;
  checked: boolean;
  testId: string;
  accent?: 'cyan' | 'slate';
  onToggle: () => void;
}

function SwitchRow({
  title,
  description,
  checked,
  testId,
  accent = 'cyan',
  onToggle,
}: SwitchRowProps) {
  return (
    <div
      className="flex items-center justify-between gap-4 py-3 first:pt-2 last:pb-2"
    >
      <div className="min-w-0 text-left">
        <div className="text-sm font-semibold text-slate-100">{title}</div>
        <p className="text-xs text-slate-400 mt-0.5 leading-snug">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        data-testid={testId}
        onClick={onToggle}
        className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22d3ee]"
        style={{
          backgroundColor: checked
            ? accent === 'cyan'
              ? 'rgba(14, 116, 144, 0.92)'
              : 'rgba(51, 65, 85, 0.95)'
            : 'rgba(15, 23, 42, 0.95)',
          borderColor: checked ? '#22d3ee' : 'rgba(100, 116, 139, 0.65)',
        }}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 rounded-full transition-transform ${
            checked ? 'translate-x-6 bg-[#a5f3fc]' : 'translate-x-1 bg-slate-400'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsModal({
  speedrunMode,
  muted,
  musicVolume,
  currentTrackId,
  showDpad,
  splits,
  onToggleSpeedrunMode,
  onToggleMute,
  onChangeMusicVolume,
  onToggleDpad,
  onClearSplits,
  onClose,
}: SettingsModalProps) {
  const cumulativeMs = getCumulativeSplitsMs(splits);
  const volumePct = Math.round(musicVolume * 100);
  const currentTrack = MUSIC_TRACKS[currentTrackId];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: 'rgba(5, 9, 18, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Expedition Settings"
      data-testid="settings-modal"
    >
      <div
        className="w-full max-w-[492px] max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-600/80 p-4 sm:p-6 shadow-[inset_0_1px_0_rgba(148,163,184,0.2),0_24px_56px_rgba(2,6,23,0.92)]"
        style={{ backgroundColor: 'rgba(13, 20, 36, 0.98)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-700/70">
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-xl border border-slate-600/80 flex items-center justify-center text-[#22d3ee]"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.95)' }}
            >
              <SettingsIcon className="w-4.5 h-4.5" />
            </span>
            <div className="text-left">
              <h2 className="font-display text-xl font-bold text-slate-50 leading-tight">
                Expedition Settings
              </h2>
              <p className="text-xs text-slate-400">Timer precision, audio, and touch controls</p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-settings-btn"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-slate-600/80 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] cursor-pointer"
            style={{ backgroundColor: 'rgba(30, 41, 59, 0.9)' }}
          >
            Done
          </button>
        </div>

        {/* Settings Switches */}
        <div
          className="my-4 px-3.5 py-1 rounded-xl border border-slate-700/70 divide-y divide-slate-700/55"
          style={{ backgroundColor: 'rgba(8, 13, 25, 0.78)' }}
        >
          <SwitchRow
            title="Speedrun Mode"
            description="Show a millisecond-precision timer (MM:SS.mmm) in the HUD and log split times for every completed chamber."
            checked={speedrunMode}
            testId="speedrun-mode-toggle"
            onToggle={onToggleSpeedrunMode}
          />
          <SwitchRow
            title="Master Audio"
            description="Orchestral soundtrack and temple sound effects for footsteps, relics, tools, and guardians."
            checked={!muted}
            testId="settings-sound-toggle"
            onToggle={onToggleMute}
          />
          <div className={`py-3 text-left transition-opacity ${muted ? 'opacity-55' : 'opacity-100'}`}>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="music-volume-slider" className="text-sm font-semibold text-slate-100">
                Music Volume
              </label>
              <span
                data-testid="music-volume-value"
                className="text-xs font-mono font-bold tabular-nums text-[#67e8f9]"
              >
                {volumePct}%{muted ? ' (Muted)' : ''}
              </span>
            </div>
            <input
              id="music-volume-slider"
              type="range"
              min={0}
              max={100}
              step={5}
              value={volumePct}
              aria-label="Music Volume"
              data-testid="music-volume-slider"
              onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
              className="mt-2 w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-700 accent-[#22d3ee]"
            />
            <div
              data-testid="now-playing-track"
              className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400"
            >
              <span className="truncate">
                Now Playing: <span className="text-slate-200 font-medium">{currentTrack.title}</span>
              </span>
              <span className="shrink-0 text-slate-500">{currentTrack.subtitle}</span>
            </div>
          </div>
          <SwitchRow
            title="On-Screen D-Pad"
            description="Display directional touch controls on the bottom corner of the viewport."
            checked={showDpad}
            testId="settings-dpad-toggle"
            onToggle={onToggleDpad}
          />
        </div>

        {/* Speedrun Chamber Splits Summary */}
        {(speedrunMode || splits.length > 0) && (
          <div
            data-testid="settings-splits-section"
            className="rounded-xl border border-slate-700/75 p-3.5"
            style={{ backgroundColor: 'rgba(8, 13, 25, 0.82)' }}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-700/60">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#67e8f9]">
                <StopwatchIcon className="w-4 h-4 text-[#22d3ee]" />
                <span>Chamber Splits ({splits.length})</span>
              </div>
              <div className="flex items-center gap-2.5 tabular-nums">
                <span className="text-xs font-mono font-bold text-slate-100">
                  {formatSpeedrunTime(cumulativeMs)}
                </span>
                {splits.length > 0 && (
                  <button
                    type="button"
                    data-testid="reset-splits-btn"
                    onClick={onClearSplits}
                    className="px-2 py-0.5 rounded border border-slate-600/80 text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:border-rose-400/80 hover:text-rose-200 cursor-pointer transition-colors"
                    style={{ backgroundColor: 'rgba(30, 41, 59, 0.85)' }}
                  >
                    Reset Run
                  </button>
                )}
              </div>
            </div>

            {splits.length === 0 ? (
              <p className="text-xs text-slate-400 text-left pt-2.5 leading-relaxed">
                No chambers completed in this speedrun yet. Complete any stage with Speedrun Mode
                enabled to log its millisecond split time.
              </p>
            ) : (
              <ul
                data-testid="settings-splits-list"
                className="mt-2 max-h-44 overflow-y-auto divide-y divide-slate-800/80 text-xs tabular-nums"
              >
                {splits.map((s) => {
                  const biomeMeta = BIOMES[s.biome];
                  const deltaClass =
                    s.deltaMs == null
                      ? 'text-[#67e8f9]'
                      : s.deltaMs < 0
                        ? 'text-emerald-300'
                        : s.deltaMs > 0
                          ? 'text-amber-300'
                          : 'text-slate-300';
                  return (
                    <li key={s.id} className="flex items-center justify-between gap-2 py-1.5">
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span
                          className="font-bold text-[10px] uppercase tracking-wider shrink-0"
                          style={{ color: biomeMeta.accentHex }}
                        >
                          {s.stageCode}
                        </span>
                        <span className="text-slate-200 truncate">{s.levelName}</span>
                        <span
                          className="font-display text-[11px] font-bold shrink-0"
                          style={{ color: GRADE_META[s.grade].primaryHex }}
                        >
                          {s.grade}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono">
                        <span className={`text-[10.5px] font-semibold ${deltaClass}`}>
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
          </div>
        )}
      </div>
    </div>
  );
}
