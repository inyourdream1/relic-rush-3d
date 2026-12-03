import { AppScreenState, BiomeId } from './types';

export type MusicTrackId = 'menu' | 'angkor' | 'bavaria' | 'siberia' | 'caldera' | 'boss';

export interface MusicTrackMeta {
  id: MusicTrackId;
  title: string;
  subtitle: string;
  url: string;
  /** Per-track gain trim so orchestral dynamics sit cleanly beneath SFX */
  baseVolume: number;
}

export const DEFAULT_MUSIC_VOLUME = 0.55;
export const DUCKED_MUSIC_MULTIPLIER = 0.42;
export const MUSIC_VOLUME_STORAGE_KEY = 'relic_rush_3d_music_volume_v1';

export const MUSIC_TRACKS: Record<MusicTrackId, MusicTrackMeta> = {
  menu: {
    id: 'menu',
    title: 'Threshold of the Zenith',
    subtitle: 'Main Expedition Theme',
    url: '/assets/aistudio/Threshold_of_the_Zenith_main_menu_17979c51.mp3',
    baseVolume: 0.78,
  },
  angkor: {
    id: 'angkor',
    title: 'Canopy Secrets',
    subtitle: 'World 1 · Angkor Jungle',
    url: '/assets/aistudio/Canopy_Secrets_ac2095de.mp3',
    baseVolume: 0.76,
  },
  bavaria: {
    id: 'bavaria',
    title: 'Iron and Candlelight',
    subtitle: 'World 2 · Bavaria Castle',
    url: '/assets/aistudio/Iron_and_Candlelight_2cb02ccc.mp3',
    baseVolume: 0.78,
  },
  siberia: {
    id: 'siberia',
    title: 'Threshold of the Zenith',
    subtitle: 'World 3 · Siberia Ice',
    url: '/assets/aistudio/Threshold_of_the_Zenith_main_menu_17979c51.mp3',
    baseVolume: 0.74,
  },
  caldera: {
    id: 'caldera',
    title: 'Beneath the Black Glass',
    subtitle: 'World 4 · Obsidian Caldera',
    url: '/assets/aistudio/Beneath_the_Black_Glass_cdc7a786.mp3',
    baseVolume: 0.78,
  },
  boss: {
    id: 'boss',
    title: 'Throne of the Colossus',
    subtitle: 'Temple Guardian Boss Battle',
    url: '/assets/aistudio/Throne_of_the_Colossus_53713e31.mp3',
    baseVolume: 0.82,
  },
};

export function clampMusicVolume(volume: number): number {
  if (!Number.isFinite(volume)) return DEFAULT_MUSIC_VOLUME;
  return Math.max(0, Math.min(1, volume));
}

export function resolveMusicTrack(
  screenState: AppScreenState,
  biome: BiomeId,
  bossActive: boolean,
): MusicTrackId {
  if (screenState === 'title') {
    return 'menu';
  }
  if (bossActive) {
    return 'boss';
  }
  return biome;
}

export function isMusicDuckedForScreen(screenState: AppScreenState, modalOpen: boolean): boolean {
  return modalOpen || screenState === 'paused' || screenState === 'gameover';
}

export interface EffectiveVolumeInput {
  userVolume: number;
  trackBaseVolume: number;
  muted: boolean;
  ducked: boolean;
}

export function computeEffectiveMusicVolume({
  userVolume,
  trackBaseVolume,
  muted,
  ducked,
}: EffectiveVolumeInput): number {
  if (muted) return 0;
  const clampedUser = clampMusicVolume(userVolume);
  const clampedBase = clampMusicVolume(trackBaseVolume);
  const duckMultiplier = ducked ? DUCKED_MUSIC_MULTIPLIER : 1;
  return Math.max(0, Math.min(1, clampedUser * clampedBase * duckMultiplier));
}

export function loadMusicVolume(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_MUSIC_VOLUME;
    }
    const raw = window.localStorage.getItem(MUSIC_VOLUME_STORAGE_KEY);
    if (raw === null) return DEFAULT_MUSIC_VOLUME;
    const parsed = Number(raw);
    return clampMusicVolume(parsed);
  } catch {
    return DEFAULT_MUSIC_VOLUME;
  }
}

export function saveMusicVolume(volume: number): number {
  const clamped = clampMusicVolume(volume);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, String(Math.round(clamped * 100) / 100));
    }
  } catch {
    // Ignore storage quota or privacy-mode failures
  }
  return clamped;
}
