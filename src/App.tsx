import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArmorShopModal } from './components/ArmorShopModal';
import { GameHud } from './components/GameHud';
import { SettingsModal } from './components/SettingsModal';
import { ModalKind, StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TempleAudio } from './game/audio';
import { evaluatePerformance, isBetterGrade } from './game/grading';
import { getLevelById, getLevelRubyCount, getLevelSecretWallCount, LEVELS } from './game/levels';
import { loadMusicVolume, MusicTrackId } from './game/music';
import {
  clearSpeedrunSplits,
  loadSpeedrunData,
  loadSpeedrunSettings,
  recordChamberSplit,
  saveSpeedrunData,
  saveSpeedrunSettings,
} from './game/speedrun';
import {
  addWalletDiamonds,
  getMaxHeartsForArmor,
  loadProfile,
  loadProgress,
  purchaseOrEquipArmor,
  saveLevelResult,
  unlockProfileTool,
} from './game/storage';
import { TempleSceneManager } from './game/TempleSceneManager';
import {
  AppScreenState,
  ArmorId,
  ChamberSplit,
  Direction,
  HudState,
  MinimapSnapshot,
  PlayerProfile,
  ProgressMap,
  RelicBannerInfo,
  SpeedrunData,
  ToolId,
} from './game/types';

