import {
  computeEffectiveMusicVolume,
  isMusicDuckedForScreen,
  loadMusicVolume,
  MUSIC_TRACKS,
  MusicTrackId,
  resolveMusicTrack,
  saveMusicVolume,
} from './music';
import { AppScreenState, BiomeId, GameEvent } from './types';

interface ActiveMusicDeck {
  trackId: MusicTrackId;
  url: string;
  audio: HTMLAudioElement;
}

interface FadingMusicDeck {
  audio: HTMLAudioElement;
  fromVol: number;
  startedAt: number;
  durationMs: number;
}

const CROSSFADE_MS = 750;
const GAIN_RAMP_MS = 260;

export class TempleAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  // Dual-deck crossfading orchestral MP3 soundtrack state
  private musicVolume: number = loadMusicVolume();
  private currentTrackId: MusicTrackId = 'menu';
  private screenState: AppScreenState = 'title';
  private modalDucked = false;
  private activeDeck: ActiveMusicDeck | null = null;
  private fadingDecks: FadingMusicDeck[] = [];
  private activeFromVol = 0;
  private activeTargetVol = 0;
  private activeFadeStart = 0;
  private activeFadeDurationMs = CROSSFADE_MS;
  private fadeRafId: number | null = null;
  private disposed = false;
  private trackListeners = new Set<(trackId: MusicTrackId) => void>();

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    this.updateMusicTargetVolume(GAIN_RAMP_MS);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.updateMusicTargetVolume(GAIN_RAMP_MS);
    return this.muted;
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMusicVolume(volume: number): number {
    this.musicVolume = saveMusicVolume(volume);
    this.updateMusicTargetVolume(GAIN_RAMP_MS);
    return this.musicVolume;
  }

  public setModalDucked(ducked: boolean): void {
    if (this.modalDucked === ducked) return;
    this.modalDucked = ducked;
    this.updateMusicTargetVolume(GAIN_RAMP_MS);
  }

  public getCurrentTrackId(): MusicTrackId {
    return this.currentTrackId;
  }

  public onTrackChange(listener: (trackId: MusicTrackId) => void): () => void {
    this.trackListeners.add(listener);
    return () => {
      this.trackListeners.delete(listener);
    };
  }

  public unlock(): void {
    if (this.disposed) return;
    try {
      if (typeof window === 'undefined') return;
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.noiseBuffer = this.createNoiseBuffer(this.ctx);
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.ensureActiveDeckPlaying();
    } catch {
      // Audio unavailable in headless or restricted context
    }
  }

  public setMusicState(
    screenState: AppScreenState,
    biome: BiomeId,
    bossActive: boolean,
  ): MusicTrackId {
    this.screenState = screenState;
    const nextTrackId = resolveMusicTrack(screenState, biome, bossActive);
    const trackChanged = this.currentTrackId !== nextTrackId;
    this.currentTrackId = nextTrackId;
    if (trackChanged) {
      for (const listener of this.trackListeners) {
        listener(nextTrackId);
      }
    }

    if (this.disposed || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return nextTrackId;
    }

    const meta = MUSIC_TRACKS[nextTrackId];
    const baseUrl = import.meta.env?.BASE_URL ?? '/';
    const trackUrl = meta.url.startsWith('/')
      ? `${baseUrl.replace(/\/$/, '')}${meta.url}`
      : meta.url;
    const targetVol = this.computeTargetVolume();

    // Same MP3 file already loaded (e.g., stage restart or Title -> Siberia): keep seamless playback
    if (this.activeDeck && this.activeDeck.url === trackUrl) {
      this.activeDeck.trackId = nextTrackId;
      this.rampActiveVolumeTo(targetVol, GAIN_RAMP_MS);
      this.ensureActiveDeckPlaying();
      return nextTrackId;
    }

    // Move outgoing deck to crossfade-out queue
    if (this.activeDeck) {
      const outgoing = this.activeDeck.audio;
      const startVol = Number.isFinite(outgoing.volume) ? outgoing.volume : 0;
      if (startVol <= 0.002 || outgoing.paused) {
        this.stopAndReleaseAudio(outgoing);
      } else {
        this.fadingDecks.push({
          audio: outgoing,
          fromVol: startVol,
          startedAt: this.nowMs(),
          durationMs: CROSSFADE_MS,
        });
      }
      this.activeDeck = null;
    }

    // Create fresh looping deck for incoming track
    try {
      const audio = new Audio(trackUrl);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      this.activeDeck = {
        trackId: nextTrackId,
        url: trackUrl,
        audio,
      };
      this.activeFromVol = 0;
      this.activeTargetVol = targetVol;
      this.activeFadeStart = this.nowMs();
      this.activeFadeDurationMs = CROSSFADE_MS;
      this.ensureActiveDeckPlaying();
      this.scheduleFadeLoop();
    } catch {
      // Ignore audio construction failures in non-audio environments
    }

    return nextTrackId;
  }

  private nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private computeTargetVolume(): number {
    const meta = MUSIC_TRACKS[this.currentTrackId];
    const ducked = isMusicDuckedForScreen(this.screenState, this.modalDucked);
    return computeEffectiveMusicVolume({
      userVolume: this.musicVolume,
      trackBaseVolume: meta.baseVolume,
      muted: this.muted,
      ducked,
    });
  }

  private updateMusicTargetVolume(durationMs: number): void {
    const targetVol = this.computeTargetVolume();
    this.rampActiveVolumeTo(targetVol, durationMs);
    if (targetVol > 0) {
      this.ensureActiveDeckPlaying();
    }
  }

  private rampActiveVolumeTo(targetVol: number, durationMs: number): void {
    if (!this.activeDeck) {
      this.activeTargetVol = targetVol;
      return;
    }
    const current = Number.isFinite(this.activeDeck.audio.volume) ? this.activeDeck.audio.volume : 0;
    this.activeFromVol = current;
    this.activeTargetVol = targetVol;
    this.activeFadeStart = this.nowMs();
    this.activeFadeDurationMs = Math.max(16, durationMs);
    this.scheduleFadeLoop();
  }

  private ensureActiveDeckPlaying(): void {
    if (this.disposed || !this.activeDeck) return;
    if (this.activeTargetVol <= 0.001) return;
    const el = this.activeDeck.audio;
    if (!el.paused) return;
    try {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            if (this.disposed || !this.activeDeck || this.activeDeck.audio !== el) return;
            // Start a clean fade-in from 0 if playback was waiting for first user gesture
            if (el.volume < this.activeTargetVol * 0.95) {
              this.rampActiveVolumeTo(this.activeTargetVol, 420);
            }
          })
          .catch(() => {
            // Autoplay blocked until first user gesture; unlock() will retry seamlessly
          });
      }
    } catch {
      // Ignore play errors in restricted environments
    }
  }

  private scheduleFadeLoop(): void {
    if (this.disposed || typeof window === 'undefined' || this.fadeRafId !== null) return;
    this.fadeRafId = window.requestAnimationFrame(() => {
      this.fadeRafId = null;
      this.stepFades();
    });
  }

  private stepFades(): void {
    if (this.disposed) return;
    const now = this.nowMs();
    let keepRunning = false;

    // Step active deck fade
    if (this.activeDeck) {
      const elapsed = now - this.activeFadeStart;
      const t = Math.max(0, Math.min(1, elapsed / this.activeFadeDurationMs));
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const nextVol = Math.max(
        0,
        Math.min(1, this.activeFromVol + (this.activeTargetVol - this.activeFromVol) * eased),
      );
      try {
        this.activeDeck.audio.volume = nextVol;
      } catch {
        // Ignore volume errors
      }
      if (t < 1) {
        keepRunning = true;
      }
    }

    // Step outgoing crossfading decks
    if (this.fadingDecks.length > 0) {
      const remaining: FadingMusicDeck[] = [];
      for (const deck of this.fadingDecks) {
        const elapsed = now - deck.startedAt;
        const t = Math.max(0, Math.min(1, elapsed / deck.durationMs));
        const nextVol = Math.max(0, Math.min(1, deck.fromVol * (1 - t)));
        if (t >= 1 || nextVol <= 0.002) {
          this.stopAndReleaseAudio(deck.audio);
        } else {
          try {
            deck.audio.volume = nextVol;
          } catch {
            // Ignore volume errors
          }
          remaining.push(deck);
          keepRunning = true;
        }
      }
      this.fadingDecks = remaining;
    }

    if (keepRunning) {
      this.scheduleFadeLoop();
    }
  }

  private stopAndReleaseAudio(audio: HTMLAudioElement): void {
    try {
      audio.volume = 0;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch {
      // Ignore teardown errors
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.fadeRafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
    if (this.activeDeck) {
      this.stopAndReleaseAudio(this.activeDeck.audio);
      this.activeDeck = null;
    }
    for (const deck of this.fadingDecks) {
      this.stopAndReleaseAudio(deck.audio);
    }
    this.fadingDecks = [];
    this.trackListeners.clear();
    try {
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 0.6;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private getCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private jitter(base: number, pct = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  public playEvents(events: GameEvent[], biome: BiomeId): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'step':
          this.playFootstep(biome);
          break;
        case 'dig':
          this.playDig(biome);
          break;
        case 'boulder_push':
          this.playBoulderScrape();
          break;
        case 'boulder_rumble':
          this.playBoulderRumble();
          break;
        case 'boulder_land':
          this.playBoulderThud();
          break;
        case 'diamond':
          this.playDiamondChime(ev.combo ?? 1);
          break;
        case 'purple_diamond':
          this.playPurpleDiamondChime();
          break;
        case 'ruby':
          this.playRubyChime();
          break;
        case 'chest':
          this.playChestCreak();
          break;
        case 'tool_unlock':
          this.playRubyChime();
          break;
        case 'tool_mallet':
          this.playMalletSwing();
          break;
        case 'tool_hook':
          this.playHookZip();
          break;
        case 'tool_freeze':
          this.playFreezeBlast();
          break;
        case 'tool_phase':
          this.playPhaseDash();
          break;
        case 'wall_break':
          this.playWallBreak();
          break;
        case 'water_freeze':
        case 'enemy_freeze':
          this.playIceFreeze();
          break;
        case 'knight_wake':
          this.playKnightWake();
          break;
        case 'bomb_push':
          this.playBombFuse();
          break;
        case 'bomb_tick':
          this.playBombTick();
          break;
        case 'bomb_explode':
          this.playBombExplode();
          break;
        case 'false_wall':
          this.playSecretWall();
          break;
        case 'key':
          this.playKeyPickup();
          break;
        case 'door_unlock':
          this.playDoorUnlock();
          break;
        case 'plate_press':
          this.playPlateClick();
          break;
        case 'gate_toggle':
          this.playGateClank();
          break;
        case 'switch_toggle':
          this.playSwitchToggle();
          break;
        case 'teleport':
          this.playTeleportWarp();
          break;
        case 'dart_fire':
          this.playDartFire();
          break;
        case 'dart_block':
          this.playDartBlock();
          break;
        case 'fire_blast':
          this.playFireWhoosh();
          break;
        case 'trap_freeze':
          this.playIceFreeze();
          break;
        case 'boss_phase':
          this.playBossSealBreak();
          break;
        case 'boss_telegraph':
          this.playBossTelegraph();
          break;
        case 'boss_attack':
          this.playBossAttack();
          break;
        case 'boss_shield':
          this.playBossShieldClang();
          break;
        case 'boss_core_hit':
          this.playBossCoreHit();
          break;
        case 'boss_defeat':
          this.playBossDefeat();
          break;
        case 'ice_slide':
          this.playIceSlide();
          break;
        case 'ice_crack':
          this.playIceCrack();
          break;
        case 'ice_break':
          this.playIceShatter();
          break;
        case 'spike_extend':
          this.playSpikeSnap();
          break;
        case 'snake_crush':
          this.playSnakeCrush();
          break;
        case 'player_hurt':
          this.playHurt();
          break;
        case 'checkpoint':
          this.playCheckpoint();
          break;
        case 'portal_open':
          this.playPortalOpen();
          break;
        case 'victory':
          this.playVictoryFanfare();
          break;
        case 'defeat':
          this.playDefeatSting();
          break;
        case 'undo':
          this.playUndo();
          break;
      }
    }
  }

  public playShopPurchase(): void {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.3, 'triangle', 0.13, i * 0.065);
    });
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.012, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    const ctx = this.getCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playFootstep(biome: BiomeId): void {
    if (biome === 'siberia') {
      this.playNoise('bandpass', this.jitter(2200), 1.8, 0.055, 0.08);
      this.playTone(this.jitter(170), 90, 0.045, 'triangle', 0.04);
    } else {
      this.playTone(this.jitter(140), 75, 0.05, 'triangle', 0.07);
      this.playNoise('bandpass', this.jitter(950), 2.0, 0.035, 0.05);
    }
  }

  private playDig(biome: BiomeId): void {
    const freq = biome === 'siberia' ? 1400 : 620;
    this.playNoise('bandpass', this.jitter(freq), 1.2, 0.14, 0.16);
    this.playTone(this.jitter(120), 55, 0.11, 'sine', 0.1);
  }

  private playBoulderScrape(): void {
    this.playNoise('lowpass', this.jitter(360), 0.9, 0.18, 0.18);
    this.playTone(this.jitter(95), 62, 0.16, 'sawtooth', 0.06);
  }

  private playBoulderRumble(): void {
    this.playNoise('lowpass', 240, 1.5, 0.24, 0.14);
    this.playTone(72, 54, 0.25, 'triangle', 0.09);
  }

  private playBoulderThud(): void {
    this.playTone(110, 34, 0.22, 'sine', 0.26);
    this.playNoise('lowpass', 300, 0.8, 0.18, 0.2);
  }

  private playDiamondChime(combo: number): void {
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const idx = Math.min(combo - 1, pentatonic.length - 1);
    const base = pentatonic[Math.max(0, idx)];
    this.playTone(base, base * 1.01, 0.24, 'sine', 0.14);
    this.playTone(base * 1.5, base * 1.52, 0.28, 'triangle', 0.09, 0.045);
  }

  private playRubyChime(): void {
    // Celebratory Diamond Rush-style ascending crystal fanfare chime
    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
    notes.forEach((n, i) => {
      const delay = 0.08 + i * 0.075;
      this.playTone(n, n * 1.015, 0.42, 'sine', 0.14, delay);
      this.playTone(n * 2, n * 2.01, 0.28, 'triangle', 0.055, delay + 0.02);
    });
    // Warm sparkling triad sustain at the peak
    this.playTone(1174.66, 1174.66, 0.55, 'sine', 0.09, 0.46);
    this.playTone(1479.98, 1479.98, 0.58, 'triangle', 0.08, 0.46);
  }

  private playChestCreak(): void {
    // Crisp wooden hinge lift + metallic clasp pop
    this.playTone(210, 340, 0.13, 'triangle', 0.09);
    this.playTone(420, 620, 0.11, 'sine', 0.07, 0.06);
    this.playNoise('bandpass', 1400, 2.2, 0.09, 0.07, 0.02);
  }

  private playSecretWall(): void {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.4, 'sine', 0.1, i * 0.05);
    });
  }

  private playKeyPickup(): void {
    this.playTone(987.77, 1046.5, 0.12, 'triangle', 0.13);
    this.playTone(1318.5, 1567.98, 0.22, 'sine', 0.13, 0.06);
  }

  private playDoorUnlock(): void {
    this.playTone(240, 180, 0.1, 'square', 0.09);
    this.playTone(360, 480, 0.16, 'triangle', 0.11, 0.07);
    this.playNoise('bandpass', 1200, 2.5, 0.1, 0.1, 0.05);
  }

  private playPlateClick(): void {
    this.playTone(280, 150, 0.07, 'square', 0.08);
  }

  private playGateClank(): void {
    this.playNoise('bandpass', 780, 3.0, 0.16, 0.16);
    this.playTone(185, 120, 0.18, 'sawtooth', 0.08);
  }

  private playIceSlide(): void {
    this.playNoise('highpass', 2400, 1.5, 0.14, 0.08);
    this.playTone(720, 960, 0.12, 'sine', 0.04);
  }

  private playIceCrack(): void {
    this.playNoise('highpass', 3200, 2.0, 0.09, 0.14);
    this.playTone(1100, 420, 0.08, 'triangle', 0.08);
  }

  private playIceShatter(): void {
    this.playNoise('bandpass', 2800, 1.0, 0.2, 0.16);
    this.playTone(900, 260, 0.18, 'triangle', 0.1);
    this.playTone(1450, 520, 0.14, 'sine', 0.07, 0.04);
  }

  private playSpikeSnap(): void {
    this.playNoise('highpass', 1800, 2.4, 0.08, 0.1);
    this.playTone(340, 160, 0.08, 'sawtooth', 0.06);
  }

  private playSnakeCrush(): void {
    this.playTone(260, 75, 0.2, 'sawtooth', 0.12);
    this.playNoise('lowpass', 480, 1.0, 0.2, 0.18);
  }

  private playHurt(): void {
    this.playTone(210, 88, 0.28, 'sawtooth', 0.16);
    this.playTone(165, 65, 0.3, 'triangle', 0.14, 0.04);
  }

  private playCheckpoint(): void {
    this.playNoise('bandpass', 540, 0.8, 0.28, 0.13);
    this.playTone(392, 587.33, 0.22, 'triangle', 0.11);
    this.playTone(587.33, 783.99, 0.3, 'sine', 0.12, 0.09);
  }

  private playPortalOpen(): void {
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
    chord.forEach((f, i) => {
      this.playTone(f, f * 1.02, 0.55, 'sine', 0.1, i * 0.06);
    });
  }

  private playVictoryFanfare(): void {
    const melody = [
      { f: 523.25, t: 0, d: 0.18 },
      { f: 659.25, t: 0.14, d: 0.18 },
      { f: 783.99, t: 0.28, d: 0.18 },
      { f: 1046.5, t: 0.42, d: 0.52 },
    ];
    melody.forEach((m) => {
      this.playTone(m.f, m.f, m.d, 'triangle', 0.14, m.t);
      this.playTone(m.f * 0.5, m.f * 0.5, m.d, 'sine', 0.09, m.t);
    });
  }

  private playDefeatSting(): void {
    const notes = [311.13, 277.18, 246.94, 196.0];
    notes.forEach((f, i) => {
      this.playTone(f, f * 0.96, 0.28, 'triangle', 0.12, i * 0.13);
    });
  }

  private playUndo(): void {
    this.playTone(460, 320, 0.1, 'sine', 0.09);
  }

  private playPurpleDiamondChime(): void {
    this.playTone(698.46, 740, 0.18, 'sine', 0.12);
    this.playTone(1046.5, 1108.73, 0.22, 'triangle', 0.09, 0.045);
  }

  private playMalletSwing(): void {
    this.playNoise('bandpass', 520, 1.4, 0.14, 0.16);
    this.playTone(220, 95, 0.15, 'triangle', 0.14);
  }

  private playHookZip(): void {
    this.playTone(640, 1420, 0.14, 'sawtooth', 0.07);
    this.playNoise('highpass', 2200, 1.8, 0.12, 0.1);
  }

  private playFreezeBlast(): void {
    this.playNoise('highpass', 2600, 1.4, 0.22, 0.14);
    this.playTone(1320, 660, 0.22, 'sine', 0.12);
    this.playTone(1760, 1174.66, 0.24, 'triangle', 0.08, 0.04);
  }

  private playPhaseDash(): void {
    this.playNoise('bandpass', 1800, 1.6, 0.16, 0.11);
    this.playTone(440, 1174.66, 0.18, 'sine', 0.13);
    this.playTone(659.25, 1567.98, 0.22, 'triangle', 0.085, 0.035);
  }

  private playWallBreak(): void {
    this.playTone(125, 42, 0.24, 'sawtooth', 0.18);
    this.playNoise('lowpass', 520, 0.9, 0.24, 0.24);
  }

  private playIceFreeze(): void {
    this.playTone(1174.66, 1567.98, 0.22, 'sine', 0.12);
    this.playTone(1567.98, 2093, 0.26, 'triangle', 0.08, 0.05);
  }

  private playKnightWake(): void {
    this.playTone(190, 290, 0.22, 'sawtooth', 0.14);
    this.playNoise('bandpass', 1200, 3.0, 0.2, 0.15);
  }

  private playBombFuse(): void {
    this.playNoise('highpass', 3000, 1.2, 0.16, 0.12);
    this.playTone(320, 420, 0.1, 'triangle', 0.07);
  }

  private playBombTick(): void {
    this.playTone(880, 740, 0.06, 'square', 0.08);
  }

  private playBombExplode(): void {
    this.playTone(95, 24, 0.42, 'sawtooth', 0.26);
    this.playNoise('lowpass', 420, 0.6, 0.42, 0.3);
  }

  private playSwitchToggle(): void {
    this.playTone(340, 560, 0.12, 'triangle', 0.13);
    this.playTone(680, 920, 0.16, 'sine', 0.1, 0.05);
    this.playNoise('bandpass', 1500, 2.4, 0.08, 0.08);
  }

  private playTeleportWarp(): void {
    const notes = [440, 659.25, 987.77, 1318.5];
    notes.forEach((f, i) => {
      this.playTone(f, f * 1.18, 0.22, 'sine', 0.1, i * 0.04);
    });
  }

  private playDartFire(): void {
    this.playNoise('highpass', 2400, 2.0, 0.08, 0.11);
    this.playTone(760, 290, 0.09, 'triangle', 0.08);
  }

  private playDartBlock(): void {
    this.playTone(420, 180, 0.08, 'square', 0.08);
    this.playNoise('bandpass', 1900, 3.0, 0.07, 0.1);
  }

  private playFireWhoosh(): void {
    this.playNoise('bandpass', 460, 0.9, 0.32, 0.16);
    this.playTone(130, 68, 0.26, 'sawtooth', 0.07);
  }

  private playBossSealBreak(): void {
    this.playTone(150, 48, 0.42, 'sawtooth', 0.22);
    this.playNoise('bandpass', 1100, 1.2, 0.34, 0.24);
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.04, 0.32, 'triangle', 0.11, 0.08 + i * 0.06);
    });
  }

  private playBossTelegraph(): void {
    // Rising ominous resonant charge warning before boss slam
    this.playTone(135, 340, 0.36, 'sawtooth', 0.11);
    this.playTone(270, 540, 0.32, 'triangle', 0.09, 0.05);
    this.playNoise('bandpass', 620, 2.2, 0.28, 0.08, 0.04);
  }

  private playBossAttack(): void {
    // Heavy seismic shockwave impact boom
    this.playTone(108, 30, 0.34, 'sawtooth', 0.22);
    this.playTone(68, 24, 0.38, 'sine', 0.24);
    this.playNoise('lowpass', 480, 0.75, 0.32, 0.26);
  }

  private playBossShieldClang(): void {
    // Metallic armored deflection clang (hit bounced off shield!)
    this.playTone(820, 460, 0.16, 'square', 0.12);
    this.playTone(1240, 910, 0.18, 'triangle', 0.1, 0.02);
    this.playNoise('highpass', 2400, 3.0, 0.12, 0.14);
  }

  private playBossCoreHit(): void {
    // Heavy crystal shatter impact on exposed boss core (not yet dead!)
    this.playTone(190, 58, 0.32, 'sawtooth', 0.2);
    this.playTone(660, 987.77, 0.24, 'triangle', 0.13, 0.04);
    this.playNoise('bandpass', 1500, 1.4, 0.24, 0.2);
  }

  private playBossDefeat(): void {
    this.playTone(120, 30, 0.55, 'sawtooth', 0.26);
    this.playNoise('lowpass', 620, 0.7, 0.52, 0.28);
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((f, i) => {
      this.playTone(f, f * 1.02, 0.48, 'sine', 0.13, 0.14 + i * 0.08);
    });
  }
}
