import * as THREE from 'three';
import { BiomeId } from './types';

export interface RelicSparkleAnchor {
  id: string;
  wx: number;
  wz: number;
  baseY: number;
  colorHex: number;
  active: boolean;
  /** Optional index into engine.state.pickups (-1 for teleporters/portal) */
  pickupIdx: number;
  /** True only for the exit portal anchor */
  isPortal?: boolean;
}

export interface SteamEmitter {
  wx: number;
  wz: number;
  baseY: number;
  /** 0.5 (subtle fissure) to 1.35 (magma chasm / fire vent) */
  intensity: number;
  /** Warm ember-lit steam tint for vents & magma fissures */
  warm: boolean;
}

interface BiomeDustStyle {
  palette: [number, number, number];
  driftX: number;
  driftY: number;
  driftZ: number;
  baseAlpha: number;
  minSize: number;
  maxSize: number;
}

const BIOME_DUST_STYLES: Record<BiomeId, BiomeDustStyle> = {
  angkor: {
    palette: [0xffe7a8, 0xbef264, 0xfde68a],
    driftX: 0.16,
    driftY: 0.11,
    driftZ: 0.08,
    baseAlpha: 0.68,
    minSize: 0.22,
    maxSize: 0.44,
  },
  bavaria: {
    palette: [0xfde68a, 0xfba94c, 0xdbeafe],
    driftX: 0.11,
    driftY: 0.08,
    driftZ: -0.06,
    baseAlpha: 0.62,
    minSize: 0.2,
    maxSize: 0.4,
  },
  siberia: {
    palette: [0xe0f2fe, 0x7dd3fc, 0xffffff],
    driftX: 0.24,
    driftY: -0.16,
    driftZ: 0.12,
    baseAlpha: 0.76,
    minSize: 0.22,
    maxSize: 0.46,
  },
  caldera: {
    palette: [0xff8a3d, 0xffc86b, 0xd6c7bc],
    driftX: 0.14,
    driftY: 0.34,
    driftZ: -0.09,
    baseAlpha: 0.78,
    minSize: 0.22,
    maxSize: 0.48,
  },
};

const DUST_COUNT = 120;
const SPARKLE_COUNT = 108;
const STEAM_COUNT = 84;
const MAX_VISIBLE_CANDIDATES = 256;

const POINT_VERTEX_SHADER = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uPixelRatio;
uniform float uScale;
varying float vAlpha;
varying vec3 vColor;

void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float dist = max(1.0, -mvPosition.z);
  gl_PointSize = clamp(aSize * uPixelRatio * (uScale / dist), 1.5, 118.0);
}
`;

const POINT_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;

void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  float alpha = tex.a * vAlpha;
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(tex.rgb * vColor, alpha);
}
`;

function createSoftMoteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cx, 1, cx, cx, cx);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.82)');
    grad.addColorStop(0.62, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStarSparkleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    // Soft luminous halo
    const halo = ctx.createRadialGradient(cx, cx, 1, cx, cx, cx * 0.88);
    halo.addColorStop(0.0, 'rgba(255,255,255,0.95)');
    halo.addColorStop(0.24, 'rgba(255,255,255,0.52)');
    halo.addColorStop(0.65, 'rgba(255,255,255,0.08)');
    halo.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    // Crisp 4-point magical star rays
    ctx.save();
    ctx.translate(cx, cx);
    for (let ray = 0; ray < 2; ray++) {
      ctx.save();
      ctx.rotate((ray * Math.PI) / 2);
      const g = ctx.createLinearGradient(-cx * 0.92, 0, cx * 0.92, 0);
      g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      g.addColorStop(0.42, 'rgba(255,255,255,0.65)');
      g.addColorStop(0.5, 'rgba(255,255,255,1.0)');
      g.addColorStop(0.58, 'rgba(255,255,255,0.65)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-cx * 0.92, 0);
      ctx.quadraticCurveTo(0, -3.8, cx * 0.92, 0);
      ctx.quadraticCurveTo(0, 3.8, -cx * 0.92, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Subtle diagonal cross glint
    ctx.rotate(Math.PI / 4);
    ctx.globalAlpha = 0.45;
    for (let ray = 0; ray < 2; ray++) {
      ctx.save();
      ctx.rotate((ray * Math.PI) / 2);
      const g = ctx.createLinearGradient(-cx * 0.45, 0, cx * 0.45, 0);
      g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-cx * 0.45, 0);
      ctx.quadraticCurveTo(0, -2.2, cx * 0.45, 0);
      ctx.quadraticCurveTo(0, 2.2, -cx * 0.45, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSteamPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Organic multi-lobe cloud wisp for authentic translucent rising steam
    const lobes: Array<[number, number, number, number]> = [
      [64, 64, 46, 0.72],
      [48, 58, 35, 0.56],
      [80, 60, 35, 0.56],
      [62, 45, 33, 0.5],
      [56, 78, 31, 0.44],
      [74, 76, 29, 0.42],
    ];
    for (const [lx, ly, r, a] of lobes) {
      const grad = ctx.createRadialGradient(lx, ly, 2, lx, ly, r);
      grad.addColorStop(0.0, `rgba(255,255,255,${a})`);
      grad.addColorStop(0.45, `rgba(248,250,252,${a * 0.58})`);
      grad.addColorStop(0.8, `rgba(235,240,245,${a * 0.16})`);
      grad.addColorStop(1.0, 'rgba(235,240,245,0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, ly, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface PointLayerBuffers {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  alphas: Float32Array;
  posAttr: THREE.BufferAttribute;
  colAttr: THREE.BufferAttribute;
  sizeAttr: THREE.BufferAttribute;
  alphaAttr: THREE.BufferAttribute;
}

function createPointLayer(
  count: number,
  texture: THREE.CanvasTexture,
  pixelRatio: number,
  scale: number,
  blending: THREE.Blending,
  renderOrder: number,
): PointLayerBuffers {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);

  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  const sizeAttr = new THREE.BufferAttribute(sizes, 1);
  const alphaAttr = new THREE.BufferAttribute(alphas, 1);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  sizeAttr.setUsage(THREE.DynamicDrawUsage);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('aColor', colAttr);
  geometry.setAttribute('aSize', sizeAttr);
  geometry.setAttribute('aAlpha', alphaAttr);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uPixelRatio: { value: pixelRatio },
      uScale: { value: scale },
    },
    vertexShader: POINT_VERTEX_SHADER,
    fragmentShader: POINT_FRAGMENT_SHADER,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = renderOrder;

  return {
    points,
    geometry,
    material,
    positions,
    colors,
    sizes,
    alphas,
    posAttr,
    colAttr,
    sizeAttr,
    alphaAttr,
  };
}

/**
 * Lightweight, zero-GC 3D ambient particle system for TempleSceneManager.
 * Renders 3 single-draw-call GPU point layers:
 * 1. Floating biome-tinted dust motes / volcanic embers across the viewport
 * 2. Continuous magical star sparkles spiraling around uncollected relics & portals
 * 3. Translucent billowing volcanic steam plumes exclusively for the Obsidian Caldera biome
 */
export class TempleAmbientParticles {
  public readonly group = new THREE.Group();

  private readonly moteTex: THREE.CanvasTexture;
  private readonly starTex: THREE.CanvasTexture;
  private readonly steamTex: THREE.CanvasTexture;

  private readonly dustLayer: PointLayerBuffers;
  private readonly sparkleLayer: PointLayerBuffers;
  private readonly steamLayer: PointLayerBuffers;

  // Dust per-particle state (SoA typed arrays — zero GC)
  private readonly dustAge = new Float32Array(DUST_COUNT);
  private readonly dustMaxAge = new Float32Array(DUST_COUNT);
  private readonly dustPhase = new Float32Array(DUST_COUNT);
  private readonly dustBaseSize = new Float32Array(DUST_COUNT);
  private readonly dustSpeedMul = new Float32Array(DUST_COUNT);

  // Sparkle per-particle state
  private readonly spAnchorIdx = new Int32Array(SPARKLE_COUNT);
  private readonly spAge = new Float32Array(SPARKLE_COUNT);
  private readonly spMaxAge = new Float32Array(SPARKLE_COUNT);
  private readonly spAngle = new Float32Array(SPARKLE_COUNT);
  private readonly spRadius = new Float32Array(SPARKLE_COUNT);
  private readonly spOrbitSpeed = new Float32Array(SPARKLE_COUNT);
  private readonly spRiseHeight = new Float32Array(SPARKLE_COUNT);
  private readonly spBaseSize = new Float32Array(SPARKLE_COUNT);
  private readonly spPhase = new Float32Array(SPARKLE_COUNT);

  // Steam per-particle state (Caldera only)
  private readonly stEmitterIdx = new Int32Array(STEAM_COUNT);
  private readonly stAge = new Float32Array(STEAM_COUNT);
  private readonly stMaxAge = new Float32Array(STEAM_COUNT);
  private readonly stVelX = new Float32Array(STEAM_COUNT);
  private readonly stVelY = new Float32Array(STEAM_COUNT);
  private readonly stVelZ = new Float32Array(STEAM_COUNT);
  private readonly stStartSize = new Float32Array(STEAM_COUNT);
  private readonly stPeakAlpha = new Float32Array(STEAM_COUNT);
  private readonly stPhase = new Float32Array(STEAM_COUNT);
  private readonly stWarm = new Uint8Array(STEAM_COUNT);

  // Pre-allocated scratch index pools (zero per-frame allocations)
  private readonly visibleAnchors = new Int32Array(MAX_VISIBLE_CANDIDATES);
  private readonly visibleEmitters = new Int32Array(MAX_VISIBLE_CANDIDATES);
  private readonly scratchColor = new THREE.Color();

  private biome: BiomeId = 'angkor';
  private steamEmitters: SteamEmitter[] = [];
  private steamEnabled = false;
  private rngState = 0x51a7c3d9;

  constructor(pixelRatio: number) {
    this.moteTex = createSoftMoteTexture();
    this.starTex = createStarSparkleTexture();
    this.steamTex = createSteamPuffTexture();

    this.dustLayer = createPointLayer(
      DUST_COUNT,
      this.moteTex,
      pixelRatio,
      250.0,
      THREE.AdditiveBlending,
      1,
    );
    this.sparkleLayer = createPointLayer(
      SPARKLE_COUNT,
      this.starTex,
      pixelRatio,
      265.0,
      THREE.AdditiveBlending,
      2,
    );
    this.steamLayer = createPointLayer(
      STEAM_COUNT,
      this.steamTex,
      pixelRatio,
      335.0,
      THREE.NormalBlending,
      3,
    );

    this.group.add(this.dustLayer.points);
    this.group.add(this.sparkleLayer.points);
    this.group.add(this.steamLayer.points);

    this.spAnchorIdx.fill(-1);
    this.stEmitterIdx.fill(-1);
  }

  private rand(): number {
    // Fast deterministic Xorshift32
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return ((x >>> 0) % 100000) / 100000;
  }

  public setPixelRatio(pixelRatio: number): void {
    this.dustLayer.material.uniforms.uPixelRatio.value = pixelRatio;
    this.sparkleLayer.material.uniforms.uPixelRatio.value = pixelRatio;
    this.steamLayer.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  public configureLevel(
    biome: BiomeId,
    steamEmitters: SteamEmitter[],
    centerX: number,
    centerZ: number,
    relicAnchors: RelicSparkleAnchor[],
  ): void {
    this.biome = biome;
    this.steamEmitters = steamEmitters;
    this.steamEnabled = biome === 'caldera' && steamEmitters.length > 0;
    this.steamLayer.points.visible = this.steamEnabled;

    // Reseed RNG slightly per biome so patterns feel organic
    this.rngState =
      biome === 'angkor'
        ? 0x13579bdf
        : biome === 'bavaria'
          ? 0x2468ace1
          : biome === 'siberia'
            ? 0x369cf125
            : 0x48be2597;

    // 1. Pre-seed floating dust motes across the camera window
    const style = BIOME_DUST_STYLES[biome];
    for (let i = 0; i < DUST_COUNT; i++) {
      this.respawnDust(i, centerX, centerZ, style, true);
    }
    this.dustLayer.posAttr.needsUpdate = true;
    this.dustLayer.colAttr.needsUpdate = true;
    this.dustLayer.sizeAttr.needsUpdate = true;
    this.dustLayer.alphaAttr.needsUpdate = true;

    // 2. Pre-seed relic sparkles so frame 0 already shimmers around gems/chests
    const visAnchorCount = this.collectVisibleAnchors(relicAnchors, centerX, centerZ);
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      if (visAnchorCount > 0) {
        const chosen = this.visibleAnchors[i % visAnchorCount];
        this.respawnSparkle(i, chosen, relicAnchors[chosen], true);
      } else {
        this.spAnchorIdx[i] = -1;
        this.sparkleLayer.alphas[i] = 0;
        this.sparkleLayer.sizes[i] = 0;
      }
    }
    this.sparkleLayer.posAttr.needsUpdate = true;
    this.sparkleLayer.colAttr.needsUpdate = true;
    this.sparkleLayer.sizeAttr.needsUpdate = true;
    this.sparkleLayer.alphaAttr.needsUpdate = true;

    // 3. Pre-seed Obsidian Caldera volcanic steam plumes
    if (this.steamEnabled) {
      const visEmitCount = this.collectVisibleEmitters(centerX, centerZ);
      for (let i = 0; i < STEAM_COUNT; i++) {
        if (visEmitCount > 0) {
          const emitIdx = this.visibleEmitters[i % visEmitCount];
          this.respawnSteam(i, emitIdx, true);
        } else {
          this.stEmitterIdx[i] = -1;
          this.steamLayer.alphas[i] = 0;
          this.steamLayer.sizes[i] = 0;
        }
      }
      this.steamLayer.posAttr.needsUpdate = true;
      this.steamLayer.colAttr.needsUpdate = true;
      this.steamLayer.sizeAttr.needsUpdate = true;
      this.steamLayer.alphaAttr.needsUpdate = true;
    } else {
      for (let i = 0; i < STEAM_COUNT; i++) {
        this.stEmitterIdx[i] = -1;
        this.steamLayer.alphas[i] = 0;
      }
      this.steamLayer.alphaAttr.needsUpdate = true;
    }
  }

  private respawnDust(
    i: number,
    centerX: number,
    centerZ: number,
    style: BiomeDustStyle,
    staggerAge: boolean,
  ): void {
    const i3 = i * 3;
    const halfW = 8.4;
    const halfD = 7.4;
    this.dustLayer.positions[i3] = centerX + (this.rand() * 2 - 1) * halfW;
    this.dustLayer.positions[i3 + 1] = 0.25 + this.rand() * 3.1;
    this.dustLayer.positions[i3 + 2] = centerZ + (this.rand() * 2 - 1) * halfD;

    const hex = style.palette[Math.floor(this.rand() * 3)];
    this.scratchColor.setHex(hex);
    this.dustLayer.colors[i3] = this.scratchColor.r;
    this.dustLayer.colors[i3 + 1] = this.scratchColor.g;
    this.dustLayer.colors[i3 + 2] = this.scratchColor.b;

    const maxAge = 3.2 + this.rand() * 3.6;
    this.dustMaxAge[i] = maxAge;
    this.dustAge[i] = staggerAge ? this.rand() * maxAge : 0;
    this.dustPhase[i] = this.rand() * Math.PI * 2;
    this.dustBaseSize[i] = style.minSize + this.rand() * (style.maxSize - style.minSize);
    this.dustSpeedMul[i] = 0.65 + this.rand() * 0.75;

    this.dustLayer.sizes[i] = this.dustBaseSize[i];
    const lifeFrac = this.dustAge[i] / maxAge;
    const env = Math.sin(lifeFrac * Math.PI);
    this.dustLayer.alphas[i] = env * style.baseAlpha;
  }

  private collectVisibleAnchors(
    anchors: RelicSparkleAnchor[],
    centerX: number,
    centerZ: number,
  ): number {
    let count = 0;
    const maxDistSq = 12.2 * 12.2;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (!a.active) continue;
      const dx = a.wx - centerX;
      const dz = a.wz - centerZ;
      if (dx * dx + dz * dz <= maxDistSq) {
        this.visibleAnchors[count++] = i;
        if (count >= MAX_VISIBLE_CANDIDATES) break;
      }
    }
    return count;
  }

  private respawnSparkle(
    i: number,
    anchorIdx: number,
    anchor: RelicSparkleAnchor,
    staggerAge: boolean,
  ): void {
    const i3 = i * 3;
    this.spAnchorIdx[i] = anchorIdx;
    const maxAge = 0.95 + this.rand() * 1.15;
    this.spMaxAge[i] = maxAge;
    this.spAge[i] = staggerAge ? this.rand() * maxAge : 0;
    this.spAngle[i] = this.rand() * Math.PI * 2;
    this.spRadius[i] = anchor.isPortal ? 0.36 + this.rand() * 0.34 : 0.16 + this.rand() * 0.28;
    this.spOrbitSpeed[i] = (this.rand() < 0.5 ? 1 : -1) * (1.2 + this.rand() * 1.8);
    this.spRiseHeight[i] = anchor.isPortal ? 0.95 + this.rand() * 0.7 : 0.55 + this.rand() * 0.55;
    this.spBaseSize[i] = (anchor.isPortal ? 0.42 : 0.32) + this.rand() * 0.28;
    this.spPhase[i] = this.rand() * Math.PI * 2;

    // Brighten relic tint slightly toward pure luminous starlight
    this.scratchColor.setHex(anchor.colorHex);
    const whiteMix = 0.22 + this.rand() * 0.24;
    this.sparkleLayer.colors[i3] = this.scratchColor.r + (1 - this.scratchColor.r) * whiteMix;
    this.sparkleLayer.colors[i3 + 1] = this.scratchColor.g + (1 - this.scratchColor.g) * whiteMix;
    this.sparkleLayer.colors[i3 + 2] = this.scratchColor.b + (1 - this.scratchColor.b) * whiteMix;

    const u = this.spAge[i] / maxAge;
    const ang = this.spAngle[i] + this.spOrbitSpeed[i] * this.spAge[i];
    const rad = this.spRadius[i] * (1.0 - u * 0.28);
    this.sparkleLayer.positions[i3] = anchor.wx + Math.cos(ang) * rad;
    this.sparkleLayer.positions[i3 + 1] = anchor.baseY + 0.14 + u * this.spRiseHeight[i];
    this.sparkleLayer.positions[i3 + 2] = anchor.wz + Math.sin(ang) * rad;
    const env = Math.sin(u * Math.PI);
    this.sparkleLayer.sizes[i] = this.spBaseSize[i] * (0.55 + 0.55 * env);
    this.sparkleLayer.alphas[i] = env * 0.92;
  }

  private collectVisibleEmitters(centerX: number, centerZ: number): number {
    let count = 0;
    const maxDistSq = 12.6 * 12.6;
    for (let i = 0; i < this.steamEmitters.length; i++) {
      const e = this.steamEmitters[i];
      const dx = e.wx - centerX;
      const dz = e.wz - centerZ;
      if (dx * dx + dz * dz <= maxDistSq) {
        this.visibleEmitters[count++] = i;
        if (count >= MAX_VISIBLE_CANDIDATES) break;
      }
    }
    return count;
  }

  private respawnSteam(i: number, emitterIdx: number, staggerAge: boolean): void {
    const e = this.steamEmitters[emitterIdx];
    const i3 = i * 3;
    this.stEmitterIdx[i] = emitterIdx;

    const maxAge = 2.0 + this.rand() * 1.9;
    this.stMaxAge[i] = maxAge;
    const age = staggerAge ? this.rand() * maxAge : 0;
    this.stAge[i] = age;

    const jitterX = (this.rand() - 0.5) * 0.22;
    const jitterZ = (this.rand() - 0.5) * 0.22;
    const vx = (this.rand() - 0.5) * 0.16 + 0.05;
    const vy = (0.56 + this.rand() * 0.44) * (0.88 + e.intensity * 0.24);
    const vz = (this.rand() - 0.5) * 0.16 - 0.04;
    this.stVelX[i] = vx;
    this.stVelY[i] = vy;
    this.stVelZ[i] = vz;

    const startSize = (0.68 + this.rand() * 0.36) * (0.88 + e.intensity * 0.26);
    this.stStartSize[i] = startSize;
    this.stPeakAlpha[i] = Math.min(0.56, (0.34 + this.rand() * 0.16) * e.intensity);
    this.stPhase[i] = this.rand() * Math.PI * 2;
    this.stWarm[i] = e.warm ? 1 : 0;

    const u = age / maxAge;
    this.steamLayer.positions[i3] = e.wx + jitterX + vx * age;
    this.steamLayer.positions[i3 + 1] = e.baseY + vy * age;
    this.steamLayer.positions[i3 + 2] = e.wz + jitterZ + vz * age;

    this.applySteamVisual(i, u);
  }

  private applySteamVisual(i: number, u: number): void {
    const i3 = i * 3;
    // Smooth fade-in (0 -> 0.20), billowing fade-out (0.20 -> 1.0)
    const fadeIn = u < 0.2 ? u / 0.2 : 1.0;
    const fadeOut = u > 0.2 ? Math.max(0, 1.0 - (u - 0.2) / 0.8) : 1.0;
    const alpha = fadeIn * fadeOut * Math.sqrt(fadeOut) * this.stPeakAlpha[i];

    this.steamLayer.alphas[i] = alpha;
    // Steam plume expands gently as it rises and dissipates
    this.steamLayer.sizes[i] = this.stStartSize[i] * (0.95 + u * 1.75);

    // Subtle warm volcanic underglow near ground transitioning to luminous pale mist higher up
    if (this.stWarm[i] === 1) {
      const cool = Math.min(1, u * 1.25);
      this.steamLayer.colors[i3] = 1.0 - cool * 0.16;
      this.steamLayer.colors[i3 + 1] = 0.8 + cool * 0.05;
      this.steamLayer.colors[i3 + 2] = 0.68 + cool * 0.2;
    } else {
      const cool = Math.min(1, u * 1.1);
      this.steamLayer.colors[i3] = 0.88 - cool * 0.04;
      this.steamLayer.colors[i3 + 1] = 0.88 - cool * 0.02;
      this.steamLayer.colors[i3 + 2] = 0.92 + cool * 0.02;
    }
  }

  public update(
    dt: number,
    elapsedSec: number,
    centerX: number,
    centerZ: number,
    relicAnchors: RelicSparkleAnchor[],
  ): void {
    const style = BIOME_DUST_STYLES[this.biome];

    // 1. Update Floating Atmospheric Dust Motes
    const dPos = this.dustLayer.positions;
    const dSizes = this.dustLayer.sizes;
    const dAlphas = this.dustLayer.alphas;
    const halfW = 8.6;
    const halfD = 7.6;

    for (let i = 0; i < DUST_COUNT; i++) {
      let age = this.dustAge[i] + dt;
      const maxAge = this.dustMaxAge[i];
      const i3 = i * 3;
      const dxC = dPos[i3] - centerX;
      const dzC = dPos[i3 + 2] - centerZ;

      if (
        age >= maxAge ||
        dPos[i3 + 1] > 3.7 ||
        dPos[i3 + 1] < 0.08 ||
        Math.abs(dxC) > halfW + 1.4 ||
        Math.abs(dzC) > halfD + 1.4
      ) {
        this.respawnDust(i, centerX, centerZ, style, false);
        age = this.dustAge[i];
      } else {
        this.dustAge[i] = age;
        const mul = this.dustSpeedMul[i];
        const ph = this.dustPhase[i];
        const swirlX = Math.sin(elapsedSec * 0.9 + ph) * 0.14;
        const swirlZ = Math.cos(elapsedSec * 0.78 + ph * 1.3) * 0.14;
        dPos[i3] += (style.driftX * mul + swirlX) * dt;
        dPos[i3 + 1] += (style.driftY * mul + Math.sin(elapsedSec * 1.25 + ph) * 0.05) * dt;
        dPos[i3 + 2] += (style.driftZ * mul + swirlZ) * dt;
      }

      const u = age / this.dustMaxAge[i];
      const env = Math.sin(u * Math.PI);
      const twinkle = 0.72 + 0.28 * Math.sin(elapsedSec * 3.1 + this.dustPhase[i]);
      // Soft radial fade near the edge of the active viewport window
      const rx = (dPos[i3] - centerX) / halfW;
      const rz = (dPos[i3 + 2] - centerZ) / halfD;
      const edgeFade = Math.max(0, 1 - Math.max(0, rx * rx + rz * rz - 0.55) * 1.25);

      dSizes[i] = this.dustBaseSize[i] * (0.85 + 0.22 * twinkle);
      dAlphas[i] = env * twinkle * edgeFade * style.baseAlpha;
    }
    this.dustLayer.posAttr.needsUpdate = true;
    this.dustLayer.colAttr.needsUpdate = true;
    this.dustLayer.sizeAttr.needsUpdate = true;
    this.dustLayer.alphaAttr.needsUpdate = true;

    // 2. Update Magical Relic Sparkles
    const visAnchorCount = this.collectVisibleAnchors(relicAnchors, centerX, centerZ);
    const sPos = this.sparkleLayer.positions;
    const sSizes = this.sparkleLayer.sizes;
    const sAlphas = this.sparkleLayer.alphas;

    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const aIdx = this.spAnchorIdx[i];
      const anchor = aIdx >= 0 && aIdx < relicAnchors.length ? relicAnchors[aIdx] : null;
      const isOutOfRange =
        !anchor ||
        !anchor.active ||
        (anchor.wx - centerX) * (anchor.wx - centerX) +
          (anchor.wz - centerZ) * (anchor.wz - centerZ) >
          13.0 * 13.0;

      // If anchor was collected, accelerate fade-out smoothly instead of snapping
      const ageStep = isOutOfRange ? dt * 4.5 : dt;
      let age = this.spAge[i] + ageStep;
      const maxAge = this.spMaxAge[i];

      if (age >= maxAge || !anchor) {
        if (visAnchorCount > 0) {
          const picked = this.visibleAnchors[Math.floor(this.rand() * visAnchorCount)];
          this.respawnSparkle(i, picked, relicAnchors[picked], false);
          age = this.spAge[i];
        } else {
          this.spAnchorIdx[i] = -1;
          sAlphas[i] = 0;
          sSizes[i] = 0;
          continue;
        }
      } else {
        this.spAge[i] = age;
        const curAnchor = relicAnchors[this.spAnchorIdx[i]];
        const u = Math.min(1, age / maxAge);
        const ang = this.spAngle[i] + this.spOrbitSpeed[i] * age;
        const rad = this.spRadius[i] * (1.0 - u * 0.25);
        const i3 = i * 3;
        sPos[i3] = curAnchor.wx + Math.cos(ang) * rad;
        sPos[i3 + 1] = curAnchor.baseY + 0.14 + u * this.spRiseHeight[i];
        sPos[i3 + 2] = curAnchor.wz + Math.sin(ang) * rad;

        const env = Math.sin(u * Math.PI);
        const glint = 0.62 + 0.38 * Math.sin(elapsedSec * 7.5 + this.spPhase[i]);
        sSizes[i] = this.spBaseSize[i] * (0.48 + 0.62 * env) * (0.85 + 0.22 * glint);
        sAlphas[i] = env * glint * (isOutOfRange ? 0.5 : 0.94);
      }
    }
    this.sparkleLayer.posAttr.needsUpdate = true;
    this.sparkleLayer.colAttr.needsUpdate = true;
    this.sparkleLayer.sizeAttr.needsUpdate = true;
    this.sparkleLayer.alphaAttr.needsUpdate = true;

    // 3. Update Obsidian Caldera Volcanic Steam Plumes (skipped completely in other biomes)
    if (this.steamEnabled) {
      const visEmitCount = this.collectVisibleEmitters(centerX, centerZ);
      const tPos = this.steamLayer.positions;

      for (let i = 0; i < STEAM_COUNT; i++) {
        let age = this.stAge[i] + dt;
        const maxAge = this.stMaxAge[i];
        const eIdx = this.stEmitterIdx[i];

        if (age >= maxAge || eIdx < 0 || eIdx >= this.steamEmitters.length) {
          if (visEmitCount > 0) {
            const picked = this.visibleEmitters[Math.floor(this.rand() * visEmitCount)];
            this.respawnSteam(i, picked, false);
          } else {
            this.stEmitterIdx[i] = -1;
            this.steamLayer.alphas[i] = 0;
            this.steamLayer.sizes[i] = 0;
          }
          continue;
        }

        this.stAge[i] = age;
        const u = age / maxAge;
        const i3 = i * 3;
        const ph = this.stPhase[i];
        // Gentle curling volcanic vapor turbulence as puffs rise
        const curlX = Math.sin(elapsedSec * 1.4 + ph + u * 3.2) * 0.24;
        const curlZ = Math.cos(elapsedSec * 1.15 + ph * 1.4 + u * 2.8) * 0.24;

        tPos[i3] += (this.stVelX[i] + curlX) * dt;
        tPos[i3 + 1] += this.stVelY[i] * (1.0 - u * 0.25) * dt;
        tPos[i3 + 2] += (this.stVelZ[i] + curlZ) * dt;

        this.applySteamVisual(i, u);
      }

      this.steamLayer.posAttr.needsUpdate = true;
      this.steamLayer.colAttr.needsUpdate = true;
      this.steamLayer.sizeAttr.needsUpdate = true;
      this.steamLayer.alphaAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.dustLayer.geometry.dispose();
    this.dustLayer.material.dispose();
    this.sparkleLayer.geometry.dispose();
    this.sparkleLayer.material.dispose();
    this.steamLayer.geometry.dispose();
    this.steamLayer.material.dispose();
    this.moteTex.dispose();
    this.starTex.dispose();
    this.steamTex.dispose();
  }
}
