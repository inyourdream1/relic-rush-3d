import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampMusicVolume,
  computeEffectiveMusicVolume,
  DEFAULT_MUSIC_VOLUME,
  DUCKED_MUSIC_MULTIPLIER,
  isMusicDuckedForScreen,
  MUSIC_TRACKS,
  MusicTrackId,
  resolveMusicTrack,
} from './music';

test('MUSIC_TRACKS maps every track ID to a valid local MP3 asset path', () => {
  const expectedIds: MusicTrackId[] = ['menu', 'angkor', 'bavaria', 'siberia', 'caldera', 'boss'];
  for (const id of expectedIds) {
    const meta = MUSIC_TRACKS[id];
    assert.ok(meta, `missing track metadata for ${id}`);
    assert.equal(meta.id, id);
    assert.ok(meta.title.length > 0);
    assert.ok(meta.url.startsWith('/assets/aistudio/'));
    assert.ok(meta.url.endsWith('.mp3'));
    assert.ok(meta.baseVolume > 0 && meta.baseVolume <= 1);
  }
});

test('resolveMusicTrack returns menu on title screen even when previewing a boss stage', () => {
  assert.equal(resolveMusicTrack('title', 'angkor', false), 'menu');
  assert.equal(resolveMusicTrack('title', 'caldera', true), 'menu');
});

test('resolveMusicTrack prioritizes boss battle theme when an undefeated boss is active', () => {
  assert.equal(resolveMusicTrack('playing', 'angkor', true), 'boss');
  assert.equal(resolveMusicTrack('playing', 'bavaria', true), 'boss');
  assert.equal(resolveMusicTrack('paused', 'caldera', true), 'boss');
  assert.equal(resolveMusicTrack('gameover', 'siberia', true), 'boss');
});

test('resolveMusicTrack transitions back to biome theme once boss is defeated', () => {
  assert.equal(resolveMusicTrack('playing', 'angkor', false), 'angkor');
  assert.equal(resolveMusicTrack('playing', 'bavaria', false), 'bavaria');
  assert.equal(resolveMusicTrack('playing', 'siberia', false), 'siberia');
  assert.equal(resolveMusicTrack('playing', 'caldera', false), 'caldera');
});

test('computeEffectiveMusicVolume handles mute, ducking, and clamping accurately', () => {
  assert.equal(
    computeEffectiveMusicVolume({
      userVolume: 0.8,
      trackBaseVolume: 0.75,
      muted: true,
      ducked: false,
    }),
    0,
  );

  const normal = computeEffectiveMusicVolume({
    userVolume: 0.8,
    trackBaseVolume: 0.75,
    muted: false,
    ducked: false,
  });
  assert.ok(Math.abs(normal - 0.6) < 1e-6);

  const ducked = computeEffectiveMusicVolume({
    userVolume: 0.8,
    trackBaseVolume: 0.75,
    muted: false,
    ducked: true,
  });
  assert.ok(Math.abs(ducked - 0.6 * DUCKED_MUSIC_MULTIPLIER) < 1e-6);

  assert.equal(clampMusicVolume(-0.4), 0);
  assert.equal(clampMusicVolume(1.9), 1);
  assert.equal(clampMusicVolume(Number.NaN), DEFAULT_MUSIC_VOLUME);
});

test('isMusicDuckedForScreen ducks music on pause, gameover, or open modals', () => {
  assert.equal(isMusicDuckedForScreen('title', false), false);
  assert.equal(isMusicDuckedForScreen('playing', false), false);
  assert.equal(isMusicDuckedForScreen('playing', true), true);
  assert.equal(isMusicDuckedForScreen('title', true), true);
  assert.equal(isMusicDuckedForScreen('paused', false), true);
  assert.equal(isMusicDuckedForScreen('gameover', false), true);
});
