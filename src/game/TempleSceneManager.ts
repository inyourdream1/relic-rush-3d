import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RelicSparkleAnchor, SteamEmitter, TempleAmbientParticles } from './AmbientParticles';
import { TempleAudio } from './audio';
import { isBossInFury } from './bossConfig';
import {
  BOULDER_FALL_STEP_MS,
  BOULDER_RUMBLE_MS,
  DART_CYCLE_MS,
  DART_STEP_MS,
  DART_WARN_MS,
  EngineOptions,
  KNIGHT_CHASE_MS,
  RED_SNAKE_PATROL_MS,
  RED_SPIDER_PATROL_MS,
  RelicRushEngine,
  SLIDE_STEP_MS,
  SNAKE_PATROL_MS,
  STEP_ANIM_MS,
  YELLOW_SPIDER_PATROL_MS,
} from './engine';
import {
  applyExplorerArmor,
  BombRig,
  BossTitanRig,
  buildArmorKnightMesh,
  buildBiomeDecorProp,
  buildBombMesh,
  buildBossGuardianMesh,
  buildBoulderMesh,
  buildCheckpointMesh,
  buildChestMesh,
  buildColorGateMesh,
  buildDartMesh,
  buildDartTurretMesh,
  buildDoorMesh,
  buildExplorerMesh,
  buildFireVentMesh,
  buildGemMesh,
  buildKeyMesh,
  buildPortalMesh,
  buildPressurePlateMesh,
  buildRedSpiderMesh,
  buildRetractSpikeMesh,
  buildSnakeMesh,
  buildSpikeGateMesh,
  buildSwitchLeverMesh,
  buildTeleporterMesh,
  buildToolPropMesh,
  buildWallTorchMesh,
  CheckpointRig,
  ChestRig,
  ColorGateRig,
  DartTurretRig,
  EnemyRig,
  ExplorerRig,
  FireVentRig,
  GateRig,
  PortalRig,
  SpikeRig,
  SwitchLeverRig,
  TeleporterRig,
} from './models';
import { getArmorSpec } from './storage';
import { BiomeTextureSet, createBiomeTextures, createContactShadowTexture } from './textures';
import {
  AppScreenState,
  ArmorId,
  BiomeId,
  Direction,
  GameEvent,
  HudState,
  LevelDefinition,
  MinimapSnapshot,
  RelicBannerInfo,
  TileType,
  ToolId,
} from './types';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

const PARTICLE_POOL_SIZE = 180;

const BIOME_SCENE_PALETTE: Record<
  BiomeId,
  {
    bg: number;
    fogDensity: number;
    keyColor: number;
    keyIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    plinthColor: number;
    rimColor: number;
  }
> = {
  angkor: {
    bg: 0x0a1410,
    fogDensity: 0.02,
    keyColor: 0xffdfa3,
    keyIntensity: 1.85,
    hemiSky: 0x5eb88e,
    hemiGround: 0x1c1a14,
    hemiIntensity: 0.62,
    plinthColor: 0x2b271e,
    rimColor: 0x3b6944,
  },
  bavaria: {
    bg: 0x0d0b14,
    fogDensity: 0.022,
    keyColor: 0xffc891,
    keyIntensity: 1.78,
    hemiSky: 0x677fb8,
    hemiGround: 0x21151a,
    hemiIntensity: 0.58,
    plinthColor: 0x22222b,
    rimColor: 0x6b2834,
  },
  siberia: {
    bg: 0x071220,
    fogDensity: 0.019,
    keyColor: 0xdcf4ff,
    keyIntensity: 1.88,
    hemiSky: 0x6cc4f5,
    hemiGround: 0x122236,
    hemiIntensity: 0.66,
    plinthColor: 0x192d42,
    rimColor: 0x389bd1,
  },
  caldera: {
    bg: 0x120c14,
    fogDensity: 0.022,
    keyColor: 0xffc08c,
    keyIntensity: 1.92,
    hemiSky: 0xe67e45,
    hemiGround: 0x261215,
    hemiIntensity: 0.64,
    plinthColor: 0x241921,
    rimColor: 0xea580c,
  },
};

const DART_POOL_SIZE = 16;

// Scratch objects outside render loop (zero GC)
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _scale3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _camDesiredPos = new THREE.Vector3();
const _camDesiredLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function facingToYaw(dir: Direction): number {
  switch (dir) {
    case 'down':
      return 0;
    case 'up':
      return Math.PI;
    case 'right':
      return Math.PI / 2;
    case 'left':
      return -Math.PI / 2;
  }
}

export class TempleSceneManager {
  private container: HTMLElement;
  private engine: RelicRushEngine;
  private audio: TempleAudio;
  private onHudUpdate: (hud: HudState) => void;
  private onLevelOutcome: (outcome: 'victory' | 'defeat', hud: HudState) => void;
  private onRelicBanner?: (banner: RelicBannerInfo | null) => void;
  private onMinimapUpdate?: (minimap: MinimapSnapshot) => void;
  private onCurrencyGain?: (amount: number) => void;
  private onToolUnlock?: (tool: ToolId) => void;
  private currentArmorId: ArmorId = 'explorer';

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private dirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private envTex: THREE.Texture | null = null;
  private shadowTex: THREE.CanvasTexture;

  private levelGroup = new THREE.Group();
  private currentTextures: BiomeTextureSet | null = null;

  // Dynamic object references for current level
  private explorerRig: ExplorerRig | null = null;
  private boulderMeshes = new Map<string, THREE.Group>();
  private bombRigs = new Map<string, BombRig>();
  private enemyRigs = new Map<string, EnemyRig>();
  private pickupMeshes = new Map<string, THREE.Group>();
  private chestRigs = new Map<string, ChestRig>();
  private dirtMeshes = new Map<string, THREE.Mesh>();
  private crackedWallMeshes = new Map<string, THREE.Mesh>();
  private waterMeshes = new Map<string, THREE.Mesh>();
  private falseWallMeshes = new Map<string, THREE.Mesh>();
  private doorMeshes = new Map<string, THREE.Group>();
  private gateRigs = new Map<string, GateRig>();
  private plateMeshes = new Map<string, { pad: THREE.Mesh; padMat: THREE.MeshStandardMaterial }>();
  private spikeRigs = new Map<string, SpikeRig>();
  private thinIceMeshes = new Map<string, THREE.Mesh>();
  private checkpointRigs = new Map<string, CheckpointRig>();
  private switchLeverRigs = new Map<string, SwitchLeverRig>();
  private colorGateRigs = new Map<string, ColorGateRig>();
  private teleporterRigs = new Map<string, TeleporterRig>();
  private turretRigs = new Map<string, DartTurretRig>();
  private fireVentRigs = new Map<string, FireVentRig>();
  private dartMeshPool: THREE.Group[] = [];
  private bossRig: BossTitanRig | null = null;
  private bossHazardPool: Array<{
    root: THREE.Group;
    plate: THREE.Mesh;
    plateMat: THREE.MeshBasicMaterial;
    ring: THREE.Mesh;
    ringMat: THREE.MeshBasicMaterial;
    pillar: THREE.Mesh;
    pillarMat: THREE.MeshBasicMaterial;
  }> = [];
  private portalRig: PortalRig | null = null;
  private wallTorches: Array<{ flame: THREE.Mesh; wx: number; wz: number; phase: number }> = [];
  private dynamicTorchLights: THREE.PointLight[] = [];
  private checkpointGlowLight: THREE.PointLight | null = null;

  // Pre-allocated 3D Tool Action VFX (scale-toggled for zero runtime shader recompile)
  private hookLineMesh: THREE.Mesh | null = null;
  private hookClawGroup: THREE.Group | null = null;
  private freezeRingMesh: THREE.Mesh | null = null;
  private phaseTrailMesh: THREE.Mesh | null = null;
  private activeToolAnim: {
    tool: ToolId;
    elapsedMs: number;
    durationMs: number;
    fromX: number;
    fromZ: number;
    toX: number;
    toZ: number;
  } | null = null;

  // Dramatic camera zoom-in beat on Boss Guardian seal breaks & defeats
  private bossCameraBeat: {
    elapsedMs: number;
    durationMs: number;
    wx: number;
    wz: number;
    isDefeat: boolean;
  } | null = null;

  // Pooled InstancedMesh particles
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Lightweight 3D ambient particle system (dust motes, relic sparkles, obsidian steam)
  private ambientParticles: TempleAmbientParticles;
  private relicAnchors: RelicSparkleAnchor[] = [];
  private steamEmitters: SteamEmitter[] = [];

  // Camera & Juice state
  private screenState: AppScreenState = 'title';
  private camPos = new THREE.Vector3(0, 12, 10);
  private camLook = new THREE.Vector3(0, 0, 0);
  private trauma = 0;
  private hitstopMs = 0;
  private elapsedSec = 0;
  private lastTickTime = 0;
  private frameId = 0;
  private disposed = false;

  // Held directional input & 2-slot queue for crisp grid walking
  private heldDir: Direction | null = null;
  private inputQueue: Direction[] = [];
  private lastHudJson = '';
  private lastMinimapSig = '';

  // Iconic Diamond Rush-style chest opening & overhead relic hold-up state
  private chestCelebration: {
    elapsedMs: number;
    durationMs: number;
    kind: RelicBannerInfo['kind'];
    wx: number;
    wz: number;
    sparkleAccumMs: number;
  } | null = null;

  // Resize observer
  private resizeObserver: ResizeObserver;

  constructor(options: {
    container: HTMLElement;
    level: LevelDefinition;
    audio: TempleAudio;
    armorId?: ArmorId;
    maxHearts?: number;
    unlockedTools?: ToolId[];
    onHudUpdate: (hud: HudState) => void;
    onLevelOutcome: (outcome: 'victory' | 'defeat', hud: HudState) => void;
    onRelicBanner?: (banner: RelicBannerInfo | null) => void;
    onMinimapUpdate?: (minimap: MinimapSnapshot) => void;
    onCurrencyGain?: (amount: number) => void;
    onToolUnlock?: (tool: ToolId) => void;
  }) {
    this.container = options.container;
    this.audio = options.audio;
    this.currentArmorId = options.armorId ?? 'explorer';
    this.onHudUpdate = options.onHudUpdate;
    this.onLevelOutcome = options.onLevelOutcome;
    this.onRelicBanner = options.onRelicBanner;
    this.onMinimapUpdate = options.onMinimapUpdate;
    this.onCurrencyGain = options.onCurrencyGain;
    this.onToolUnlock = options.onToolUnlock;
    this.engine = new RelicRushEngine(options.level, {
      maxHearts: options.maxHearts,
      unlockedTools: options.unlockedTools,
    });

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('data-testid', 'relic-rush-canvas');
    this.container.innerHTML = '';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();

    // Studio PBR environment reflections via RoomEnvironment (zero external assets)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    pmrem.dispose();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 80);
    this.renderer.setSize(width, height, false);

    // Balanced lighting rig (1 shadow-casting key + hemisphere fill)
    this.hemiLight = new THREE.HemisphereLight(0x8ad8ff, 0x26231c, 0.85);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffe4b3, 1.9);
    this.dirLight.position.set(7, 15, 8);
    this.dirLight.castShadow = !this.isSoftwareGl;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 38;
    const d = 10;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.shadowTex = createContactShadowTexture();
    this.scene.add(this.levelGroup);

    // Pre-allocate pooled InstancedMesh particle ring buffer
    const pGeo = new THREE.OctahedronGeometry(0.11, 0);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.15,
      emissive: 0x111111,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        px: 0,
        py: -100,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0,
        gravity: 9.8,
        color: new THREE.Color(0xffffff),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Lightweight 3D ambient particle system (single-draw-call Points layers)
    this.ambientParticles = new TempleAmbientParticles(this.renderer.getPixelRatio());
    this.scene.add(this.ambientParticles.group);