function readInitialUrlParams(): { autostart: boolean; levelId: number; speedrunParam: boolean } {
  if (typeof window === 'undefined') {
    return { autostart: false, levelId: 1, speedrunParam: false };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const speedrunParam = params.get('speedrun') === '1';
  const rawLvl = Number(params.get('level') ?? '1');
  const levelId =
    Number.isFinite(rawLvl) && rawLvl >= 1 && rawLvl <= LEVELS.length ? Math.floor(rawLvl) : 1;
  return { autostart, levelId, speedrunParam };
}

function keyToDirection(key: string): Direction | null {
  switch (key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      return 'up';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'down';
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'left';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'right';
    default:
      return null;
  }
}

export default function App() {
  const initialParams = useRef(readInitialUrlParams());
  const mountRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<TempleSceneManager | null>(null);
  const audioRef = useRef<TempleAudio | null>(null);

  const [selectedLevelId, setSelectedLevelId] = useState<number>(initialParams.current.levelId);
  const [screenState, setScreenState] = useState<AppScreenState>(
    initialParams.current.autostart ? 'playing' : 'title',
  );
  const [modalKind, setModalKind] = useState<ModalKind | null>(null);
  const [showArmorShop, setShowArmorShop] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [speedrunMode, setSpeedrunMode] = useState<boolean>(() => {
    if (initialParams.current.speedrunParam) return true;
    return loadSpeedrunSettings().enabled;
  });
  const [speedrunData, setSpeedrunData] = useState<SpeedrunData>(() => loadSpeedrunData());
  const [latestSplit, setLatestSplit] = useState<ChamberSplit | null>(null);
  const [relicBanner, setRelicBanner] = useState<RelicBannerInfo | null>(null);
  const [minimap, setMinimap] = useState<MinimapSnapshot | null>(null);
  const [showMinimap, setShowMinimap] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= 768;
  });
  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());
  const [isNewBestTime, setIsNewBestTime] = useState<boolean>(false);
  const [isNewBestGrade, setIsNewBestGrade] = useState<boolean>(false);
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [muted, setMuted] = useState<boolean>(false);
  const [musicVolume, setMusicVolume] = useState<number>(() => loadMusicVolume());
  const [currentTrackId, setCurrentTrackId] = useState<MusicTrackId>('menu');
  const [showDpad, setShowDpad] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)').matches;
  });

  const initialLevel = getLevelById(initialParams.current.levelId);
  const initialMaxHearts = getMaxHeartsForArmor(profile.equippedArmor);
  const [hud, setHud] = useState<HudState>({
    levelId: initialLevel.id,
    stageCode: initialLevel.stageCode,
    biome: initialLevel.biome,
    levelName: initialLevel.name,
    levelSubtitle: initialLevel.subtitle,
    hearts: initialMaxHearts,
    maxHearts: initialMaxHearts,
    diamondsCollected: 0,
    requiredDiamonds: initialLevel.requiredDiamonds,
    purpleDiamondsCollected: 0,
    totalPurpleDiamonds: 0,
    rubiesCollected: 0,
    totalRubies: getLevelRubyCount(initialLevel),
    secretWallsFound: 0,
    totalSecretWalls: getLevelSecretWallCount(initialLevel),
    damageTaken: 0,
    keys: { bronze: 0, silver: 0, gold: 0 },
    moves: 0,
    parMoves: initialLevel.parMoves,
    goodMoves: initialLevel.goodMoves,
    parTimeSec: initialLevel.parTimeSec ?? Math.max(30, Math.round(initialLevel.parMoves * 0.6)),
    elapsedSeconds: 0,
    elapsedMs: 0,
    exploredPercent: 0,
    canUndo: false,
    hasCheckpoint: false,
    portalOpen: false,
    status: 'playing',
    starsEarned: 0,
    hurtFlash: false,
    unlockedTools: profile.unlockedTools,
    activeTool: profile.unlockedTools[0] ?? null,
    toolCooldownRatio: 0,
    compassAngleDeg: 0,
    compassTargetKind: 'diamond',
    switchPolarity: 'amber',
    hasSwitches: false,
    boss: null,
  });

  // Refs for latest callbacks/state inside stable Three.js & window listeners
  const screenStateRef = useRef<AppScreenState>(screenState);
  const modalKindRef = useRef<ModalKind | null>(modalKind);
  const showArmorShopRef = useRef<boolean>(showArmorShop);
  const showSettingsRef = useRef<boolean>(showSettings);
  const settingsPausedGameRef = useRef<boolean>(false);
  const speedrunModeRef = useRef<boolean>(speedrunMode);
  const speedrunDataRef = useRef<SpeedrunData>(speedrunData);
  const selectedLevelIdRef = useRef<number>(selectedLevelId);
  const profileRef = useRef<PlayerProfile>(profile);
  const progressRef = useRef<ProgressMap>(progress);
  screenStateRef.current = screenState;
  modalKindRef.current = modalKind;
  showArmorShopRef.current = showArmorShop;
  showSettingsRef.current = showSettings;
  speedrunModeRef.current = speedrunMode;
  speedrunDataRef.current = speedrunData;
  selectedLevelIdRef.current = selectedLevelId;
  profileRef.current = profile;
  progressRef.current = progress;

  // Mirror state to document.body.dataset for testability & state hygiene
  useEffect(() => {
    document.body.dataset.state = screenState;
    document.body.dataset.level = String(hud.levelId);
    document.body.dataset.stage = hud.stageCode;
    document.body.dataset.moves = String(hud.moves);
    document.body.dataset.time = String(hud.elapsedSeconds);
    document.body.dataset.speedrun = speedrunMode ? 'on' : 'off';
    document.body.dataset.splits = String(speedrunData.splits.length);
    document.body.dataset.diamonds = `${hud.diamondsCollected}/${hud.requiredDiamonds}`;
    document.body.dataset.hearts = String(hud.hearts);
    document.body.dataset.maxHearts = String(hud.maxHearts);
    document.body.dataset.armor = profile.equippedArmor;
    document.body.dataset.wallet = String(profile.walletDiamonds);
    document.body.dataset.tool = hud.activeTool ?? 'none';
    document.body.dataset.tools = hud.unlockedTools.join(',');
    document.body.dataset.compass = `${Math.round(hud.compassAngleDeg)}:${hud.compassTargetKind}`;
    document.body.dataset.celebrating = relicBanner ? 'true' : 'false';
    document.body.dataset.minimap = showMinimap ? 'visible' : 'hidden';
    document.body.dataset.explored = String(minimap?.exploredPercent ?? 0);
    document.body.dataset.polarity = hud.switchPolarity;
    document.body.dataset.bossSeals = hud.boss ? String(hud.boss.sealsRemaining) : 'none';
    document.body.dataset.bossHp = hud.boss ? `${hud.boss.sealsRemaining}/${hud.boss.maxSeals}` : 'none';
    document.body.dataset.bossFury = hud.boss?.fury ? 'true' : 'false';
    document.body.dataset.musicTrack = currentTrackId;
    document.body.dataset.musicVolume = String(Math.round(musicVolume * 100));
    if (screenState === 'gameover') {
      document.body.dataset.outcome = modalKind === 'victory' ? 'victory' : 'defeat';
    } else {
      delete document.body.dataset.outcome;
    }
  }, [
    screenState,
    hud.levelId,
    hud.stageCode,
    hud.moves,
    hud.elapsedSeconds,
    hud.diamondsCollected,
    hud.requiredDiamonds,
    hud.hearts,
    hud.maxHearts,
    hud.activeTool,
    hud.unlockedTools,
    hud.compassAngleDeg,
    hud.compassTargetKind,
    hud.switchPolarity,
    hud.boss,
    profile.equippedArmor,
    profile.walletDiamonds,
    modalKind,
    relicBanner,
    showMinimap,
    minimap?.exploredPercent,
    speedrunMode,
    speedrunData.splits.length,
    currentTrackId,
    musicVolume,
  ]);

  const handleOutcomeRef = useRef((outcome: 'victory' | 'defeat', finalHud: HudState) => {
    setHud(finalHud);
    if (outcome === 'victory') {
      const prevRec = progressRef.current[finalHud.levelId];
      const evaluation = evaluatePerformance({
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
      const prevBest = prevRec?.bestTimeSec;
      const beatBest = prevBest == null || finalHud.elapsedSeconds < prevBest;
      const beatGrade = isBetterGrade(evaluation.grade, prevRec?.bestGrade);
      setIsNewBestTime(beatBest);
      setIsNewBestGrade(beatGrade);
      const updated = saveLevelResult(
        finalHud.levelId,
        finalHud.starsEarned,
        finalHud.moves,
        finalHud.rubiesCollected,
        finalHud.diamondsCollected,
        finalHud.elapsedSeconds,
        evaluation.grade,
        evaluation.efficiencyScore,
        evaluation.secretsFound,
      );
      progressRef.current = updated;
      setProgress(updated);
      if (speedrunModeRef.current) {
        const recorded = recordChamberSplit(speedrunDataRef.current, {
          levelId: finalHud.levelId,
          stageCode: finalHud.stageCode,
          levelName: finalHud.levelName,
          biome: finalHud.biome,
          splitMs: finalHud.elapsedMs,
          moves: finalHud.moves,
          grade: evaluation.grade,
        });
        speedrunDataRef.current = recorded.data;
        setSpeedrunData(recorded.data);
        setLatestSplit(recorded.split);
        saveSpeedrunData(recorded.data);
      } else {
        setLatestSplit(null);
      }
      setModalKind('victory');
    } else {
      setIsNewBestTime(false);
      setIsNewBestGrade(false);
      setLatestSplit(null);
      setModalKind('defeat');
    }
    setScreenState('gameover');
    managerRef.current?.setScreenState('gameover');
  });

  const handleCurrencyGainRef = useRef((amount: number) => {
    setProfile((prev) => addWalletDiamonds(prev, amount));
  });

  const handleToolUnlockRef = useRef((tool: ToolId) => {
    setProfile((prev) => unlockProfileTool(prev, tool));
  });

  // Mount imperative Three.js TempleSceneManager ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new TempleAudio();
    audioRef.current = audio;
    const unsubscribeTrack = audio.onTrackChange((trackId) => {
      setCurrentTrackId(trackId);
    });
    const initProfile = profileRef.current;

    const manager = new TempleSceneManager({
      container,
      level: getLevelById(initialParams.current.levelId),
      audio,
      armorId: initProfile.equippedArmor,
      maxHearts: getMaxHeartsForArmor(initProfile.equippedArmor),
      unlockedTools: initProfile.unlockedTools,
      onHudUpdate: (nextHud) => setHud(nextHud),
      onMinimapUpdate: (nextMinimap) => setMinimap(nextMinimap),
      onLevelOutcome: (outcome, finalHud) => handleOutcomeRef.current(outcome, finalHud),
      onRelicBanner: (banner) => setRelicBanner(banner),
      onCurrencyGain: (amount) => handleCurrencyGainRef.current(amount),
      onToolUnlock: (tool) => handleToolUnlockRef.current(tool),
    });

    manager.setScreenState(initialParams.current.autostart ? 'playing' : 'title');
    setCurrentTrackId(audio.getCurrentTrackId());
    managerRef.current = manager;
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__relicRushManager = manager;
    }

    const unlockOnGesture = () => {
      audio.unlock();
    };
    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture);
    window.addEventListener('touchstart', unlockOnGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
      window.removeEventListener('touchstart', unlockOnGesture);
      unsubscribeTrack();
      if (import.meta.env.DEV) {
        delete (window as unknown as Record<string, unknown>).__relicRushManager;
      }
      manager.dispose();
      managerRef.current = null;
    };
  }, []);

  // Duck soundtrack softly whenever Settings or Armor Forge modal is open
  useEffect(() => {
    audioRef.current?.setModalDucked(showSettings || showArmorShop);
  }, [showSettings, showArmorShop]);

  const startLevel = useCallback((levelId: number) => {
    const lvl = getLevelById(levelId);
    const curProfile = profileRef.current;
    setSelectedLevelId(lvl.id);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    audioRef.current?.unlock();
    managerRef.current?.loadLevel(lvl, {
      maxHearts: getMaxHeartsForArmor(curProfile.equippedArmor),
      unlockedTools: curProfile.unlockedTools,
    });
    managerRef.current?.setScreenState('playing');
    document.body.dataset.state = 'playing';
    setIsNewBestTime(false);
    setIsNewBestGrade(false);
    setShowArmorShop(false);
    setModalKind(null);
    setScreenState('playing');
  }, []);

  const previewLevelOnTitle = useCallback((levelId: number) => {
    const lvl = getLevelById(levelId);
    const curProfile = profileRef.current;
    setSelectedLevelId(lvl.id);
    managerRef.current?.loadLevel(lvl, {
      maxHearts: getMaxHeartsForArmor(curProfile.equippedArmor),
      unlockedTools: curProfile.unlockedTools,
    });
  }, []);

  const handleBuyOrEquipArmor = useCallback((armorId: ArmorId) => {
    audioRef.current?.unlock();
    const res = purchaseOrEquipArmor(profileRef.current, armorId);
    if (!res.changed) return;
    profileRef.current = res.profile;
    setProfile(res.profile);
    if (res.purchased) {
      audioRef.current?.playShopPurchase();
    }
    managerRef.current?.setArmor(armorId, getMaxHeartsForArmor(armorId));
  }, []);

  const handleRestart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    audioRef.current?.unlock();
    managerRef.current?.restartLevel();
    managerRef.current?.setScreenState('playing');
    setIsNewBestTime(false);
    setIsNewBestGrade(false);
    setShowArmorShop(false);
    setModalKind(null);
    setScreenState('playing');
  }, []);

  const handleRestartCheckpoint = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    audioRef.current?.unlock();
    managerRef.current?.restartToCheckpoint();
    managerRef.current?.setScreenState('playing');
    setShowArmorShop(false);
    setModalKind(null);
    setScreenState('playing');
  }, []);

  const handleToggleMinimap = useCallback(() => {
    setShowMinimap((v) => !v);
  }, []);

  const handleResume = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    managerRef.current?.setScreenState('playing');
    setShowArmorShop(false);
    setModalKind(null);
    setScreenState('playing');
  }, []);

  const handlePause = useCallback(() => {
    if (screenStateRef.current !== 'playing') return;
    managerRef.current?.setScreenState('paused');
    setModalKind('pause');
    setScreenState('paused');
  }, []);

  const handleOpenLevels = useCallback(() => {
    managerRef.current?.setScreenState('paused');
    setModalKind('levels');
    setScreenState('paused');
  }, []);

  const handleReturnTitle = useCallback(() => {
    managerRef.current?.restartLevel();
    managerRef.current?.setScreenState('title');
    setIsNewBestTime(false);
    setIsNewBestGrade(false);
    setShowArmorShop(false);
    setModalKind(null);
    setScreenState('title');
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!audioRef.current) return;
    audioRef.current.unlock();
    const nextMuted = audioRef.current.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleChangeMusicVolume = useCallback((volume: number) => {
    const applied = audioRef.current ? audioRef.current.setMusicVolume(volume) : volume;
    audioRef.current?.unlock();
    setMusicVolume(applied);
  }, []);

  const handleToggleSpeedrunMode = useCallback(() => {
    setSpeedrunMode((prev) => {
      const next = !prev;
      speedrunModeRef.current = next;
      saveSpeedrunSettings({ enabled: next });
      return next;
    });
  }, []);

  const handleClearSplits = useCallback(() => {
    const cleared = clearSpeedrunSplits(speedrunDataRef.current);
    speedrunDataRef.current = cleared;
    setSpeedrunData(cleared);
    setLatestSplit(null);
    saveSpeedrunData(cleared);
  }, []);

  const handleOpenSettings = useCallback(() => {
    if (screenStateRef.current === 'playing') {
      settingsPausedGameRef.current = true;
      managerRef.current?.setScreenState('paused');
    } else {
      settingsPausedGameRef.current = false;
    }
    setShowSettings(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setShowSettings(false);
    if (settingsPausedGameRef.current && screenStateRef.current === 'playing' && !modalKindRef.current) {
      settingsPausedGameRef.current = false;
      managerRef.current?.setScreenState('playing');
    } else {
      settingsPausedGameRef.current = false;
    }
  }, []);

  const getLiveElapsedMs = useCallback(() => {
    return managerRef.current?.getElapsedMs() ?? 0;
  }, []);

  const handleUndo = useCallback(() => {
    managerRef.current?.undo();
  }, []);

  const handleSelectTool = useCallback((tool: ToolId) => {
    managerRef.current?.selectTool(tool);
  }, []);

  const handleUseTool = useCallback(() => {
    managerRef.current?.useActiveTool();
  }, []);

  const handleNextLevel = useCallback(() => {
    const nextId = Math.min(LEVELS.length, selectedLevelIdRef.current + 1);
    startLevel(nextId);
  }, [startLevel]);

  // Unified Keyboard Input (WASD / Arrows / Space / 1-3 / Z / R / M / N / Esc / P / Enter) + Window Blur Hygiene
  useEffect(() => {
    const heldKeys = new Set<Direction>();

    const onKeyDown = (e: KeyboardEvent) => {
      if (showSettingsRef.current) {
        if (e.key === 'Escape') {
          e.preventDefault();
          handleCloseSettings();
        }
        return;
      }

      if (showArmorShopRef.current) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowArmorShop(false);
        }
        return;
      }

      const state = screenStateRef.current;

      if (state === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startLevel(selectedLevelIdRef.current);
        }
        return;
      }

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        if (!e.repeat) handleToggleMute();
        return;
      }

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        if (state === 'playing') {
          handlePause();
        } else if (state === 'paused') {
          handleResume();
        }
        return;
      }

      if (state === 'gameover') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (modalKindRef.current === 'victory' && selectedLevelIdRef.current < LEVELS.length) {
            handleNextLevel();
          } else {
            handleRestart();
          }
        }
        return;
      }

      if (state !== 'playing') return;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) handleUseTool();
        return;
      }

      if (e.key === '1') {
        e.preventDefault();
        if (!e.repeat) handleSelectTool('mallet');
        return;
      }
      if (e.key === '2') {
        e.preventDefault();
        if (!e.repeat) handleSelectTool('hook');
        return;
      }
      if (e.key === '3') {
        e.preventDefault();
        if (!e.repeat) handleSelectTool('freeze');
        return;
      }
      if (e.key === '4') {
        e.preventDefault();
        if (!e.repeat) handleSelectTool('phase');
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        if (!e.repeat) handleToggleMinimap();
        return;
      }

      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        if (!e.repeat) handleUndo();
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (!e.repeat) handleRestartCheckpoint();
        return;
      }

      const dir = keyToDirection(e.key);
      if (dir) {
        e.preventDefault();
        heldKeys.add(dir);
        if (!e.repeat) {
          managerRef.current?.setHeldDirection(dir);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const dir = keyToDirection(e.key);
      if (dir) {
        heldKeys.delete(dir);
        const remaining = Array.from(heldKeys);
        managerRef.current?.setHeldDirection(remaining.length > 0 ? remaining[remaining.length - 1] : null);
      }
    };

    const clearHeld = () => {
      heldKeys.clear();
      managerRef.current?.setHeldDirection(null);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
    };
  }, [
    startLevel,
    handlePause,
    handleResume,
    handleUndo,
    handleRestart,
    handleRestartCheckpoint,
    handleToggleMinimap,
    handleNextLevel,
    handleToggleMute,
    handleUseTool,
    handleSelectTool,
    handleCloseSettings,
  ]);

  // Touch Swipe Gestures directly on the 3D Viewport
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onTouchStart = (e: TouchEvent) => {
      if (screenStateRef.current !== 'playing' || showArmorShopRef.current || showSettingsRef.current || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || screenStateRef.current !== 'playing' || showArmorShopRef.current || showSettingsRef.current || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      const threshold = 28;
      if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
        const dir: Direction =
          Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        managerRef.current?.requestMove(dir);
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }
    };

    const onTouchEnd = () => {
      tracking = false;
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

  const maxHearts = getMaxHeartsForArmor(profile.equippedArmor);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#12100e]">
      {/* Isolated Imperative Three.js Canvas Mount (never re-rendered by React HUD updates) */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen & Live Biome/Chamber Select Overlay */}
      {screenState === 'title' && (
        <TitleOverlay
          selectedLevelId={selectedLevelId}
          progress={progress}
          walletDiamonds={profile.walletDiamonds}
          maxHearts={maxHearts}
          muted={muted}
          speedrunMode={speedrunMode}
          onSelectLevel={previewLevelOnTitle}
          onStartGame={startLevel}
          onOpenArmorShop={() => setShowArmorShop(true)}
          onOpenSettings={handleOpenSettings}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* World-Matched In-Game HUD + Compass + Toolbelt + Fog-of-War Minimap + Mobile D-Pad & Action */}
      {screenState !== 'title' && (
        <GameHud
          hud={hud}
          walletDiamonds={profile.walletDiamonds}
          minimap={minimap}
          showMinimap={showMinimap}
          relicBanner={relicBanner}
          muted={muted}
          showDpad={showDpad}
          speedrunMode={speedrunMode}
          speedrunSplits={speedrunData.splits}
          isPlaying={screenState === 'playing' && !showSettings && !showArmorShop && !modalKind}
          getLiveElapsedMs={getLiveElapsedMs}
          onUndo={handleUndo}
          onRestartCheckpoint={handleRestartCheckpoint}
          onToggleMinimap={handleToggleMinimap}
          onOpenLevels={handleOpenLevels}
          onOpenSettings={handleOpenSettings}
          onClearSplits={handleClearSplits}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onToggleDpad={() => setShowDpad((v) => !v)}
          onDpadStep={(d) => managerRef.current?.requestMove(d, false)}
          onSelectTool={handleSelectTool}
          onUseTool={handleUseTool}
        />
      )}

      {/* Focused Status Modal (Pause / Victory / Defeat / Chapter Select) */}
      {modalKind && screenState !== 'title' && (
        <StatusModal
          kind={modalKind}
          hud={hud}
          progress={progress}
          walletDiamonds={profile.walletDiamonds}
          muted={muted}
          isNewBestTime={isNewBestTime}
          isNewBestGrade={isNewBestGrade}
          speedrunMode={speedrunMode}
          speedrunSplits={speedrunData.splits}
          speedrunBestSplits={speedrunData.bestSplits}
          latestSplit={latestSplit}
          onResume={handleResume}
          onRestart={handleRestart}
          onRestartCheckpoint={handleRestartCheckpoint}
          onNextLevel={handleNextLevel}
          onSelectLevel={startLevel}
          onOpenLevels={handleOpenLevels}
          onOpenArmorShop={() => setShowArmorShop(true)}
          onOpenSettings={handleOpenSettings}
          onToggleSpeedrunMode={handleToggleSpeedrunMode}
          onToggleMute={handleToggleMute}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* Explorer Armor Forge Modal (accessible from Title Screen & between chapters) */}
      {showArmorShop && (
        <ArmorShopModal
          profile={profile}
          onBuyOrEquip={handleBuyOrEquipArmor}
          onClose={() => setShowArmorShop(false)}
        />
      )}

      {/* Expedition Settings Modal (Speedrun Mode, Audio, Touch D-Pad, Splits Log) */}
      {showSettings && (
        <SettingsModal
          speedrunMode={speedrunMode}
          muted={muted}
          musicVolume={musicVolume}
          currentTrackId={currentTrackId}
          showDpad={showDpad}
          splits={speedrunData.splits}
          onToggleSpeedrunMode={handleToggleSpeedrunMode}
          onToggleMute={handleToggleMute}
          onChangeMusicVolume={handleChangeMusicVolume}
          onToggleDpad={() => setShowDpad((v) => !v)}
          onClearSplits={handleClearSplits}
          onClose={handleCloseSettings}
        />
      )}
    </div>
  );
}