    // Build initial level scene
    this.rebuildLevelScene();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTickTime = performance.now();
    this.emitHud(true);
    // Paint frame 0 synchronously so title diorama is immediately visible on mount
    this.renderImmediate();
    this.startLoop();
  }

  private gridToWorldX(col: number): number {
    return col - (this.engine.cols - 1) * 0.5;
  }

  private gridToWorldZ(row: number): number {
    return row - (this.engine.rows - 1) * 0.5;
  }

  private clearChestCelebration(): void {
    if (this.chestCelebration) {
      this.chestCelebration = null;
      this.onRelicBanner?.(null);
    }
    if (this.explorerRig) {
      this.explorerRig.heldRuby.scale.setScalar(0.0001);
      this.explorerRig.heldDiamond.scale.setScalar(0.0001);
      this.explorerRig.heldKey.scale.setScalar(0.0001);
      this.explorerRig.heldMallet.scale.setScalar(0.0001);
      this.explorerRig.heldHook.scale.setScalar(0.0001);
      this.explorerRig.heldFreeze.scale.setScalar(0.0001);
      this.explorerRig.heldPhase.scale.setScalar(0.0001);
      this.explorerRig.relicHalo.scale.setScalar(0.0001);
      this.explorerRig.lanternLight.color.setHex(0xffb454);
      this.explorerRig.lanternGroup.scale.setScalar(1);
    }
  }

  private startChestCelebration(
    wx: number,
    wz: number,
    kind: RelicBannerInfo['kind'],
    title: string,
    subtitle: string,
  ): void {
    this.inputQueue = [];
    this.chestCelebration = {
      elapsedMs: 65,
      durationMs: 1050,
      kind,
      wx,
      wz,
      sparkleAccumMs: 0,
    };
    if (this.explorerRig) {
      const glowHex =
        kind === 'ruby'
          ? 0xf43f5e
          : kind === 'diamond' || kind === 'freeze'
            ? 0x22d3ee
            : kind === 'hook'
              ? 0x60a5fa
              : kind === 'phase'
                ? 0xc084fc
                : 0xffd166;
      (this.explorerRig.relicHalo.material as THREE.MeshBasicMaterial).color.setHex(glowHex);
    }
    this.onRelicBanner?.({ title, subtitle, kind });
  }

  public setArmor(armorId: ArmorId, maxHearts: number): void {
    this.currentArmorId = armorId;
    if (this.explorerRig) {
      applyExplorerArmor(this.explorerRig, armorId);
    }
    this.engine.setMaxHearts(maxHearts);
    this.emitHud(true);
    this.renderImmediate();
  }

  public syncUnlockedTools(tools: ToolId[]): void {
    this.engine.syncUnlockedTools(tools);
    this.emitHud(true);
  }

  public selectTool(tool: ToolId): void {
    if (this.engine.selectTool(tool)) {
      this.audio.unlock();
      this.emitHud(true);
    }
  }

  public useActiveTool(): void {
    if (this.screenState !== 'playing' || this.chestCelebration !== null) return;
    this.audio.unlock();
    const events = this.engine.useTool();
    if (events.length > 0) {
      this.handleEngineEvents(events);
      this.emitHud(true);
    }
  }

  private syncMusic(): void {
    const bossActive = Boolean(this.engine.state.boss && !this.engine.state.boss.defeated);
    this.audio.setMusicState(this.screenState, this.engine.level.biome, bossActive);
  }

  public setScreenState(state: AppScreenState): void {
    const prev = this.screenState;
    this.screenState = state;
    if (state !== 'playing') {
      this.heldDir = null;
      this.inputQueue = [];
      if (state === 'title' || state === 'gameover') {
        this.clearChestCelebration();
        this.bossCameraBeat = null;
      }
    }
    this.syncMusic();
    if (state === 'paused') {
      this.emitHud(true);
    }
    if (prev !== state) {
      if (this.elapsedSec < 0.15) {
        this.computeCameraTarget(this.camPos, this.camLook, this.elapsedSec);
      }
      this.renderImmediate();
    }
  }

  public loadLevel(level: LevelDefinition, options?: EngineOptions): void {
    this.clearChestCelebration();
    this.activeToolAnim = null;
    this.bossCameraBeat = null;
    this.engine.loadLevel(level, options);
    this.heldDir = null;
    this.inputQueue = [];
    this.hitstopMs = 0;
    this.trauma = 0;
    this.rebuildLevelScene();
    this.syncMusic();
    this.emitHud(true);
    this.renderImmediate();
  }

  public restartLevel(): void {
    this.clearChestCelebration();
    this.activeToolAnim = null;
    this.bossCameraBeat = null;
    this.engine.restart();
    this.heldDir = null;
    this.inputQueue = [];
    this.hitstopMs = 0;
    this.trauma = 0;
    this.rebuildLevelScene();
    this.syncMusic();
    this.emitHud(true);
    this.renderImmediate();
  }

  public restartToCheckpoint(): void {
    if (!this.engine.hasCheckpoint) {
      this.restartLevel();
      return;
    }
    this.clearChestCelebration();
    this.bossCameraBeat = null;
    this.heldDir = null;
    this.inputQueue = [];
    this.hitstopMs = 0;
    this.trauma = 0;
    this.engine.restartToCheckpoint();
    this.audio.unlock();
    this.audio.playEvents([{ type: 'undo' }], this.engine.level.biome);
    this.syncDiscreteVisualsFromEngine();
    this.syncMusic();
    // Snap explorer & camera cleanly to checkpoint without rebuilding Three.js meshes
    if (this.explorerRig) {
      const p = this.engine.state.player;
      this.explorerRig.root.position.set(this.gridToWorldX(p.col), 0, this.gridToWorldZ(p.row));
      this.computeCameraTarget(this.camPos, this.camLook, this.elapsedSec);
    }
    this.emitHud(true);
    this.renderImmediate();
  }

  public undo(): void {
    if (this.screenState !== 'playing') return;
    this.clearChestCelebration();
    this.bossCameraBeat = null;
    const events = this.engine.undo();
    if (events.length > 0) {
      this.inputQueue = [];
      this.audio.unlock();
      this.audio.playEvents(events, this.engine.level.biome);
      this.syncDiscreteVisualsFromEngine();
      this.syncMusic();
      this.emitHud(true);
    }
  }

  public requestMove(dir: Direction, allowQueue = true): void {
    if (this.screenState !== 'playing' || this.chestCelebration !== null) return;
    this.audio.unlock();
    const events = this.engine.move(dir);
    if (events.length > 0) {
      this.handleEngineEvents(events);
      this.emitHud(false);
    } else if (allowQueue) {
      if (this.inputQueue.length < 2) {
        this.inputQueue.push(dir);
      } else {
        this.inputQueue[1] = dir;
      }
    }
  }

  public setHeldDirection(dir: Direction | null): void {
    this.heldDir = dir;
    if (dir && this.screenState === 'playing') {
      this.requestMove(dir);
    }
  }

  public getHudSnapshot(): HudState {
    return this.engine.getHudState();
  }

  public getElapsedMs(): number {
    const baseMs = this.engine.state.elapsedMs;
    if (
      this.screenState === 'playing' &&
      this.engine.state.status === 'playing' &&
      !this.chestCelebration
    ) {
      const subFrameMs = Math.max(
        0,
        Math.min(performance.now() - this.lastTickTime, this.isSoftwareGl ? 250 : 50),
      );
      return Math.max(0, Math.round(baseMs + subFrameMs));
    }
    return Math.max(0, Math.round(baseMs));
  }

  private renderImmediate(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;
    this.updateFrame(0.001, false);
    this.renderer.render(this.scene, this.camera);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.ambientParticles.setPixelRatio(this.renderer.getPixelRatio());
    this.computeCameraTarget(this.camPos, this.camLook, this.elapsedSec);
    // Re-render immediately because renderer.setSize clears the WebGL drawing buffer
    this.renderImmediate();
  }

  private clearLevelGroup(): void {
    this.levelGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    this.currentTextures?.dispose();
    this.currentTextures = null;

    this.explorerRig = null;
    this.boulderMeshes.clear();
    this.bombRigs.clear();
    this.enemyRigs.clear();
    this.pickupMeshes.clear();
    this.chestRigs.clear();
    this.dirtMeshes.clear();
    this.crackedWallMeshes.clear();
    this.waterMeshes.clear();
    this.falseWallMeshes.clear();
    this.doorMeshes.clear();
    this.gateRigs.clear();
    this.switchLeverRigs.clear();
    this.colorGateRigs.clear();
    this.teleporterRigs.clear();
    this.turretRigs.clear();
    this.fireVentRigs.clear();
    this.dartMeshPool = [];
    this.bossRig = null;
    this.bossHazardPool = [];
    this.plateMeshes.clear();
    this.spikeRigs.clear();
    this.thinIceMeshes.clear();
    this.checkpointRigs.clear();
    this.portalRig = null;
    this.wallTorches = [];
    this.dynamicTorchLights = [];
    this.checkpointGlowLight = null;
    this.hookLineMesh = null;
    this.hookClawGroup = null;
    this.freezeRingMesh = null;
    this.phaseTrailMesh = null;
    this.activeToolAnim = null;
    this.relicAnchors = [];
    this.steamEmitters = [];
  }

  private rebuildLevelScene(): void {
    this.clearLevelGroup();

    const biome = this.engine.level.biome;
    const pal = BIOME_SCENE_PALETTE[biome];
    this.scene.background = new THREE.Color(pal.bg);
    // Linear distance fog fades distant unseen temple rooms into moody dark shadow
    this.scene.fog = new THREE.Fog(pal.bg, 11.5, 23.0);
    this.dirLight.color.setHex(pal.keyColor);
    this.dirLight.intensity = pal.keyIntensity;
    this.hemiLight.color.setHex(pal.hemiSky);
    this.hemiLight.groundColor.setHex(pal.hemiGround);
    this.hemiLight.intensity = pal.hemiIntensity;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const tex = createBiomeTextures(biome, maxAniso);
    this.currentTextures = tex;

    const rows = this.engine.rows;
    const cols = this.engine.cols;
    const state = this.engine.state;

    // Sculpted Diorama Base Plinth (Captain Toad / Tunic floating temple slab)
    const plinthGeo = new THREE.BoxGeometry(cols + 0.9, 1.15, rows + 0.9);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: pal.plinthColor,
      roughness: 0.92,
      metalness: 0.05,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(0, -0.62, 0);
    plinth.receiveShadow = true;
    this.levelGroup.add(plinth);

    const rimGeo = new THREE.BoxGeometry(cols + 1.15, 0.22, rows + 1.15);
    const rimMat = new THREE.MeshStandardMaterial({
      color: pal.rimColor,
      roughness: 0.78,
      metalness: 0.14,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(0, -0.22, 0);
    rim.receiveShadow = true;
    this.levelGroup.add(rim);

    // Shared geometries & materials for InstancedMesh walls & floors
    const wallPositions: Array<{ r: number; c: number }> = [];
    const floorPositions: Array<{ r: number; c: number }> = [];
    const iceSlidePositions: Array<{ r: number; c: number }> = [];

    const dirtGeo = new THREE.BoxGeometry(0.94, 0.56, 0.94);
    const dirtMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.dirtMap,
      bumpMap: tex.dirtBump,
      bumpScale: 0.04,
      roughness: 0.9,
      metalness: 0.02,
    });

    const falseWallGeo = new THREE.BoxGeometry(1, 1.08, 1);
    const crackedWallGeo = new THREE.BoxGeometry(0.98, 1.06, 0.98);
    const crackedWallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.crackedWallMap,
      bumpMap: tex.wallBump,
      bumpScale: 0.06,
      roughness: 0.84,
      metalness: 0.08,
    });

    const thinIceGeo = new THREE.BoxGeometry(0.96, 0.1, 0.96);
    const pitWaterGeo = new THREE.BoxGeometry(0.98, 0.08, 0.98);
    const waterTileGeo = new THREE.BoxGeometry(0.98, 0.12, 0.98);

    const pitWaterMat = new THREE.MeshStandardMaterial({
      color: 0x0b2a47,
      emissive: 0x08233d,
      emissiveIntensity: 0.4,
      roughness: 0.12,
      metalness: 0.25,
    });

    // Place tiles
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile: TileType = state.grid[r][c];
        const wx = this.gridToWorldX(c);
        const wz = this.gridToWorldZ(r);
        const key = `${r},${c}`;

        if (tile === 'wall') {
          wallPositions.push({ r, c });
          continue;
        }

        if (tile === 'ice_slide') {
          iceSlidePositions.push({ r, c });
        } else if (tile === 'water' || tile === 'frozen_water') {
          const wMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: tile === 'frozen_water' ? tex.frozenWaterMap : tex.waterMap,
            emissive: tile === 'frozen_water' ? 0x22d3ee : 0x075985,
            emissiveIntensity: tile === 'frozen_water' ? 0.35 : 0.45,
            roughness: tile === 'frozen_water' ? 0.14 : 0.1,
            metalness: 0.2,
          });
          const wMesh = new THREE.Mesh(waterTileGeo, wMat);
          wMesh.position.set(wx, tile === 'frozen_water' ? -0.04 : -0.14, wz);
          wMesh.receiveShadow = true;
          this.levelGroup.add(wMesh);
          this.waterMeshes.set(key, wMesh);
        } else if (tile === 'thin_ice' || tile === 'thin_ice_cracked' || tile === 'pit') {
          // Recessed dark icy water beneath thin ice / pit
          const water = new THREE.Mesh(pitWaterGeo, pitWaterMat);
          water.position.set(wx, -0.18, wz);
          this.levelGroup.add(water);

          if (tile === 'thin_ice' || tile === 'thin_ice_cracked') {
            const tMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: tile === 'thin_ice_cracked' ? tex.thinIceCrackedMap : tex.thinIceMap,
              roughness: 0.18,
              metalness: 0.1,
              transparent: true,
              opacity: 0.9,
            });
            const tMesh = new THREE.Mesh(thinIceGeo, tMat);
            tMesh.position.set(wx, -0.02, wz);
            tMesh.receiveShadow = true;
            this.levelGroup.add(tMesh);
            this.thinIceMeshes.set(key, tMesh);
          }
        } else {
          floorPositions.push({ r, c });
        }

        if (tile === 'dirt') {
          const dm = new THREE.Mesh(dirtGeo, dirtMat);
          dm.position.set(wx, 0.28, wz);
          dm.castShadow = true;
          dm.receiveShadow = true;
          this.levelGroup.add(dm);
          this.dirtMeshes.set(key, dm);
        } else if (tile === 'cracked_wall') {
          const cw = new THREE.Mesh(crackedWallGeo, crackedWallMat);
          cw.position.set(wx, 0.53, wz);
          cw.castShadow = true;
          cw.receiveShadow = true;
          this.levelGroup.add(cw);
          this.crackedWallMeshes.set(key, cw);
        } else if (tile === 'false_wall') {
          const fwMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: tex.falseWallMap,
            bumpMap: tex.wallBump,
            bumpScale: 0.04,
            roughness: 0.78,
            metalness: 0.08,
            transparent: true,
            opacity: 1,
          });
          const fw = new THREE.Mesh(falseWallGeo, fwMat);
          fw.position.set(wx, 0.54, wz);
          fw.castShadow = true;
          fw.receiveShadow = true;
          this.levelGroup.add(fw);
          this.falseWallMeshes.set(key, fw);
        } else if (tile === 'door_bronze' || tile === 'door_silver' || tile === 'door_gold') {
          const kColor = tile === 'door_bronze' ? 'bronze' : tile === 'door_silver' ? 'silver' : 'gold';
          const door = buildDoorMesh(kColor);
          door.position.set(wx, 0, wz);
          // Orient door along corridor walls
          const wallLeft = state.grid[r]?.[c - 1] === 'wall';
          const wallRight = state.grid[r]?.[c + 1] === 'wall';
          if (!wallLeft && !wallRight) {
            door.rotation.y = Math.PI / 2;
          }
          this.levelGroup.add(door);
          this.doorMeshes.set(key, door);
        } else if (tile === 'spike_gate') {
          const gate = buildSpikeGateMesh();
          gate.root.position.set(wx, 0, wz);
          const wallLeft = state.grid[r]?.[c - 1] === 'wall';
          const wallRight = state.grid[r]?.[c + 1] === 'wall';
          if (!wallLeft && !wallRight) {
            gate.root.rotation.y = Math.PI / 2;
          }
          this.levelGroup.add(gate.root);
          this.gateRigs.set(key, gate);
        } else if (tile === 'plate') {
          const plate = buildPressurePlateMesh();
          plate.root.position.set(wx, 0, wz);
          this.levelGroup.add(plate.root);
          this.plateMeshes.set(key, { pad: plate.pad, padMat: plate.padMat });
        } else if (tile === 'retract_spike') {
          const spike = buildRetractSpikeMesh();
          spike.root.position.set(wx, 0, wz);
          this.levelGroup.add(spike.root);
          this.spikeRigs.set(key, spike);
        } else if (tile === 'checkpoint') {
          const cp = buildCheckpointMesh(biome);
          cp.root.position.set(wx, 0, wz);
          this.levelGroup.add(cp.root);
          this.checkpointRigs.set(key, cp);
        } else if (tile === 'portal') {
          const portal = buildPortalMesh(biome);
          portal.root.position.set(wx, 0, wz);
          this.levelGroup.add(portal.root);
          this.portalRig = portal;
          this.relicAnchors.push({
            id: `portal_${r}_${c}`,
            wx,
            wz,
            baseY: 0.28,
            colorHex: 0x67e8f9,
            active: state.portalOpen,
            pickupIdx: -1,
            isPortal: true,
          });
        } else if (tile === 'switch_lever') {
          const lever = buildSwitchLeverMesh();
          lever.root.position.set(wx, 0, wz);
          this.levelGroup.add(lever.root);
          this.switchLeverRigs.set(key, lever);
        } else if (tile === 'gate_amber' || tile === 'gate_indigo') {
          const polarity = tile === 'gate_amber' ? 'amber' : 'indigo';
          const cGate = buildColorGateMesh(polarity);
          cGate.root.position.set(wx, 0, wz);
          const wallLeft = state.grid[r]?.[c - 1] === 'wall';
          const wallRight = state.grid[r]?.[c + 1] === 'wall';
          if (!wallLeft && !wallRight) {
            cGate.root.rotation.y = Math.PI / 2;
          }
          this.levelGroup.add(cGate.root);
          this.colorGateRigs.set(key, cGate);
        } else if (tile === 'teleporter_1' || tile === 'teleporter_2') {
          const tp = buildTeleporterMesh(tile === 'teleporter_1' ? 1 : 2);
          tp.root.position.set(wx, 0, wz);
          this.levelGroup.add(tp.root);
          this.teleporterRigs.set(key, tp);
          this.relicAnchors.push({
            id: `tp_${r}_${c}`,
            wx,
            wz,
            baseY: 0.08,
            colorHex: tile === 'teleporter_1' ? 0x5eead4 : 0xe879f9,
            active: true,
            pickupIdx: -1,
          });
        }

        // Obsidian Caldera geothermal steam emitters (chasms, magma pools, and basalt floor fissures)
        if (biome === 'caldera') {
          if (tile === 'pit' || tile === 'water') {
            this.steamEmitters.push({
              wx,
              wz,
              baseY: -0.06,
              intensity: 1.25,
              warm: true,
            });
          } else if (tile === 'empty' || tile === 'plate' || tile === 'checkpoint') {
            const nearSpawn =
              Math.abs(r - state.player.row) <= 3 &&
              Math.abs(c - state.player.col) <= 4 &&
              (r * 3 + c * 5) % 7 === 0;
            const globalFissure = (r * 7 + c * 11) % 13 === 0;
            if (nearSpawn || globalFissure) {
              this.steamEmitters.push({
                wx,
                wz,
                baseY: 0.03,
                intensity: nearSpawn ? 0.96 : 0.84,
                warm: (r + c) % 2 === 0,
              });
            }
          }
        }
      }
    }

    // Instanced Walls + Beveled Cap Trim
    if (wallPositions.length > 0) {
      const wallGeo = new THREE.BoxGeometry(1, 1.08, 1);
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex.wallMap,
        bumpMap: tex.wallBump,
        bumpScale: 0.045,
        roughness: 0.85,
        metalness: 0.06,
      });
      const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallPositions.length);
      wallInst.castShadow = true;
      wallInst.receiveShadow = true;

      const capGeo = new THREE.BoxGeometry(0.95, 0.1, 0.95);
      const capMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex.wallTopMap,
        bumpMap: tex.wallBump,
        bumpScale: 0.032,
        roughness: biome === 'siberia' ? 0.38 : 0.84,
        metalness: biome === 'bavaria' ? 0.14 : 0.04,
      });
      const capInst = new THREE.InstancedMesh(capGeo, capMat, wallPositions.length);
      capInst.receiveShadow = true;

      wallPositions.forEach((pos, idx) => {
        const wx = this.gridToWorldX(pos.c);
        const wz = this.gridToWorldZ(pos.r);
        _mat4.makeTranslation(wx, 0.54, wz);
        wallInst.setMatrixAt(idx, _mat4);
        _mat4.makeTranslation(wx, 1.11, wz);
        capInst.setMatrixAt(idx, _mat4);
      });
      wallInst.instanceMatrix.needsUpdate = true;
      wallInst.computeBoundingSphere();
      capInst.instanceMatrix.needsUpdate = true;
      capInst.computeBoundingSphere();
      this.levelGroup.add(wallInst);
      this.levelGroup.add(capInst);
    }

    // Instanced Floors
    if (floorPositions.length > 0) {
      const floorGeo = new THREE.BoxGeometry(1.004, 0.14, 1.004);
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex.floorMap,
        bumpMap: tex.floorBump,
        bumpScale: 0.025,
        roughness: 0.86,
        metalness: 0.04,
      });
      const floorInst = new THREE.InstancedMesh(floorGeo, floorMat, floorPositions.length);
      floorInst.receiveShadow = true;
      floorPositions.forEach((pos, idx) => {
        _mat4.makeTranslation(this.gridToWorldX(pos.c), -0.07, this.gridToWorldZ(pos.r));
        floorInst.setMatrixAt(idx, _mat4);
      });
      floorInst.instanceMatrix.needsUpdate = true;
      floorInst.computeBoundingSphere();
      this.levelGroup.add(floorInst);
    }

    // Instanced Sliding Ice tiles
    if (iceSlidePositions.length > 0) {
      const iceGeo = new THREE.BoxGeometry(0.98, 0.14, 0.98);
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex.iceMap,
        emissive: 0x165e8a,
        emissiveIntensity: 0.25,
        roughness: 0.1,
        metalness: 0.18,
      });
      const iceInst = new THREE.InstancedMesh(iceGeo, iceMat, iceSlidePositions.length);
      iceInst.receiveShadow = true;
      iceSlidePositions.forEach((pos, idx) => {
        _mat4.makeTranslation(this.gridToWorldX(pos.c), -0.06, this.gridToWorldZ(pos.r));
        iceInst.setMatrixAt(idx, _mat4);
      });
      iceInst.instanceMatrix.needsUpdate = true;
      iceInst.computeBoundingSphere();
      this.levelGroup.add(iceInst);
    }

    // Wall Torches across all sprawling rooms + pool of 4 dynamic PointLights following the nearest torches
    const torchCandidates: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        if (state.grid[r][c] === 'wall' && state.grid[r + 1][c] !== 'wall') {
          if ((r === 0 && c % 4 === 2) || (r > 1 && r < rows - 2 && (r * 3 + c) % 6 === 0)) {
            torchCandidates.push({ r, c });
          }
        }
      }
    }
    torchCandidates.slice(0, 44).forEach((pos, idx) => {
      const torch = buildWallTorchMesh(false);
      const wx = this.gridToWorldX(pos.c);
      const wz = this.gridToWorldZ(pos.r) + 0.52;
      torch.root.position.set(wx, 0.72, wz);
      this.levelGroup.add(torch.root);
      this.wallTorches.push({ flame: torch.flame, wx, wz, phase: idx * 1.7 });
    });

    // Pre-allocate 2 nearest dynamic wall torch lights + 1 shared pre-allocated checkpoint glow light
    // (Total scene PointLights capped at 5 -> fast GPU + zero runtime shader recompilation!)
    const lightCount = Math.min(2, this.wallTorches.length);
    for (let i = 0; i < lightCount; i++) {
      const pl = new THREE.PointLight(0xff9b3d, 3.2, 8.8, 1.5);
      pl.castShadow = false;
      pl.position.set(this.wallTorches[i].wx, 1.08, this.wallTorches[i].wz + 0.14);
      this.levelGroup.add(pl);
      this.dynamicTorchLights.push(pl);
    }

    const cpLight = new THREE.PointLight(0xff9f38, 0, 5.4, 1.5);
    cpLight.castShadow = false;
    cpLight.position.set(0, 1.15, 0);
    this.levelGroup.add(cpLight);
    this.checkpointGlowLight = cpLight;

    // Biome Decorative Perimeter Props on outer wall tops & corners (capped for 46x30 maps)
    let propIdx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const isPerimeter = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
        if (isPerimeter && state.grid[r][c] === 'wall' && (r * 7 + c * 13) % 6 === 0 && propIdx < 36) {
          const prop = buildBiomeDecorProp(biome, propIdx++);
          prop.position.set(this.gridToWorldX(c), 1.17, this.gridToWorldZ(r));
          if (biome === 'bavaria' && r === 0) {
            prop.rotation.y = 0;
          } else {
            prop.rotation.y = (propIdx * 1.3) % (Math.PI * 2);
          }
          const scale = 0.85 + ((propIdx * 17) % 10) * 0.03;
          prop.scale.setScalar(scale);
          this.levelGroup.add(prop);
        }
      }
    }

    // Dynamic Entities: Boulders
    for (const b of state.boulders) {
      const mesh = buildBoulderMesh(tex.boulderMap, tex.boulderBump, this.shadowTex, biome);
      mesh.position.set(this.gridToWorldX(b.col), 0, this.gridToWorldZ(b.row));
      this.levelGroup.add(mesh);
      this.boulderMeshes.set(b.id, mesh);
    }

    // Dynamic Entities: Pushable Bombs
    for (const bomb of state.bombs) {
      const rig = buildBombMesh(this.shadowTex);
      rig.root.position.set(this.gridToWorldX(bomb.col), 0, this.gridToWorldZ(bomb.row));
      this.levelGroup.add(rig.root);
      this.bombRigs.set(bomb.id, rig);
    }

    // Dynamic Entities: Snakes, Red Snakes, Yellow/Red Spiders, Animated Suits of Armor
    for (const e of state.enemies) {
      const rig =
        e.kind === 'red_spider'
          ? buildRedSpiderMesh(this.shadowTex, 'red')
          : e.kind === 'yellow_spider'
            ? buildRedSpiderMesh(this.shadowTex, 'yellow')
            : e.kind === 'armor_knight'
              ? buildArmorKnightMesh(this.shadowTex)
              : e.kind === 'red_snake'
                ? buildSnakeMesh(biome, this.shadowTex, 'red')
                : buildSnakeMesh(biome, this.shadowTex, 'normal');
      rig.root.position.set(this.gridToWorldX(e.col), 0, this.gridToWorldZ(e.row));
      this.levelGroup.add(rig.root);
      this.enemyRigs.set(e.id, rig);
    }

    // Dynamic Entities: Pickups (Cyan Diamonds, Purple Diamonds, Rubies, Tool & Ruby Chests, Keys)
    for (let idx = 0; idx < state.pickups.length; idx++) {
      const p = state.pickups[idx];
      const wx = this.gridToWorldX(p.col);
      const wz = this.gridToWorldZ(p.row);
      let sparkleColor = 0x38bdf8;
      let sparkleBaseY = 0.24;
      if (
        p.kind === 'chest_ruby' ||
        p.kind === 'chest_mallet' ||
        p.kind === 'chest_hook' ||
        p.kind === 'chest_freeze' ||
        p.kind === 'chest_phase'
      ) {
        const chest = buildChestMesh(this.shadowTex);
        chest.root.position.set(wx, 0, wz);
        this.levelGroup.add(chest.root);
        this.chestRigs.set(p.id, chest);
        sparkleBaseY = 0.36;
        sparkleColor =
          p.kind === 'chest_ruby'
            ? 0xfda4af
            : p.kind === 'chest_mallet'
              ? 0xfde047
              : p.kind === 'chest_hook'
                ? 0x60a5fa
                : p.kind === 'chest_phase'
                  ? 0xc084fc
                  : 0x67e8f9;
      } else if (p.kind === 'diamond' || p.kind === 'purple_diamond' || p.kind === 'ruby') {
        const gem = buildGemMesh(p.kind, this.shadowTex);
        gem.position.set(wx, 0, wz);
        this.levelGroup.add(gem);
        this.pickupMeshes.set(p.id, gem);
        sparkleColor =
          p.kind === 'diamond' ? 0x38bdf8 : p.kind === 'purple_diamond' ? 0xc084fc : 0xfb7185;
      } else {
        const kColor = p.kind === 'key_bronze' ? 'bronze' : p.kind === 'key_silver' ? 'silver' : 'gold';
        const keyMesh = buildKeyMesh(kColor, this.shadowTex);
        keyMesh.position.set(wx, 0, wz);
        this.levelGroup.add(keyMesh);
        this.pickupMeshes.set(p.id, keyMesh);
        sparkleColor =
          kColor === 'bronze' ? 0xfdba74 : kColor === 'silver' ? 0xe2e8f0 : 0xfef08a;
      }

      this.relicAnchors.push({
        id: p.id,
        wx,
        wz,
        baseY: sparkleBaseY,
        colorHex: sparkleColor,
        active: !p.collected,
        pickupIdx: idx,
      });
    }

    // Dynamic Entities: Wall Dart Turrets & Pre-allocated Dart Pool (zero runtime allocation)
    for (const turret of state.turrets) {
      const rig = buildDartTurretMesh(turret.dir);
      rig.root.position.set(this.gridToWorldX(turret.col), 0, this.gridToWorldZ(turret.row));
      this.levelGroup.add(rig.root);
      this.turretRigs.set(turret.id, rig);
    }
    if (state.turrets.length > 0) {
      for (let i = 0; i < DART_POOL_SIZE; i++) {
        const dart = buildDartMesh();
        dart.scale.setScalar(0.0001);
        this.levelGroup.add(dart);
        this.dartMeshPool.push(dart);
      }
    }

    // Dynamic Entities: Sweeping Fire Vents
    for (const vent of state.fireVents) {
      const rig = buildFireVentMesh(vent.dir);
      const vx = this.gridToWorldX(vent.col);
      const vz = this.gridToWorldZ(vent.row);
      rig.root.position.set(vx, 0, vz);
      this.levelGroup.add(rig.root);
      this.fireVentRigs.set(vent.id, rig);
      if (biome === 'caldera') {
        this.steamEmitters.push({
          wx: vx,
          wz: vz,
          baseY: 0.14,
          intensity: 1.32,
          warm: true,
        });
      }
    }

    // Dynamic Entity: Temple Guardian Boss (Stages 1-3, 2-3, 3-3 & 4-3) + Pooled 3D Arena Hazard Tiles
    if (state.boss) {
      const bossRig = buildBossGuardianMesh(state.boss.archetype, this.shadowTex);
      const bx = this.gridToWorldX(state.boss.col);
      const bz = this.gridToWorldZ(state.boss.row);
      bossRig.root.position.set(bx, 0, bz);
      this.levelGroup.add(bossRig.root);
      this.bossRig = bossRig;
      if (biome === 'caldera') {
        this.steamEmitters.push(
          { wx: bx - 1.5, wz: bz + 0.6, baseY: 0.06, intensity: 1.25, warm: true },
          { wx: bx + 1.5, wz: bz + 0.6, baseY: 0.06, intensity: 1.25, warm: true },
        );
      }

      // Pre-allocate 44 pooled Boss Telegraph & Shockwave Strike tiles (supports 8-way star & Fury waves with zero GC)
      for (let i = 0; i < 44; i++) {
        const root = new THREE.Group();
        const plateMat = new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), plateMat);
        plate.rotation.x = -Math.PI / 2;
        plate.position.y = 0.04;
        root.add(plate);

        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.37, 0.47, 4), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.rotation.z = Math.PI / 4;
        ring.position.y = 0.055;
        root.add(ring);

        const pillarMat = new THREE.MeshBasicMaterial({
          color: 0xfb7185,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const pillarGeo = new THREE.CylinderGeometry(0.24, 0.38, 1.0, 6, 1, true);
        pillarGeo.translate(0, 0.5, 0);
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.y = 0.04;
        pillar.scale.setScalar(0.0001);
        root.add(pillar);

        root.scale.setScalar(0.0001);
        this.levelGroup.add(root);
        this.bossHazardPool.push({ root, plate, plateMat, ring, ringMat, pillar, pillarMat });
      }
    }

    // Pre-allocated Grappling Hook Chain + Claw, Freeze Shockwave Ring & Phase Dash Ribbon (zero runtime shader recompile)
    const hookLineMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.75,
      metalness: 0.85,
      roughness: 0.2,
    });
    const hookLine = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1, 8), hookLineMat);
    hookLine.scale.setScalar(0.0001);
    this.levelGroup.add(hookLine);
    this.hookLineMesh = hookLine;

    const hookClaw = buildToolPropMesh('hook');
    hookClaw.scale.setScalar(0.0001);
    this.levelGroup.add(hookClaw);
    this.hookClawGroup = hookClaw;

    const freezeRingMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const freezeRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.48, 24), freezeRingMat);
    freezeRing.rotation.x = -Math.PI / 2;
    freezeRing.position.y = 0.08;
    freezeRing.scale.setScalar(0.0001);
    this.levelGroup.add(freezeRing);
    this.freezeRingMesh = freezeRing;

    const phaseTrailMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const phaseTrail = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1), phaseTrailMat);
    phaseTrail.rotation.x = -Math.PI / 2;
    phaseTrail.position.y = 0.22;
    phaseTrail.scale.setScalar(0.0001);
    this.levelGroup.add(phaseTrail);
    this.phaseTrailMesh = phaseTrail;

    // Explorer Character + Equipped Armor Jacket
    this.explorerRig = buildExplorerMesh(this.shadowTex);
    applyExplorerArmor(this.explorerRig, this.currentArmorId);
    const px = this.gridToWorldX(state.player.col);
    const pz = this.gridToWorldZ(state.player.row);
    this.explorerRig.root.position.set(px, 0, pz);
    this.explorerRig.root.rotation.y = facingToYaw(state.player.facing);
    this.levelGroup.add(this.explorerRig.root);

    // Snap camera immediately to the exact framing for current screen state
    this.computeCameraTarget(this.camPos, this.camLook, this.elapsedSec);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Seed ambient 3D particles (dust motes, relic sparkles, obsidian steam) around initial focus
    this.ambientParticles.configureLevel(
      biome,
      this.steamEmitters,
      this.camLook.x,
      this.camLook.z,
      this.relicAnchors,
    );

    // Pre-compile all shaders/lights (checkpoints, chest celebration, tools, torches) at level load so gameplay has 0 stalls
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.syncDiscreteVisualsFromEngine();
  }

  private syncDiscreteVisualsFromEngine(): void {
    const s = this.engine.state;
    const tex = this.currentTextures;
    if (!tex) return;

    // Sync dirt visibility
    this.dirtMeshes.forEach((mesh, key) => {
      const [r, c] = key.split(',').map(Number);
      mesh.visible = s.grid[r][c] === 'dirt';
    });

    // Sync cracked breakable wall visibility
    this.crackedWallMeshes.forEach((mesh, key) => {
      const [r, c] = key.split(',').map(Number);
      mesh.visible = s.grid[r][c] === 'cracked_wall';
    });

    // Sync water vs frozen water tiles
    this.waterMeshes.forEach((mesh, key) => {
      const [r, c] = key.split(',').map(Number);
      const isFrozen = s.grid[r][c] === 'frozen_water';
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const targetMap = isFrozen ? tex.frozenWaterMap : tex.waterMap;
      if (mat.map !== targetMap) {
        mat.map = targetMap;
        mat.emissive.setHex(isFrozen ? 0x22d3ee : 0x075985);
        mat.emissiveIntensity = isFrozen ? 0.35 : 0.45;
        mat.roughness = isFrozen ? 0.14 : 0.1;
        mat.needsUpdate = true;
      }
      mesh.position.y = isFrozen ? -0.04 : -0.14;
    });

    // Sync false wall visibility/opacity
    this.falseWallMeshes.forEach((mesh, key) => {
      const [r, c] = key.split(',').map(Number);
      const isOpen = s.grid[r][c] === 'false_wall_open';
      mesh.visible = !isOpen;
    });

    // Sync locked doors
    this.doorMeshes.forEach((door, key) => {
      const [r, c] = key.split(',').map(Number);
      const t = s.grid[r][c];
      door.visible = t === 'door_bronze' || t === 'door_silver' || t === 'door_gold';
    });

    // Sync thin ice state
    this.thinIceMeshes.forEach((mesh, key) => {
      const [r, c] = key.split(',').map(Number);
      const t = s.grid[r][c];
      if (t === 'pit') {
        mesh.visible = false;
      } else {
        mesh.visible = true;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const targetMap = t === 'thin_ice_cracked' ? tex.thinIceCrackedMap : tex.thinIceMap;
        if (mat.map !== targetMap) {
          mat.map = targetMap;
          mat.needsUpdate = true;
        }
      }
    });

    // Sync boulders destroyed state
    for (const b of s.boulders) {
      const mesh = this.boulderMeshes.get(b.id);
      if (mesh) mesh.visible = !b.destroyed;
    }

    // Sync bombs exploded state
    for (const bomb of s.bombs) {
      const rig = this.bombRigs.get(bomb.id);
      if (rig) {
        rig.root.visible = !bomb.exploded;
        if (!bomb.armed) {
          rig.bodyMat.emissive.setHex(0x000000);
          rig.bodyMat.emissiveIntensity = 0;
          rig.spark.scale.setScalar(0.0001);
        }
      }
    }

    // Sync pickups & chests (lid angle smoothly hinges in updateFrame; snap closed on undo/init)
    for (const p of s.pickups) {
      if (
        p.kind === 'chest_ruby' ||
        p.kind === 'chest_mallet' ||
        p.kind === 'chest_hook' ||
        p.kind === 'chest_freeze' ||
        p.kind === 'chest_phase'
      ) {
        const chest = this.chestRigs.get(p.id);
        if (chest) {
          chest.targetLidAngle = p.collected ? -1.92 : 0;
          if (!p.collected) {
            chest.currentLidAngle = 0;
            chest.lidPivot.rotation.x = 0;
          }
        }
      } else {
        const mesh = this.pickupMeshes.get(p.id);
        if (mesh) {
          mesh.visible = !p.collected;
          mesh.position.set(this.gridToWorldX(p.col), 0, this.gridToWorldZ(p.row));
        }
      }
    }

    // Sync checkpoints WITHOUT toggling .visible on lights or flame groups (prevents Three.js shader recompilation!)
    this.checkpointRigs.forEach((rig, key) => {
      const lit = s.activatedCheckpoints.includes(key);
      if (!lit) {
        rig.litAmount = 0;
        rig.flameGroup.scale.setScalar(0.0001);
      }
    });
    if (this.checkpointGlowLight && s.activatedCheckpoints.length === 0) {
      this.checkpointGlowLight.intensity = 0;
    }

    // Sync enemies alive & frozen state
    for (const e of s.enemies) {
      const rig = this.enemyRigs.get(e.id);
      if (rig) {
        if (e.alive) {
          rig.root.visible = true;
          rig.root.scale.set(1, 1, 1);
          rig.iceCube.scale.setScalar(e.frozenTurns > 0 ? 1 : 0.0001);
        }
      }
    }

    // Sync frozen state on Wall Dart Turrets & Sweeping Fire Vents
    for (const turret of s.turrets) {
      const rig = this.turretRigs.get(turret.id);
      if (rig) {
        rig.iceCube.scale.setScalar(turret.frozenTurns > 0 ? 1 : 0.0001);
      }
    }
    for (const vent of s.fireVents) {
      const rig = this.fireVentRigs.get(vent.id);
      if (rig) {
        rig.iceCube.scale.setScalar(vent.frozenTurns > 0 ? 1 : 0.0001);
      }
    }

    // Sync Boss Titan visibility on Undo / Checkpoint
    if (this.bossRig && s.boss) {
      this.bossRig.root.visible = !s.boss.defeated;
    }
  }

  private spawnParticles(
    wx: number,
    wy: number,
    wz: number,
    count: number,
    colorHex: number,
    speed: number,
    size = 1,
    gravity = 9.5,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.35 + Math.random() * 0.4;
      slot.px = wx + (Math.random() - 0.5) * 0.25;
      slot.py = wy + Math.random() * 0.2;
      slot.pz = wz + (Math.random() - 0.5) * 0.25;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = speed * (0.6 + Math.random() * 0.9);
      slot.vz = Math.sin(ang) * spd;
      slot.size = size * (0.65 + Math.random() * 0.65);
      slot.gravity = gravity;
      slot.color.setHex(colorHex);
    }
  }

  private handleEngineEvents(events: GameEvent[]): void {
    const biome = this.engine.level.biome;
    this.audio.playEvents(events, biome);

    let needsSync = false;
    let openedChestThisBatch = false;

    for (const ev of events) {
      const wx = ev.col != null ? this.gridToWorldX(ev.col) : 0;
      const wz = ev.row != null ? this.gridToWorldZ(ev.row) : 0;

      switch (ev.type) {
        case 'step': {
          const dustHex =
            biome === 'siberia'
              ? 0xdbeafe
              : biome === 'bavaria'
                ? 0x94a3b8
                : biome === 'caldera'
                  ? 0xb48a78
                  : 0xc8a97e;
          this.spawnParticles(wx, 0.08, wz, 3, dustHex, 0.95, 0.46, 3.2);
          break;
        }
        case 'ice_slide':
          this.spawnParticles(wx, 0.08, wz, 5, 0xbae6fd, 1.3, 0.55, 2.2);
          break;
        case 'dig':
          needsSync = true;
          this.spawnParticles(wx, 0.3, wz, 9, biome === 'siberia' ? 0xd9f2ff : 0x8b623f, 2.2, 0.85);
          break;
        case 'boulder_push':
          this.spawnParticles(wx, 0.12, wz, 6, 0x999282, 1.5, 0.7);
          break;
        case 'boulder_land':
          this.trauma = Math.min(1, this.trauma + 0.55);
          this.hitstopMs = Math.max(this.hitstopMs, 42);
          this.spawnParticles(wx, 0.15, wz, 16, 0xb5aa96, 2.8, 1.0);
          break;
        case 'diamond':
          needsSync = true;
          this.spawnParticles(wx, 0.55, wz, 16, 0x2ef2ff, 3.2, 0.85, 3.5);
          break;
        case 'purple_diamond':
          needsSync = true;
          if (ev.currencyGain && ev.currencyGain > 0) {
            this.onCurrencyGain?.(ev.currencyGain);
          }
          this.spawnParticles(wx, 0.55, wz, 18, 0xc084fc, 3.4, 0.9, 3.0);
          break;
        case 'chest':
          needsSync = true;
          openedChestThisBatch = true;
          if (ev.currencyGain && ev.currencyGain > 0) {
            this.onCurrencyGain?.(ev.currencyGain);
          }
          this.startChestCelebration(wx, wz, 'ruby', 'Secret Ruby Found!', '+5 Shop Diamonds Claimed');
          this.spawnParticles(wx, 0.55, wz, 16, 0xffd166, 3.5, 0.95, 2.4);
          this.spawnParticles(wx, 0.62, wz, 14, 0x22d3ee, 3.8, 0.9, 2.2);
          this.spawnParticles(wx, 0.68, wz, 12, 0xf43f5e, 3.2, 1.0, 2.0);
          break;
        case 'tool_unlock':
          needsSync = true;
          openedChestThisBatch = true;
          if (ev.currencyGain && ev.currencyGain > 0) {
            this.onCurrencyGain?.(ev.currencyGain);
          }
          if (ev.toolId) {
            this.onToolUnlock?.(ev.toolId);
            const isReplayBonus = Boolean(ev.currencyGain && ev.currencyGain > 0);
            const meta =
              ev.toolId === 'mallet'
                ? {
                    title: isReplayBonus ? 'Mystic Mallet Cache!' : 'Mystic Mallet Unlocked!',
                    subtitle: isReplayBonus ? '+3 Shop Diamonds Claimed' : 'Press Space to smash cracked walls & foes',
                  }
                : ev.toolId === 'hook'
                  ? {
                      title: isReplayBonus ? 'Grappling Hook Cache!' : 'Grappling Hook Unlocked!',
                      subtitle: isReplayBonus ? '+3 Shop Diamonds Claimed' : 'Press Space to reel gems & boulders up to 4 tiles',
                    }
                  : ev.toolId === 'freeze'
                    ? {
                        title: isReplayBonus ? 'Freeze Hammer Cache!' : 'Freeze Hammer Unlocked!',
                        subtitle: isReplayBonus ? '+3 Shop Diamonds Claimed' : 'Press Space to freeze water & foes solid',
                      }
                    : {
                        title: isReplayBonus ? 'Phase Boots Cache!' : 'Phase Boots Unlocked!',
                        subtitle: isReplayBonus ? '+3 Shop Diamonds Claimed' : 'Press Space to phase-dash across traps & gaps',
                      };
            this.startChestCelebration(wx, wz, ev.toolId, meta.title, meta.subtitle);
          }
          this.spawnParticles(wx, 0.6, wz, 22, 0x22d3ee, 3.8, 1.0, 2.2);
          this.spawnParticles(wx, 0.65, wz, 16, 0xffd166, 3.4, 0.95, 2.0);
          break;
        case 'ruby':
          needsSync = true;
          if (ev.currencyGain && ev.currencyGain > 0) {
            this.onCurrencyGain?.(ev.currencyGain);
          }
          if (!openedChestThisBatch) {
            this.spawnParticles(wx, 0.6, wz, 20, 0xf43f5e, 3.6, 1.0, 3.0);
          }
          break;
        case 'tool_mallet': {
          const fromX = this.gridToWorldX(this.engine.state.player.col);
          const fromZ = this.gridToWorldZ(this.engine.state.player.row);
          const toX = ev.toCol != null ? this.gridToWorldX(ev.toCol) : wx;
          const toZ = ev.toRow != null ? this.gridToWorldZ(ev.toRow) : wz;
          this.activeToolAnim = { tool: 'mallet', elapsedMs: 0, durationMs: 300, fromX, fromZ, toX, toZ };
          this.trauma = Math.min(1, this.trauma + 0.28);
          this.spawnParticles(toX, 0.48, toZ, 12, 0x22d3ee, 2.8, 0.85, 5.5);
          break;
        }
        case 'tool_hook': {
          needsSync = true;
          const fromX = this.gridToWorldX(this.engine.state.player.col);
          const fromZ = this.gridToWorldZ(this.engine.state.player.row);
          const toX = ev.toCol != null ? this.gridToWorldX(ev.toCol) : wx;
          const toZ = ev.toRow != null ? this.gridToWorldZ(ev.toRow) : wz;
          this.activeToolAnim = { tool: 'hook', elapsedMs: 0, durationMs: 280, fromX, fromZ, toX, toZ };
          this.spawnParticles(toX, 0.45, toZ, 10, 0x93c5fd, 2.4, 0.75, 4.0);
          break;
        }
        case 'tool_freeze': {
          const fromX = this.gridToWorldX(this.engine.state.player.col);
          const fromZ = this.gridToWorldZ(this.engine.state.player.row);
          const toX = ev.toCol != null ? this.gridToWorldX(ev.toCol) : wx;
          const toZ = ev.toRow != null ? this.gridToWorldZ(ev.toRow) : wz;
          this.activeToolAnim = { tool: 'freeze', elapsedMs: 0, durationMs: 360, fromX, fromZ, toX, toZ };
          this.trauma = Math.min(1, this.trauma + 0.22);
          this.spawnParticles(toX, 0.35, toZ, 18, 0x67e8f9, 3.1, 0.9, 2.8);
          break;
        }
        case 'tool_phase': {
          const toX = ev.toCol != null ? this.gridToWorldX(ev.toCol) : wx;
          const toZ = ev.toRow != null ? this.gridToWorldZ(ev.toRow) : wz;
          this.activeToolAnim = { tool: 'phase', elapsedMs: 0, durationMs: 280, fromX: wx, fromZ: wz, toX, toZ };
          this.spawnParticles(wx, 0.38, wz, 14, 0xc084fc, 2.6, 0.8, 2.4);
          this.spawnParticles(toX, 0.38, toZ, 16, 0x38bdf8, 3.0, 0.85, 2.2);
          break;
        }
        case 'wall_break':
          needsSync = true;
          this.trauma = Math.min(1, this.trauma + 0.48);
          this.hitstopMs = Math.max(this.hitstopMs, 38);
          this.spawnParticles(wx, 0.55, wz, 22, 0x9ca3af, 3.6, 1.05, 8.5);
          break;
        case 'water_freeze':
          needsSync = true;
          this.spawnParticles(wx, 0.16, wz, 16, 0xa5f3fc, 2.6, 0.9, 2.4);
          break;
        case 'enemy_freeze':
          needsSync = true;
          this.spawnParticles(wx, 0.5, wz, 18, 0x38bdf8, 3.0, 0.95, 2.2);
          break;
        case 'knight_wake':
          this.trauma = Math.min(1, this.trauma + 0.25);
          this.spawnParticles(wx, 0.9, wz, 12, 0xf43f5e, 2.2, 0.75, 2.0);
          break;
        case 'bomb_push':
          this.spawnParticles(wx, 0.2, wz, 8, 0xf59e0b, 1.8, 0.7);
          break;
        case 'bomb_tick':
          this.spawnParticles(wx, 0.85, wz, 6, 0xfef08a, 2.2, 0.65, 2.0);
          break;
        case 'bomb_explode':
          needsSync = true;
          this.trauma = Math.min(1, this.trauma + 0.95);
          this.hitstopMs = Math.max(this.hitstopMs, 65);
          this.spawnParticles(wx, 0.5, wz, 26, 0xff6b1a, 5.2, 1.25, 4.5);
          this.spawnParticles(wx, 0.65, wz, 18, 0xfef08a, 4.4, 1.05, 3.0);
          break;
        case 'key':
          needsSync = true;
          this.spawnParticles(wx, 0.5, wz, 12, 0xffd166, 2.5, 0.8, 4.0);
          break;
        case 'door_unlock':
          needsSync = true;
          this.trauma = Math.min(1, this.trauma + 0.25);
          this.spawnParticles(wx, 0.55, wz, 14, 0xf4c452, 2.6, 0.9);
          break;
        case 'false_wall':
          needsSync = true;
          this.spawnParticles(wx, 0.55, wz, 18, 0x7df9d0, 2.8, 0.95, 2.5);
          break;
        case 'ice_crack':
          needsSync = true;
          this.spawnParticles(wx, 0.1, wz, 6, 0xb8ebff, 1.8, 0.65);
          break;
        case 'ice_break':
          needsSync = true;
          this.spawnParticles(wx, 0.1, wz, 14, 0x7fd8ff, 2.6, 0.85);
          break;
        case 'snake_crush':
          this.trauma = Math.min(1, this.trauma + 0.65);
          this.hitstopMs = Math.max(this.hitstopMs, 55);
          this.spawnParticles(wx, 0.35, wz, 22, biome === 'siberia' ? 0x62e5ff : 0x57d46f, 3.4, 1.1);
          break;
        case 'player_hurt':
          this.trauma = Math.min(1, this.trauma + 0.72);
          this.hitstopMs = Math.max(this.hitstopMs, 55);
          this.spawnParticles(wx, 0.45, wz, 18, 0xff4d4d, 3.2, 0.95);
          break;
        case 'checkpoint':
          needsSync = true;
          if (ev.row != null && ev.col != null) {
            const cpRig = this.checkpointRigs.get(`${ev.row},${ev.col}`);
            if (cpRig) {
              cpRig.litAmount = Math.max(cpRig.litAmount, 0.35);
            }
          }
          this.spawnParticles(wx, 0.9, wz, 18, 0xffae38, 2.6, 0.85, -1.5);
          break;
        case 'switch_toggle': {
          const isAmber = ev.polarity === 'amber';
          this.trauma = Math.min(1, this.trauma + 0.18);
          this.spawnParticles(wx, 0.55, wz, 14, isAmber ? 0xfbbf24 : 0x818cf8, 2.8, 0.85, 3.5);
          break;
        }
        case 'teleport': {
          const tx = ev.toCol != null ? this.gridToWorldX(ev.toCol) : wx;
          const tz = ev.toRow != null ? this.gridToWorldZ(ev.toRow) : wz;
          this.spawnParticles(wx, 0.45, wz, 16, 0x22d3ee, 3.2, 0.85, 1.8);
          this.spawnParticles(tx, 0.45, tz, 18, 0xc084fc, 3.4, 0.9, 1.8);
          break;
        }
        case 'dart_fire':
          this.spawnParticles(wx, 0.5, wz, 5, 0xf97316, 1.8, 0.55, 2.0);
          break;
        case 'dart_block':
          this.spawnParticles(wx, 0.48, wz, 9, 0xfef08a, 2.5, 0.65, 6.0);
          break;
        case 'fire_blast':
          this.spawnParticles(wx, 0.36, wz, 10, 0xff6b1a, 2.4, 0.85, -1.2);
          break;
        case 'trap_freeze':
          needsSync = true;
          this.spawnParticles(wx, 0.5, wz, 18, 0x38bdf8, 3.0, 0.95, 2.0);
          break;
        case 'boss_phase':
          needsSync = true;
          this.trauma = Math.min(1, this.trauma + 0.88);
          this.hitstopMs = Math.max(this.hitstopMs, 75);
          this.bossCameraBeat = { elapsedMs: 0, durationMs: 960, wx, wz, isDefeat: false };
          this.spawnParticles(wx, 0.9, wz, 26, 0xfbbf24, 4.6, 1.15, 4.0);
          this.spawnParticles(wx, 1.0, wz, 18, 0xf97316, 4.0, 1.0, 3.0);
          break;
        case 'boss_telegraph': {
          this.trauma = Math.min(1, this.trauma + 0.16);
          const arch = this.engine.state.boss?.archetype;
          const colHex =
            arch === 'serpent_idol'
              ? 0x34d399
              : arch === 'citadel_warden'
                ? 0xf43f5e
                : arch === 'frost_leviathan'
                  ? 0x38bdf8
                  : 0xf97316;
          this.spawnParticles(wx, 0.85, wz, 10, colHex, 2.2, 0.7, -1.8);
          break;
        }
        case 'boss_attack': {
          this.trauma = Math.min(1, this.trauma + 0.56);
          const boss = this.engine.state.boss;
          const strikeHex =
            boss?.archetype === 'serpent_idol'
              ? 0x34d399
              : boss?.archetype === 'citadel_warden'
                ? 0xfb7185
                : boss?.archetype === 'frost_leviathan'
                  ? 0x7dd3fc
                  : 0xf97316;
          this.spawnParticles(wx, 0.55, wz, 18, strikeHex, 3.8, 0.85, 2.5);
          if (boss) {
            const tiles = boss.telegraphTiles;
            const step = Math.max(1, Math.floor(tiles.length / 8));
            for (let ti = 0; ti < tiles.length; ti += step) {
              const tile = tiles[ti];
              const tx = this.gridToWorldX(tile.col);
              const tz = this.gridToWorldZ(tile.row);
              this.spawnParticles(tx, 0.25, tz, 6, strikeHex, 2.8, 0.65, 1.8);
            }
          }
          break;
        }
        case 'boss_shield':
          this.trauma = Math.min(1, this.trauma + 0.24);
          this.spawnParticles(wx, 0.85, wz, 16, 0xe2e8f0, 3.6, 0.6, 5.0);
          this.spawnParticles(wx, 0.9, wz, 10, 0xfbbf24, 3.0, 0.55, 4.0);
          break;
        case 'boss_core_hit':
          needsSync = true;
          this.trauma = Math.min(1, this.trauma + 0.72);
          this.hitstopMs = Math.max(this.hitstopMs, 65);
          this.spawnParticles(wx, 0.9, wz, 24, 0x22d3ee, 4.6, 0.95, 3.2);
          this.spawnParticles(wx, 1.0, wz, 16, 0xfde047, 4.0, 0.85, 2.4);
          break;
        case 'boss_defeat':
          needsSync = true;
          this.trauma = 1.0;
          this.hitstopMs = Math.max(this.hitstopMs, 95);
          this.bossCameraBeat = { elapsedMs: 0, durationMs: 1250, wx, wz, isDefeat: true };
          this.spawnParticles(wx, 0.9, wz, 32, 0x22d3ee, 5.2, 1.25, 3.2);
          this.spawnParticles(wx, 1.1, wz, 28, 0xffa94d, 4.8, 1.15, 2.4);
          this.syncMusic();
          break;
        case 'portal_open':
          this.trauma = Math.min(1, this.trauma + 0.35);
          if (this.portalRig) {
            this.spawnParticles(
              this.portalRig.root.position.x,
              0.7,
              this.portalRig.root.position.z,
              24,
              0x40f4ff,
              3.5,
              1.0,
              1.5,
            );
          }
          break;
        case 'victory':
          this.spawnParticles(wx, 0.7, wz, 28, 0xffe066, 4.0, 1.1, 2.0);
          this.emitHud(true);
          this.onLevelOutcome('victory', this.engine.getHudState());
          break;
        case 'defeat':
          this.emitHud(true);
          this.onLevelOutcome('defeat', this.engine.getHudState());
          break;
      }
    }

    if (needsSync) {
      this.syncDiscreteVisualsFromEngine();
    }
  }

  private emitHud(force: boolean): void {
    const hud = this.engine.getHudState();
    // Exclude high-frequency elapsedMs from change-detection signature so React never re-renders at 60Hz;
    // SpeedrunClock reads getElapsedMs() directly via DOM ref while playing, and force=true delivers exact ms on pause/victory/defeat.
    const { elapsedMs: _ignoredMs, ...sigPayload } = hud;
    const sig = JSON.stringify(sigPayload);
    if (force || sig !== this.lastHudJson) {
      this.lastHudJson = sig;
      this.onHudUpdate(hud);
    }
    if (this.onMinimapUpdate) {
      const s = this.engine.state;
      const bossSig = s.boss ? `${s.boss.sealsRemaining}:${s.boss.defeated}` : '0';
      const mapSig = `${this.engine.level.id}:${s.player.row},${s.player.col}:${s.moves}:${s.diamondsCollected}:${s.activatedCheckpoints.length}:${s.portalOpen}:${s.switchPolarity}:${bossSig}`;
      if (force || mapSig !== this.lastMinimapSig) {
        this.lastMinimapSig = mapSig;
        this.onMinimapUpdate(this.engine.getMinimapSnapshot());
      }
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = Math.max(0.001, (now - this.lastTickTime) / 1000);
      this.lastTickTime = now;
      const dt = this.isSoftwareGl ? Math.min(rawDt, 0.25) : Math.min(rawDt, 0.05);
      this.elapsedSec += dt;

      this.updateFrame(dt, true, rawDt * 1000);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private computeCameraTarget(outPos: THREE.Vector3, outLook: THREE.Vector3, t: number): void {
    const aspect = Math.max(0.45, this.camera.aspect || 1.6);
    const isNarrow = this.container.clientWidth < 700 || aspect < 0.85;

    if (this.screenState === 'title') {
      // Intimate live temple preview framed around the starting expedition vestibule & courtyard
      const px = this.explorerRig ? this.explorerRig.root.position.x : 0;
      const pz = this.explorerRig ? this.explorerRig.root.position.z : 0;
      const orbitAngle = Math.sin(t * 0.22) * 0.24;
      const baseLookX = px + (isNarrow ? 1.6 : 0.4);
      const baseLookZ = pz + 1.8;
      const camY = isNarrow ? 10.6 : 8.8;
      const zBack = isNarrow ? 6.6 : 6.2;
      outLook.set(baseLookX, 0.2, baseLookZ);
      outPos.set(
        baseLookX + Math.sin(orbitAngle) * 2.4,
        camY,
        baseLookZ + zBack,
      );
    } else if (this.explorerRig) {
      const ex = this.explorerRig.root.position.x;
      const ez = this.explorerRig.root.position.z;
      const facing = this.engine.state.player.facing;
      const lookAheadX = facing === 'right' ? 0.38 : facing === 'left' ? -0.38 : 0;
      const lookAheadZ = facing === 'down' ? 0.35 : facing === 'up' ? -0.35 : 0;

      // Gently keep camera within the sprawling temple perimeter while scrolling smoothly (~11x8 view)
      const maxOffsetX = Math.max(0, (this.engine.cols - 1) * 0.5 - (isNarrow ? 2.4 : 3.6));
      const maxOffsetZ = Math.max(0, (this.engine.rows - 1) * 0.5 - (isNarrow ? 2.2 : 2.6));
      const focusX = THREE.MathUtils.clamp(ex + lookAheadX, -maxOffsetX, maxOffsetX);
      const focusZ = THREE.MathUtils.clamp(
        ez + lookAheadZ + (isNarrow ? 0.6 : 0.15),
        -maxOffsetZ,
        maxOffsetZ + (isNarrow ? 0.8 : 0.2),
      );

      const height = isNarrow ? 13.0 : 8.4;
      const zBack = isNarrow ? 7.6 : 5.6;
      outLook.set(focusX, 0.15, focusZ);
      outPos.set(focusX, height, focusZ + zBack);

      // Dramatic camera zoom-in beat on Boss Guardian seal breaks & defeats
      if (this.bossCameraBeat) {
        const b = this.bossCameraBeat;
        const inMs = 190;
        const outMs = 360;
        let weight = 1;
        if (b.elapsedMs < inMs) {
          const u = b.elapsedMs / inMs;
          weight = 1 - (1 - u) * (1 - u);
        } else if (b.elapsedMs > b.durationMs - outMs) {
          const u = Math.max(0, (b.durationMs - b.elapsedMs) / outMs);
          weight = u * u;
        }
        const zoomY = isNarrow ? 8.2 : b.isDefeat ? 5.2 : 5.6;
        const zoomZ = isNarrow ? 5.4 : b.isDefeat ? 3.8 : 4.2;
        outLook.lerp(_vec3.set(b.wx, 0.65, b.wz), weight);
        outPos.lerp(_scale3.set(b.wx, zoomY, b.wz + zoomZ), weight);
      }
    }
  }

  private updateFrame(dt: number, stepSim = true, rawDtMs = dt * 1000): void {
    const dtMs = dt * 1000;
    if (this.bossCameraBeat) {
      this.bossCameraBeat.elapsedMs += this.isSoftwareGl ? Math.min(rawDtMs, 450) : dtMs;
      if (this.bossCameraBeat.elapsedMs >= this.bossCameraBeat.durationMs) {
        this.bossCameraBeat = null;
      }
    }

    // Simulation step only in 'playing' mode (substepped in <=40ms chunks for software-GL crispness)
    if (stepSim && this.screenState === 'playing') {
      if (this.chestCelebration) {
        const celebStepMs = this.isSoftwareGl ? Math.min(rawDtMs, 1200) : dtMs;
        this.chestCelebration.elapsedMs += celebStepMs;
        this.chestCelebration.sparkleAccumMs += celebStepMs;
        if (this.chestCelebration.sparkleAccumMs >= 95 && this.explorerRig) {
          this.chestCelebration.sparkleAccumMs = 0;
          const ex = this.explorerRig.root.position.x;
          const ez = this.explorerRig.root.position.z;
          const sparkleColor =
            Math.random() < 0.45 ? 0xffd166 : Math.random() < 0.75 ? 0x22d3ee : 0xf43f5e;
          this.spawnParticles(ex, 1.62, ez + 0.14, 3, sparkleColor, 1.6, 0.72, -1.8);
        }
        // Finish step slide into chest tile smoothly while pausing hazards during the ~0.95s hold-up
        if (this.engine.state.player.moveTimerMs > 0) {
          this.engine.state.player.moveTimerMs = Math.max(0, this.engine.state.player.moveTimerMs - celebStepMs);
        }
        if (this.chestCelebration.elapsedMs >= this.chestCelebration.durationMs) {
          this.clearChestCelebration();
        }
      } else {
        let remainingMs = dtMs;
        while (remainingMs > 0.01) {
          const chunkMs = Math.min(remainingMs, 40);
          remainingMs -= chunkMs;

          if (this.hitstopMs > 0) {
            this.hitstopMs = Math.max(0, this.hitstopMs - chunkMs);
            continue;
          }

          const events = this.engine.tick(chunkMs);
          if (events.length > 0) {
            this.handleEngineEvents(events);
            if (this.chestCelebration) break;
          }

          // Consume queued or held directional input seamlessly once step finishes
          if (
            this.engine.state.status === 'playing' &&
            this.engine.state.player.moveTimerMs === 0 &&
            this.engine.state.player.slidingDir === null
          ) {
            const nextDir = this.inputQueue.shift() ?? this.heldDir;
            if (nextDir) {
              const moveEvents = this.engine.move(nextDir);
              if (moveEvents.length > 0) {
                this.handleEngineEvents(moveEvents);
                if (this.chestCelebration) break;
              }
            }
          }
        }
      }
      this.emitHud(false);
    }

    const s = this.engine.state;
    const t = this.elapsedSec;

    // 1. Animate Explorer character (walking, pushing, or iconic overhead relic hold-up celebration!)
    if (this.explorerRig) {
      const p = s.player;
      const stepDur = p.slidingDir !== null ? SLIDE_STEP_MS : STEP_ANIM_MS;
      const progress = p.moveTimerMs > 0 ? 1 - p.moveTimerMs / stepDur : 1;
      const smooth = progress * progress * (3 - 2 * progress);

      const celeb = this.chestCelebration;
      let armBlend = 0;
      if (celeb) {
        const upEnd = 180;
        const downStart = celeb.durationMs - 180;
        if (celeb.elapsedMs < upEnd) {
          const u = celeb.elapsedMs / upEnd;
          armBlend = 1 - (1 - u) * (1 - u);
        } else if (celeb.elapsedMs > downStart) {
          const u = Math.min(1, (celeb.elapsedMs - downStart) / 180);
          armBlend = (1 - u) * (1 - u);
        } else {
          armBlend = 1;
        }
      }

      const wx = THREE.MathUtils.lerp(this.gridToWorldX(p.prevCol), this.gridToWorldX(p.col), smooth);
      // Step slightly forward in front of the hinged-open chest during celebration so both chest & pose shine!
      const wz =
        THREE.MathUtils.lerp(this.gridToWorldZ(p.prevRow), this.gridToWorldZ(p.row), smooth) +
        armBlend * 0.36;
      this.explorerRig.root.position.set(wx, 0, wz);

      // Smooth yaw rotation (face camera directly during chest relic hold-up)
      const targetYaw = celeb ? 0 : facingToYaw(p.facing);
      let diff = targetYaw - this.explorerRig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.explorerRig.root.rotation.y += diff * (1 - Math.exp(-(celeb ? 26 : 18) * dt));

      // Articulated hop / stride / push / celebration posture + squash-and-stretch
      const isMoving = p.moveTimerMs > 0 && p.slidingDir === null;
      const hopArc = isMoving ? Math.sin(progress * Math.PI) : 0;
      const idleBob = Math.sin(t * 3.2) * 0.025;
      const celebBounce = celeb ? Math.sin(armBlend * Math.PI) * 0.09 + Math.sin(t * 9) * 0.02 * armBlend : 0;
      this.explorerRig.bodyPivot.position.y = hopArc * 0.16 + idleBob + celebBounce;

      const scaleY = isMoving ? 1 + hopArc * 0.08 : 1 + armBlend * 0.06;
      const scaleXZ = isMoving ? 1 - hopArc * 0.05 : 1 - armBlend * 0.025;
      this.explorerRig.bodyPivot.scale.set(scaleXZ, scaleY, scaleXZ);

      const stride = isMoving && !celeb ? Math.sin(progress * Math.PI * 2) * 0.55 : 0;
      this.explorerRig.leftLeg.rotation.x = stride;
      this.explorerRig.rightLeg.rotation.x = -stride;

      const flick = 0.92 + Math.sin(t * 15) * 0.08 + Math.sin(t * 27) * 0.05;
      this.explorerRig.lanternFlame.scale.setScalar(0.9 + flick * 0.16);

      if (celeb) {
        this.explorerRig.bodyPivot.rotation.x = -0.1 * armBlend;
        // Heroic overhead V-pose raising BOTH arms high around the hat toward the spinning glowing relic
        this.explorerRig.leftArm.rotation.x = -2.65 * armBlend;
        this.explorerRig.leftArm.rotation.z = -0.46 * armBlend;
        this.explorerRig.rightArm.rotation.x = -2.05 * armBlend;
        this.explorerRig.rightArm.rotation.z = 0.46 * armBlend;

        // Smoothly tuck lantern mesh while boosting & tinting lanternLight for zero-extra-light relic glow!
        this.explorerRig.lanternGroup.scale.setScalar(Math.max(0.0001, 1 - armBlend));
        const glowHex =
          celeb.kind === 'ruby'
            ? 0xf43f5e
            : celeb.kind === 'diamond' || celeb.kind === 'freeze'
              ? 0x22d3ee
              : celeb.kind === 'hook'
                ? 0x60a5fa
                : celeb.kind === 'phase'
                  ? 0xc084fc
                  : 0xffd166;
        this.explorerRig.lanternLight.color.setHex(glowHex);
        this.explorerRig.lanternLight.intensity = 2.2 + 1.6 * armBlend * flick;

        // Display & spin the bold glowing relic/tool + radiant halo high above the explorer's hat
        const relicScale = Math.max(0.0001, armBlend * 1.48);
        const bobOffset = Math.sin(t * 10) * 0.045 * armBlend;
        this.explorerRig.heldRelicAnchor.position.y = 1.58 + bobOffset;

        this.explorerRig.relicHalo.scale.setScalar(Math.max(0.0001, armBlend * (1.0 + Math.sin(t * 12) * 0.12)));
        this.explorerRig.relicHalo.rotation.z = t * 3.5;

        this.explorerRig.heldRuby.scale.setScalar(celeb.kind === 'ruby' ? relicScale : 0.0001);
        this.explorerRig.heldDiamond.scale.setScalar(celeb.kind === 'diamond' ? relicScale : 0.0001);
        this.explorerRig.heldKey.scale.setScalar(celeb.kind === 'key' ? relicScale : 0.0001);
        this.explorerRig.heldMallet.scale.setScalar(celeb.kind === 'mallet' ? relicScale : 0.0001);
        this.explorerRig.heldHook.scale.setScalar(celeb.kind === 'hook' ? relicScale : 0.0001);
        this.explorerRig.heldFreeze.scale.setScalar(celeb.kind === 'freeze' ? relicScale : 0.0001);
        this.explorerRig.heldPhase.scale.setScalar(celeb.kind === 'phase' ? relicScale : 0.0001);

        const activeRelic =
          celeb.kind === 'ruby'
            ? this.explorerRig.heldRuby
            : celeb.kind === 'diamond'
              ? this.explorerRig.heldDiamond
              : celeb.kind === 'key'
                ? this.explorerRig.heldKey
                : celeb.kind === 'mallet'
                  ? this.explorerRig.heldMallet
                  : celeb.kind === 'hook'
                    ? this.explorerRig.heldHook
                    : celeb.kind === 'freeze'
                      ? this.explorerRig.heldFreeze
                      : this.explorerRig.heldPhase;
        activeRelic.rotation.y += dt * 7.8;
      } else {
        this.explorerRig.leftArm.rotation.z = 0;
        this.explorerRig.rightArm.rotation.z = 0;
        this.explorerRig.lanternGroup.scale.setScalar(1);
        this.explorerRig.lanternLight.color.setHex(0xffb454);
        this.explorerRig.lanternLight.intensity = 2.1 * flick;
        this.explorerRig.relicHalo.scale.setScalar(0.0001);
        this.explorerRig.heldRuby.scale.setScalar(0.0001);
        this.explorerRig.heldDiamond.scale.setScalar(0.0001);
        this.explorerRig.heldKey.scale.setScalar(0.0001);
        this.explorerRig.heldMallet.scale.setScalar(0.0001);
        this.explorerRig.heldHook.scale.setScalar(0.0001);
        this.explorerRig.heldFreeze.scale.setScalar(0.0001);
        this.explorerRig.heldPhase.scale.setScalar(0.0001);

        if (p.isPushing && isMoving) {
          this.explorerRig.bodyPivot.rotation.x = 0.24;
          this.explorerRig.leftArm.rotation.x = -1.25;
          this.explorerRig.rightArm.rotation.x = -1.1;
        } else {
          this.explorerRig.bodyPivot.rotation.x = p.slidingDir ? -0.14 : 0;
          this.explorerRig.leftArm.rotation.x = -stride * 0.7;
          this.explorerRig.rightArm.rotation.x = Math.sin(t * 2.5) * 0.06;
        }
      }

      // Active 3D Tool Action Animations (Mallet Swing, Grappling Hook Line, Freeze Hammer Slam, Phase Boots Dash)
      if (this.activeToolAnim) {
        this.activeToolAnim.elapsedMs += this.isSoftwareGl ? Math.min(rawDtMs, 400) : dtMs;
        const u = Math.min(1, this.activeToolAnim.elapsedMs / this.activeToolAnim.durationMs);
        if (this.activeToolAnim.tool === 'mallet' || this.activeToolAnim.tool === 'freeze') {
          const isFreeze = this.activeToolAnim.tool === 'freeze';
          this.explorerRig.swingMallet.scale.setScalar(isFreeze ? 0.0001 : 1.18);
          this.explorerRig.swingFreeze.scale.setScalar(isFreeze ? 1.18 : 0.0001);
          // Wind-up -> powerful forward slam arc
          const swingArc = u < 0.25 ? -1.45 * (u / 0.25) : -1.45 + 2.85 * ((u - 0.25) / 0.75);
          this.explorerRig.swingPivot.rotation.x = swingArc;
          this.explorerRig.rightArm.rotation.x = swingArc * 0.65;
          if (this.hookLineMesh) this.hookLineMesh.scale.setScalar(0.0001);
          if (this.hookClawGroup) this.hookClawGroup.scale.setScalar(0.0001);
          if (this.phaseTrailMesh) this.phaseTrailMesh.scale.setScalar(0.0001);
          if (this.freezeRingMesh) {
            if (isFreeze && u > 0.3) {
              const ru = (u - 0.3) / 0.7;
              this.freezeRingMesh.position.set(this.activeToolAnim.toX, 0.08, this.activeToolAnim.toZ);
              this.freezeRingMesh.scale.setScalar(0.35 + ru * 2.6);
              (this.freezeRingMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - ru) * 0.85);
            } else {
              this.freezeRingMesh.scale.setScalar(0.0001);
            }
          }
        } else if (this.activeToolAnim.tool === 'hook') {
          this.explorerRig.swingMallet.scale.setScalar(0.0001);
          this.explorerRig.swingFreeze.scale.setScalar(0.0001);
          this.explorerRig.rightArm.rotation.x = -1.35;
          if (this.freezeRingMesh) this.freezeRingMesh.scale.setScalar(0.0001);
          if (this.phaseTrailMesh) this.phaseTrailMesh.scale.setScalar(0.0001);
          // Extend out to target then retract cleanly
          const ext = u < 0.45 ? u / 0.45 : Math.max(0.001, (1 - u) / 0.55);
          const dx = this.activeToolAnim.toX - this.activeToolAnim.fromX;
          const dz = this.activeToolAnim.toZ - this.activeToolAnim.fromZ;
          const dist = Math.max(0.2, Math.hypot(dx, dz) * ext);
          const midX = this.activeToolAnim.fromX + dx * ext * 0.5;
          const midZ = this.activeToolAnim.fromZ + dz * ext * 0.5;
          const angleY = Math.atan2(dx, dz);
          if (this.hookLineMesh) {
            this.hookLineMesh.position.set(midX, 0.52, midZ);
            this.hookLineMesh.rotation.set(Math.PI / 2, 0, -angleY);
            this.hookLineMesh.scale.set(1, dist, 1);
          }
          if (this.hookClawGroup) {
            this.hookClawGroup.position.set(
              this.activeToolAnim.fromX + dx * ext,
              0.52,
              this.activeToolAnim.fromZ + dz * ext,
            );
            this.hookClawGroup.rotation.set(Math.PI / 2, angleY, 0);
            this.hookClawGroup.scale.setScalar(1.05);
          }
        } else if (this.activeToolAnim.tool === 'phase') {
          this.explorerRig.swingMallet.scale.setScalar(0.0001);
          this.explorerRig.swingFreeze.scale.setScalar(0.0001);
          if (this.hookLineMesh) this.hookLineMesh.scale.setScalar(0.0001);
          if (this.hookClawGroup) this.hookClawGroup.scale.setScalar(0.0001);
          if (this.freezeRingMesh) this.freezeRingMesh.scale.setScalar(0.0001);
          if (this.phaseTrailMesh) {
            const dx = this.activeToolAnim.toX - this.activeToolAnim.fromX;
            const dz = this.activeToolAnim.toZ - this.activeToolAnim.fromZ;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.1) {
              const midX = (this.activeToolAnim.fromX + this.activeToolAnim.toX) * 0.5;
              const midZ = (this.activeToolAnim.fromZ + this.activeToolAnim.toZ) * 0.5;
              const angleY = Math.atan2(dx, dz);
              this.phaseTrailMesh.position.set(midX, 0.24, midZ);
              this.phaseTrailMesh.rotation.set(-Math.PI / 2, 0, angleY);
              this.phaseTrailMesh.scale.set(1 - u * 0.45, dist, 1);
              (this.phaseTrailMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - u) * 0.82);
            } else {
              this.phaseTrailMesh.scale.setScalar(0.0001);
            }
          }
        }

        if (this.activeToolAnim.elapsedMs >= this.activeToolAnim.durationMs) {
          this.activeToolAnim = null;
          this.explorerRig.swingMallet.scale.setScalar(0.0001);
          this.explorerRig.swingFreeze.scale.setScalar(0.0001);
          this.explorerRig.swingPivot.rotation.x = 0;
          if (this.hookLineMesh) this.hookLineMesh.scale.setScalar(0.0001);
          if (this.hookClawGroup) this.hookClawGroup.scale.setScalar(0.0001);
          if (this.freezeRingMesh) this.freezeRingMesh.scale.setScalar(0.0001);
          if (this.phaseTrailMesh) this.phaseTrailMesh.scale.setScalar(0.0001);
        }
      } else {
        this.explorerRig.swingMallet.scale.setScalar(0.0001);
        this.explorerRig.swingFreeze.scale.setScalar(0.0001);
        this.explorerRig.swingPivot.rotation.x = 0;
        if (this.hookLineMesh) this.hookLineMesh.scale.setScalar(0.0001);
        if (this.hookClawGroup) this.hookClawGroup.scale.setScalar(0.0001);
        if (this.freezeRingMesh) this.freezeRingMesh.scale.setScalar(0.0001);
        if (this.phaseTrailMesh) this.phaseTrailMesh.scale.setScalar(0.0001);
      }

      // Hit flash emissive feedback (preserving armor emissive when flash finishes)
      const flash = p.hurtFlashMs > 0;
      const armorSpec = getArmorSpec(this.currentArmorId);
      for (const mat of this.explorerRig.hitFlashMaterials) {
        if (flash) {
          mat.emissive.setHex(0xff4444);
          mat.emissiveIntensity = 1.1;
        } else if (mat === this.explorerRig.vestMat) {
          mat.emissive.setHex(armorSpec.emissiveHex);
          mat.emissiveIntensity = armorSpec.emissiveIntensity;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
      // Subtle invulnerability blink
      this.explorerRig.bodyPivot.visible = p.invulnMs <= 0 || Math.floor(p.invulnMs / 75) % 2 === 0;
    }

    // 2. Animate Boulders (smooth roll/fall + 350ms warning rumble shake!)
    for (const b of s.boulders) {
      const mesh = this.boulderMeshes.get(b.id);
      if (!mesh) continue;
      if (b.destroyed) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const dur = b.falling ? BOULDER_FALL_STEP_MS : STEP_ANIM_MS;
      const prog = b.moveTimerMs > 0 ? 1 - b.moveTimerMs / dur : 1;
      let wx = THREE.MathUtils.lerp(this.gridToWorldX(b.prevCol), this.gridToWorldX(b.col), prog);
      let wz = THREE.MathUtils.lerp(this.gridToWorldZ(b.prevRow), this.gridToWorldZ(b.row), prog);

      if (b.rumbleMs > 0) {
        const intensity = 0.04 + (b.rumbleMs / BOULDER_RUMBLE_MS) * 0.085;
        wx += Math.sin(t * 68) * intensity;
        wz += Math.cos(t * 59) * intensity * 0.7;
      }
      mesh.position.set(wx, 0, wz);

      // Roll visually when pushed horizontally or falling
      if (b.moveTimerMs > 0) {
        const dc = b.col - b.prevCol;
        const dr = b.row - b.prevRow;
        mesh.children[1].rotation.z -= dc * dt * 7;
        mesh.children[1].rotation.x += dr * dt * 8;
      }
    }

    // 2b. Animate Pushable Bombs (flashing urgent pulse when armed!)
    for (const bomb of s.bombs) {
      const rig = this.bombRigs.get(bomb.id);
      if (!rig) continue;
      if (bomb.exploded) {
        rig.root.visible = false;
        continue;
      }
      rig.root.visible = true;
      const prog = bomb.moveTimerMs > 0 ? 1 - bomb.moveTimerMs / STEP_ANIM_MS : 1;
      const wx = THREE.MathUtils.lerp(this.gridToWorldX(bomb.prevCol), this.gridToWorldX(bomb.col), prog);
      const wz = THREE.MathUtils.lerp(this.gridToWorldZ(bomb.prevRow), this.gridToWorldZ(bomb.row), prog);
      rig.root.position.set(wx, 0, wz);

      if (bomb.armed) {
        const freq = bomb.fuseTurns <= 1 ? 26 : bomb.fuseTurns === 2 ? 15 : 9;
        const pulse = 0.5 + 0.5 * Math.sin(t * freq);
        rig.bodyMat.emissive.setHex(bomb.fuseTurns <= 1 ? 0xff1e00 : 0xff6b00);
        rig.bodyMat.emissiveIntensity = 0.55 + pulse * 1.45;
        const sPulse = 1 + pulse * (bomb.fuseTurns <= 1 ? 0.13 : 0.06);
        rig.root.scale.set(sPulse, sPulse, sPulse);
        rig.spark.scale.setScalar(0.8 + pulse * 0.65);
        rig.spark.rotation.y = t * 14;
      } else {
        rig.bodyMat.emissive.setHex(0x000000);
        rig.bodyMat.emissiveIntensity = 0;
        rig.root.scale.set(1, 1, 1);
        rig.spark.scale.setScalar(0.0001);
      }
    }

    // 3. Animate Enemies (Snakes, Fast Red Spiders, Animated Suits of Armor) + Freeze Ice Cube
    for (const e of s.enemies) {
      const rig = this.enemyRigs.get(e.id);
      if (!rig) continue;
      if (!e.alive) {
        rig.iceCube.scale.setScalar(0.0001);
        if (e.deathTimerMs > 0) {
          const frac = e.deathTimerMs / 450;
          rig.root.scale.set(1 + (1 - frac) * 0.5, frac * 0.4, 1 + (1 - frac) * 0.5);
          rig.root.visible = true;
        } else {
          rig.root.visible = false;
        }
        continue;
      }
      const moveDur =
        e.kind === 'red_spider'
          ? RED_SPIDER_PATROL_MS * 0.6
          : e.kind === 'yellow_spider'
            ? YELLOW_SPIDER_PATROL_MS * 0.55
            : e.kind === 'red_snake'
              ? RED_SNAKE_PATROL_MS * 0.55
              : e.kind === 'armor_knight'
                ? KNIGHT_CHASE_MS * 0.45
                : SNAKE_PATROL_MS * 0.37;
      const prog = e.moveTimerMs > 0 ? Math.min(1, 1 - e.moveTimerMs / Math.max(120, moveDur)) : 1;
      const wx = THREE.MathUtils.lerp(this.gridToWorldX(e.prevCol), this.gridToWorldX(e.col), prog);
      const wz = THREE.MathUtils.lerp(this.gridToWorldZ(e.prevRow), this.gridToWorldZ(e.row), prog);
      rig.root.position.set(wx, 0, wz);
      rig.root.rotation.y = facingToYaw(e.dir);

      const isFrozen = e.frozenTurns > 0;
      rig.iceCube.scale.setScalar(isFrozen ? 1 : 0.0001);

      if (!isFrozen) {
        if ((rig.kind === 'snake' || rig.kind === 'red_snake') && rig.segments && rig.hoodGroup) {
          const speedMult = rig.kind === 'red_snake' ? 1.35 : 1;
          rig.segments.forEach((seg, idx) => {
            seg.position.x = Math.sin(t * 8.5 * speedMult - idx * 0.9) * 0.09;
          });
          rig.hoodGroup.position.y = 0.32 + Math.sin(t * 6 * speedMult) * 0.03;
        } else if ((rig.kind === 'red_spider' || rig.kind === 'yellow_spider') && rig.legs && rig.bodyGroup) {
          const speedMult = rig.kind === 'red_spider' ? 1.15 : 0.85;
          rig.bodyGroup.position.y = Math.abs(Math.sin(t * 16 * speedMult)) * 0.04;
          rig.legs.forEach((leg, idx) => {
            leg.rotation.x = Math.sin(t * 20 * speedMult + idx * 1.4) * 0.32;
          });
        } else if (rig.kind === 'armor_knight' && rig.bodyGroup) {
          if (e.awake) {
            rig.bodyGroup.position.y = Math.abs(Math.sin(t * 8.5)) * 0.055;
            rig.bodyGroup.rotation.z = Math.sin(t * 8.5) * 0.05;
            if (rig.eyeMat) {
              rig.eyeMat.emissive.setHex(0xff1e2d);
              rig.eyeMat.emissiveIntensity = 2.4 + Math.sin(t * 12) * 0.5;
            }
          } else {
            rig.bodyGroup.position.y = 0;
            rig.bodyGroup.rotation.z = 0;
            if (rig.eyeMat) {
              rig.eyeMat.emissive.setHex(0x000000);
              rig.eyeMat.emissiveIntensity = 0;
            }
          }
        }
      }
    }

    // 4. Animate Rotating Diamonds, Rubies, and Keys
    this.pickupMeshes.forEach((group, id) => {
      if (!group.visible) return;
      const spinner = group.children[1];
      if (!spinner) return;
      const phase = id.length * 0.7;
      spinner.rotation.y = t * 2.1 + phase;
      spinner.position.y = 0.48 + Math.sin(t * 3.1 + phase) * 0.08;
    });

    // 5. Animate Pressure Plates & Iron Spike Gates
    this.plateMeshes.forEach((plate, key) => {
      const [r, c] = key.split(',').map(Number);
      const pressed =
        s.boulders.some((b) => b.row === r && b.col === c) ||
        (s.player.row === r && s.player.col === c);
      const targetY = pressed ? 0.025 : 0.068;
      plate.pad.position.y += (targetY - plate.pad.position.y) * (1 - Math.exp(-16 * dt));
      plate.padMat.emissive.setHex(pressed ? 0x34d399 : 0x5c3208);
      plate.padMat.emissiveIntensity = pressed ? 0.85 : 0.25;
    });

    this.gateRigs.forEach((gate) => {
      const targetY = s.gatesOpen ? 0.88 : 0;
      gate.barsGroup.position.y += (targetY - gate.barsGroup.position.y) * (1 - Math.exp(-12 * dt));
    });

    // 6. Animate Retracting Floor Spikes with crisp Warning Telegraph
    const spikePhase = this.engine.getSpikePhase();
    this.spikeRigs.forEach((rig) => {
      const targetY = spikePhase === 'extended' ? 0.02 : spikePhase === 'warning' ? -0.22 : -0.38;
      rig.spikesGroup.position.y += (targetY - rig.spikesGroup.position.y) * (1 - Math.exp(-22 * dt));
      if (spikePhase === 'warning') {
        const pulse = 0.6 + Math.sin(t * 32) * 0.4;
        rig.warningMat.emissive.setHex(0xff551a);
        rig.warningMat.emissiveIntensity = pulse * 1.4;
        rig.spikesGroup.position.x = Math.sin(t * 60) * 0.02;
      } else if (spikePhase === 'extended') {
        rig.warningMat.emissive.setHex(0xd91c36);
        rig.warningMat.emissiveIntensity = 0.7;
        rig.spikesGroup.position.x = 0;
      } else {
        rig.warningMat.emissive.setHex(0x000000);
        rig.warningMat.emissiveIntensity = 0;
        rig.spikesGroup.position.x = 0;
      }
    });

    // 6b. Animate Switch Levers, Amber/Indigo Crystal Gates & Paired Teleporter Runes
    const isAmberActive = s.switchPolarity === 'amber';
    const leverTargetRot = isAmberActive ? -0.52 : 0.52;
    const leverColor = isAmberActive ? 0xfbbf24 : 0x818cf8;
    const leverEmissive = isAmberActive ? 0xf59e0b : 0x4f46e5;
    this.switchLeverRigs.forEach((rig) => {
      rig.handlePivot.rotation.z += (leverTargetRot - rig.handlePivot.rotation.z) * (1 - Math.exp(-16 * dt));
      rig.orbMat.color.setHex(leverColor);
      rig.orbMat.emissive.setHex(leverEmissive);
      rig.ringMat.color.setHex(leverColor);
      rig.ringMat.emissive.setHex(leverEmissive);
    });

    this.colorGateRigs.forEach((rig) => {
      const closed = rig.polarity === s.switchPolarity;
      const targetY = closed ? 0 : -0.92;
      rig.barrierGroup.position.y += (targetY - rig.barrierGroup.position.y) * (1 - Math.exp(-14 * dt));
      rig.crystalMat.emissiveIntensity = closed ? 1.15 + Math.sin(t * 5) * 0.2 : 0.2;
      rig.crystalMat.opacity = closed ? 0.92 : 0.25;
    });

    this.teleporterRigs.forEach((rig, key) => {
      const phase = key.length * 0.5;
      rig.outerRing.rotation.z = t * 1.9 + phase;
      rig.innerRing.rotation.z = -t * 3.1 - phase;
      rig.crystal.rotation.y = t * 2.6 + phase;
      rig.crystal.position.y = 0.34 + Math.sin(t * 3.5 + phase) * 0.06;
    });

    // 6c. Animate Wall Dart Turrets & Pooled Dart Projectiles
    for (const turret of s.turrets) {
      const rig = this.turretRigs.get(turret.id);
      if (!rig) continue;
      const frozen = turret.frozenTurns > 0;
      rig.iceCube.scale.setScalar(frozen ? 1 : 0.0001);
      if (frozen) {
        rig.irisMat.emissive.setHex(0x06b6d4);
        rig.irisMat.emissiveIntensity = 0.25;
      } else {
        const charging = turret.cycleMs >= DART_CYCLE_MS - DART_WARN_MS;
        rig.irisMat.emissive.setHex(charging ? 0xff2200 : 0xef4444);
        rig.irisMat.emissiveIntensity = charging ? 1.8 + Math.sin(t * 38) * 0.8 : 0.35;
      }
    }
    for (let i = 0; i < this.dartMeshPool.length; i++) {
      const mesh = this.dartMeshPool[i];
      const dart = s.darts[i];
      if (!dart || !dart.active) {
        mesh.scale.setScalar(0.0001);
        continue;
      }
      const prog = Math.max(0, Math.min(1, 1 - dart.stepTimerMs / DART_STEP_MS));
      const wx = THREE.MathUtils.lerp(this.gridToWorldX(dart.prevCol), this.gridToWorldX(dart.col), prog);
      const wz = THREE.MathUtils.lerp(this.gridToWorldZ(dart.prevRow), this.gridToWorldZ(dart.row), prog);
      mesh.position.set(wx, 0.48, wz);
      mesh.rotation.y = facingToYaw(dart.dir);
      mesh.scale.setScalar(1);
    }

    // 6d. Animate Sweeping Fire Vents (readable safe -> warning pulse -> active 2-tile flame jet)
    for (const vent of s.fireVents) {
      const rig = this.fireVentRigs.get(vent.id);
      if (!rig) continue;
      const frozen = vent.frozenTurns > 0;
      rig.iceCube.scale.setScalar(frozen ? 1 : 0.0001);
      if (frozen) {
        rig.flameGroup.scale.setScalar(0.0001);
        rig.emberMat.emissive.setHex(0x0284c7);
        rig.emberMat.emissiveIntensity = 0.35;
      } else if (vent.phase === 'active') {
        const jetLen = Math.max(0.5, this.engine.getFireVentJetTiles(vent).length);
        const flicker = 0.92 + Math.sin(t * 36) * 0.12;
        rig.flameGroup.scale.set(flicker, flicker, jetLen * (0.94 + Math.cos(t * 28) * 0.08));
        rig.emberMat.emissive.setHex(0xff3d00);
        rig.emberMat.emissiveIntensity = 2.4;
      } else if (vent.phase === 'warning') {
        const pulse = 0.55 + 0.45 * Math.sin(t * 26);
        rig.flameGroup.scale.set(0.42 * pulse, 0.42 * pulse, 0.36);
        rig.emberMat.emissive.setHex(0xf97316);
        rig.emberMat.emissiveIntensity = 1.1 + pulse * 1.1;
      } else {
        rig.flameGroup.scale.setScalar(0.0001);
        rig.emberMat.emissive.setHex(0x9a3412);
        rig.emberMat.emissiveIntensity = 0.45;
      }
    }

    // 6e. Animate Temple Guardian Bosses (facing, attack windup/slam, Crystal Seals, & 3D Hazard Tiles)
    if (this.bossRig && s.boss) {
      if (s.boss.defeated) {
        this.bossRig.root.visible = false;
        for (const slot of this.bossHazardPool) {
          slot.root.scale.setScalar(0.0001);
        }
      } else {
        this.bossRig.root.visible = true;
        const boss = s.boss;
        const maxSeals = Math.max(1, boss.maxSeals);
        const stateProgress =
          boss.attackDurationMs > 0
            ? 1 - Math.max(0, Math.min(1, boss.attackTimerMs / boss.attackDurationMs))
            : 0;

        // Track explorer smoothly when awake
        if (boss.awake) {
          const dx = this.gridToWorldX(s.player.col) - this.gridToWorldX(boss.col);
          const dz = this.gridToWorldZ(s.player.row) - this.gridToWorldZ(boss.row);
          if (dx * dx + dz * dz > 0.01) {
            const targetYaw = Math.atan2(dx, dz);
            const delta = Math.atan2(
              Math.sin(targetYaw - this.bossRig.bodyGroup.rotation.y),
              Math.cos(targetYaw - this.bossRig.bodyGroup.rotation.y),
            );
            this.bossRig.bodyGroup.rotation.y += delta * Math.min(1, dt * 8);
          }
        }

        // Expressive combat telegraph / strike / stunned animation
        let hoverY = Math.sin(t * 2.6) * 0.05;
        let pauldronSpread = 0;
        let pauldronLift = 0;
        let wobbleZ = 0;
        let sealSpinMult = 1;

        if (boss.attackState === 'telegraph') {
          hoverY = 0.08 + stateProgress * 0.28 + Math.sin(t * 28) * 0.025;
          pauldronSpread = 0.08 + stateProgress * 0.16;
          pauldronLift = 0.12 + stateProgress * 0.18;
          sealSpinMult = 2.6;
        } else if (boss.attackState === 'strike') {
          const slam = 1 - stateProgress;
          hoverY = -0.12 * slam;
          pauldronSpread = 0.18 * slam;
          pauldronLift = -0.14 * slam;
          sealSpinMult = 3.2;
        } else if (boss.attackState === 'stunned') {
          hoverY = -0.09;
          wobbleZ = Math.sin(t * 26) * 0.09;
          sealSpinMult = 0.35;
        }

        this.bossRig.bodyGroup.position.y = hoverY;
        this.bossRig.bodyGroup.rotation.z = wobbleZ;
        this.bossRig.leftPauldron.position.x = -0.52 - pauldronSpread;
        this.bossRig.rightPauldron.position.x = 0.52 + pauldronSpread;
        this.bossRig.leftPauldron.position.y = 0.96 + pauldronLift + Math.sin(t * 3.4) * 0.07;
        this.bossRig.rightPauldron.position.y = 0.96 + pauldronLift + Math.cos(t * 3.4) * 0.07;
        const fury = isBossInFury(boss.archetype, boss.sealsRemaining, boss.defeated);
        this.bossRig.sealsPivot.rotation.y +=
          dt * (1.2 + (maxSeals - boss.sealsRemaining) * 0.35) * sealSpinMult * (fury ? 1.55 : 1);

        // Display remaining orbiting Crystal Seals proportionally to remaining HP
        const totalSeals = this.bossRig.seals.length;
        const activeCount = Math.max(
          boss.sealsRemaining > 0 ? 1 : 0,
          Math.ceil((boss.sealsRemaining / maxSeals) * totalSeals),
        );
        this.bossRig.seals.forEach((gem, idx) => {
          const alive = idx >= totalSeals - activeCount;
          gem.scale.setScalar(alive ? 1 : 0.0001);
          if (alive) {
            gem.rotation.y = t * (fury ? 5.2 : 3.2) + idx;
            gem.position.y = Math.sin(t * (fury ? 6.4 : 4.2) + idx * 2) * 0.09;
          }
        });

        const flash = boss.hitFlashMs > 0;
        if (flash) {
          this.bossRig.armorMat.emissive.setHex(0xffffff);
          this.bossRig.armorMat.emissiveIntensity = 0.9;
        } else if (boss.attackState === 'telegraph') {
          const chargePulse = 0.25 + stateProgress * 0.55 + Math.sin(t * 24) * 0.12;
          this.bossRig.armorMat.emissive.setHex(0xf43f5e);
          this.bossRig.armorMat.emissiveIntensity = Math.max(0.1, chargePulse);
        } else if (boss.attackState === 'strike') {
          this.bossRig.armorMat.emissive.setHex(0xfde047);
          this.bossRig.armorMat.emissiveIntensity = 0.85 * (1 - stateProgress);
        } else if (fury) {
          this.bossRig.armorMat.emissive.setHex(0xe11d48);
          this.bossRig.armorMat.emissiveIntensity = 0.22 + Math.sin(t * 9) * 0.12;
        } else {
          this.bossRig.armorMat.emissive.setHex(0x000000);
          this.bossRig.armorMat.emissiveIntensity = 0;
        }

        if (boss.vulnerable) {
          const guarded = boss.coreGuardMs > 0;
          this.bossRig.coreMat.color.setHex(guarded ? 0xfbbf24 : 0x67e8f9);
          this.bossRig.coreMat.emissive.setHex(guarded ? 0xf97316 : 0x22d3ee);
          this.bossRig.coreMat.emissiveIntensity = 2.6 + Math.sin(t * 14) * 0.6;
          (this.bossRig.vulnerableRing.material as THREE.MeshBasicMaterial).color.setHex(
            guarded ? 0xf97316 : 0x38bdf8,
          );
          this.bossRig.vulnerableRing.scale.setScalar(1.0 + Math.sin(t * 8) * 0.08);
          this.bossRig.vulnerableRing.rotation.z = t * (guarded ? -3.2 : 2.2);
        } else {
          const baseCore =
            boss.archetype === 'serpent_idol'
              ? [0x34d399, 0x059669]
              : boss.archetype === 'citadel_warden'
                ? [0xfb7185, 0xe11d48]
                : boss.archetype === 'frost_leviathan'
                  ? [0x38bdf8, 0x0284c7]
                  : [0xffa94d, 0xf97316];
          this.bossRig.coreMat.color.setHex(baseCore[0]);
          this.bossRig.coreMat.emissive.setHex(baseCore[1]);
          this.bossRig.coreMat.emissiveIntensity =
            boss.attackState === 'telegraph' ? 2.8 + stateProgress * 1.4 : 1.6 + Math.sin(t * 5) * 0.3;
          this.bossRig.vulnerableRing.scale.setScalar(0.0001);
        }

        // Update pooled 3D Boss Telegraph & Shockwave Strike arena tiles
        const telegraphHex =
          boss.archetype === 'serpent_idol'
            ? 0x10b981
            : boss.archetype === 'citadel_warden'
              ? 0xf43f5e
              : boss.archetype === 'frost_leviathan'
                ? 0x38bdf8
                : 0xf97316;
        const strikeHex =
          boss.archetype === 'serpent_idol'
            ? 0xa3e635
            : boss.archetype === 'citadel_warden'
              ? 0xfde047
              : boss.archetype === 'frost_leviathan'
                ? 0xe0f2fe
                : 0xfef08a;

        const showHazards =
          (boss.attackState === 'telegraph' || boss.attackState === 'strike') &&
          boss.telegraphTiles.length > 0;

        for (let i = 0; i < this.bossHazardPool.length; i++) {
          const slot = this.bossHazardPool[i];
          if (!showHazards || i >= boss.telegraphTiles.length) {
            slot.root.scale.setScalar(0.0001);
            continue;
          }
          const tile = boss.telegraphTiles[i];
          slot.root.position.set(this.gridToWorldX(tile.col), 0, this.gridToWorldZ(tile.row));
          slot.root.scale.setScalar(1);

          if (boss.attackState === 'telegraph') {
            const flashPulse = Math.sin(t * (14 + stateProgress * 18)) * 0.14;
            slot.plateMat.color.setHex(0xef4444);
            slot.plateMat.opacity = Math.min(0.82, 0.28 + stateProgress * 0.42 + flashPulse);
            slot.ringMat.color.setHex(stateProgress > 0.72 ? 0xfef08a : telegraphHex);
            slot.ringMat.opacity = 0.78 + stateProgress * 0.2;
            slot.ring.scale.setScalar(0.62 + stateProgress * 0.4);
            slot.pillarMat.color.setHex(telegraphHex);
            slot.pillarMat.opacity = 0.16 + stateProgress * 0.28;
            slot.pillar.scale.set(
              0.32 + stateProgress * 0.28,
              0.15 + stateProgress * 0.65,
              0.32 + stateProgress * 0.28,
            );
          } else {
            // Active shockwave eruption pillar!
            const erupt = Math.sin(Math.min(1, stateProgress) * Math.PI);
            const fade = Math.max(0, 1 - stateProgress * 0.72);
            slot.plateMat.color.setHex(strikeHex);
            slot.plateMat.opacity = 0.86 * fade;
            slot.ringMat.color.setHex(0xffffff);
            slot.ringMat.opacity = 0.9 * (1 - stateProgress);
            slot.ring.scale.setScalar(1.0 + stateProgress * 0.48);
            slot.pillarMat.color.setHex(strikeHex);
            slot.pillarMat.opacity = 0.9 * fade;
            slot.pillar.scale.set(
              0.88 * (1 - stateProgress * 0.28),
              0.25 + erupt * 2.5,
              0.88 * (1 - stateProgress * 0.28),
            );
          }
        }
      }
    }

    // 7. Animate Wall Torches & Snap 4 Dynamic PointLights to Nearest Torches Around Explorer
    for (const torch of this.wallTorches) {
      const flick = 0.86 + Math.sin(t * 13 + torch.phase) * 0.12 + Math.cos(t * 23 + torch.phase) * 0.06;
      torch.flame.scale.set(0.85 * flick, 1.4 * flick, 0.85 * flick);
    }
    if (this.dynamicTorchLights.length > 0 && this.wallTorches.length > 0) {
      const lx = this.camLook.x;
      const lz = this.camLook.z;
      const nearest = this.wallTorches
        .map((torch) => ({
          torch,
          d2: (torch.wx - lx) * (torch.wx - lx) + (torch.wz - lz) * (torch.wz - lz),
        }))
        .sort((a, b) => a.d2 - b.d2);
      for (let i = 0; i < this.dynamicTorchLights.length; i++) {
        const entry = nearest[i];
        if (!entry) continue;
        const pl = this.dynamicTorchLights[i];
        const flick =
          0.86 + Math.sin(t * 13 + entry.torch.phase) * 0.12 + Math.cos(t * 23 + entry.torch.phase) * 0.06;
        pl.position.set(entry.torch.wx, 1.08, entry.torch.wz + 0.14);
        pl.intensity = 3.2 * flick;
      }
    }

    // Smoothly hinge Treasure Chest lids open without abrupt snapping
    this.chestRigs.forEach((chest) => {
      if (Math.abs(chest.targetLidAngle - chest.currentLidAngle) > 0.002) {
        chest.currentLidAngle += (chest.targetLidAngle - chest.currentLidAngle) * (1 - Math.exp(-13 * dt));
        chest.lidPivot.rotation.x = chest.currentLidAngle;
      }
    });

    // Smoothly ignite Checkpoint Statues via scale tween + single pooled checkpointGlowLight (ZERO shader recompile!)
    let nearestLitRig: CheckpointRig | null = null;
    let nearestLitDist2 = Infinity;
    this.checkpointRigs.forEach((rig, key) => {
      const isLit = s.activatedCheckpoints.includes(key);
      const target = isLit ? 1 : 0;
      rig.litAmount += (target - rig.litAmount) * (1 - Math.exp(-10 * dt));
      if (rig.litAmount < 0.002 && !isLit) {
        rig.litAmount = 0;
        rig.flameGroup.scale.setScalar(0.0001);
      } else {
        const flick = 0.88 + Math.sin(t * 14) * 0.14;
        const amt = rig.litAmount;
        rig.flameGroup.scale.set(
          Math.max(0.0001, amt * flick),
          Math.max(0.0001, amt * (0.9 + flick * 0.2)),
          Math.max(0.0001, amt * flick),
        );
        const dx = rig.root.position.x - this.camLook.x;
        const dz = rig.root.position.z - this.camLook.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < nearestLitDist2) {
          nearestLitDist2 = d2;
          nearestLitRig = rig;
        }
      }
    });
    if (this.checkpointGlowLight) {
      if (nearestLitRig) {
        const litRig = nearestLitRig as CheckpointRig;
        const flick = 0.88 + Math.sin(t * 14) * 0.14;
        this.checkpointGlowLight.position.set(litRig.root.position.x, 1.15, litRig.root.position.z);
        this.checkpointGlowLight.intensity = litRig.litAmount * 2.8 * flick;
      } else {
        this.checkpointGlowLight.intensity = 0;
      }
    }

    // 8. Animate Exit Portal
    if (this.portalRig) {
      const open = s.portalOpen;
      const vMat = this.portalRig.vortex.material as THREE.MeshStandardMaterial;
      const targetOp = open ? 0.86 : 0.14;
      vMat.opacity += (targetOp - vMat.opacity) * (1 - Math.exp(-6 * dt));
      this.portalRig.innerRing.rotation.z = t * (open ? 2.8 : 0.4);
      this.portalRig.vortex.rotation.z = -t * (open ? 3.5 : 0.3);
      this.portalRig.light.intensity = open ? 2.6 + Math.sin(t * 5) * 0.5 : 0.35;
      const pulseScale = open ? 1 + Math.sin(t * 4.5) * 0.07 : 0.88;
      this.portalRig.vortex.scale.setScalar(pulseScale);
    }

    // 9. Update Pooled Particles (Zero GC)
    let anyParticleActive = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticleActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.px += p.vx * dt;
      p.py = Math.max(0.04, p.py + p.vy * dt);
      p.pz += p.vz * dt;
      const frac = 1 - p.life / p.maxLife;
      const sVal = p.size * frac;
      _vec3.set(p.px, p.py, p.pz);
      _scale3.set(sVal, sVal, sVal);
      _quat.setFromAxisAngle(_vec3.set(0, 1, 0), p.life * 8);
      _vec3.set(p.px, p.py, p.pz);
      _mat4.compose(_vec3, _quat, _scale3);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyParticleActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }

    // 9b. Update Ambient 3D Particles (Dust Motes, Magical Relic Sparkles, Obsidian Caldera Steam)
    for (let i = 0; i < this.relicAnchors.length; i++) {
      const anchor = this.relicAnchors[i];
      if (anchor.isPortal) {
        anchor.active = s.portalOpen;
      } else if (anchor.pickupIdx >= 0 && anchor.pickupIdx < s.pickups.length) {
        const pickup = s.pickups[anchor.pickupIdx];
        anchor.active = !pickup.collected;
        if (!pickup.collected) {
          anchor.wx = this.gridToWorldX(pickup.col);
          anchor.wz = this.gridToWorldZ(pickup.row);
        }
      }
    }
    this.ambientParticles.update(dt, t, this.camLook.x, this.camLook.z, this.relicAnchors);

    // 10. Smooth Scrolling Adventure Camera Follow + Dynamic Shadow Frustum + Atmospheric Fog
    this.computeCameraTarget(_camDesiredPos, _camDesiredLook, t);

    const dampFactor = 1 - Math.exp(-7.5 * dt);
    this.camPos.lerp(_camDesiredPos, dampFactor);
    this.camLook.lerp(_camDesiredLook, dampFactor);

    // Keep directional shadow frustum centered around active ~11x8 exploration window
    this.dirLight.position.set(this.camLook.x + 6.5, 14.5, this.camLook.z + 7.5);
    this.dirLight.target.position.copy(this.camLook);

    // Keep atmospheric fog tuned to current camera distance so distant rooms fade softly into darkness
    if (this.scene.fog instanceof THREE.Fog) {
      const camDist = this.camPos.distanceTo(this.camLook);
      this.scene.fog.near = camDist + 1.8;
      this.scene.fog.far = camDist + 13.5;
    }

    // Apply decaying trauma * trauma camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.trauma > 0) {
      const mag = this.trauma * this.trauma * 0.36;
      shakeX = Math.sin(t * 53) * mag;
      shakeY = Math.cos(t * 61) * mag;
      this.trauma = Math.max(0, this.trauma - dt * 2.4);
    }

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.clearLevelGroup();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.ambientParticles.dispose();
    this.audio.dispose();
    this.shadowTex.dispose();
    this.envTex?.dispose();
    this.renderer.dispose();
    this.container.innerHTML = '';
  }
}
