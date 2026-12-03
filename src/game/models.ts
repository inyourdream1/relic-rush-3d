import * as THREE from 'three';
import { getArmorSpec } from './storage';
import {
  ArmorId,
  BiomeId,
  BossArchetype,
  Direction,
  EnemyKind,
  KeyColor,
  SwitchPolarity,
  ToolId,
} from './types';

export interface ExplorerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  lanternGroup: THREE.Group;
  lanternFlame: THREE.Mesh;
  lanternLight: THREE.PointLight;
  vestMat: THREE.MeshStandardMaterial;
  tunicMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  pauldronL: THREE.Mesh;
  pauldronR: THREE.Mesh;
  crystalCollar: THREE.Mesh;
  swingPivot: THREE.Group;
  swingMallet: THREE.Group;
  swingFreeze: THREE.Group;
  heldRelicAnchor: THREE.Group;
  relicHalo: THREE.Mesh;
  heldRuby: THREE.Group;
  heldDiamond: THREE.Group;
  heldKey: THREE.Group;
  heldMallet: THREE.Group;
  heldHook: THREE.Group;
  heldFreeze: THREE.Group;
  heldPhase: THREE.Group;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
}

export interface ChestRig {
  root: THREE.Group;
  lidPivot: THREE.Group;
  rubyGem: THREE.Group;
  currentLidAngle: number;
  targetLidAngle: number;
}

export interface CheckpointRig {
  root: THREE.Group;
  flameGroup: THREE.Group;
  litAmount: number;
}

export interface PortalRig {
  root: THREE.Group;
  vortex: THREE.Mesh;
  innerRing: THREE.Mesh;
  light: THREE.PointLight;
}

export interface SpikeRig {
  root: THREE.Group;
  spikesGroup: THREE.Group;
  warningPlate: THREE.Mesh;
  warningMat: THREE.MeshStandardMaterial;
}

export interface GateRig {
  root: THREE.Group;
  barsGroup: THREE.Group;
}

export interface EnemyRig {
  kind: EnemyKind;
  root: THREE.Group;
  segments?: THREE.Mesh[];
  hoodGroup?: THREE.Group;
  legs?: THREE.Mesh[];
  bodyGroup?: THREE.Group;
  eyeMat?: THREE.MeshStandardMaterial;
  iceCube: THREE.Mesh;
}

export type SnakeRig = EnemyRig;

export interface BombRig {
  root: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  spark: THREE.Mesh;
}

export function buildToolPropMesh(tool: ToolId): THREE.Group {
  const g = new THREE.Group();
  if (tool === 'mallet') {
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x6b3f1d, roughness: 0.72, metalness: 0.1 });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      emissive: 0x854d0e,
      emissiveIntensity: 0.4,
      roughness: 0.25,
      metalness: 0.82,
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.62, 8), handleMat);
    shaft.position.y = 0.22;
    g.add(shaft);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.2), headMat);
    head.position.y = 0.52;
    head.castShadow = true;
    g.add(head);
    const runeBand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.22), runeMat);
    runeBand.position.y = 0.52;
    g.add(runeBand);
  } else if (tool === 'hook') {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.88,
    });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45, metalness: 0.65 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 8), gripMat);
    shaft.position.y = 0.18;
    g.add(shaft);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12), steelMat);
    ring.position.y = -0.05;
    g.add(ring);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 6), steelMat);
      prong.position.set(Math.cos(ang) * 0.13, 0.42, Math.sin(ang) * 0.13);
      prong.rotation.z = -Math.cos(ang) * 0.65;
      prong.rotation.x = Math.sin(ang) * 0.65;
      g.add(prong);
    }
  } else if (tool === 'freeze') {
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.72 });
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.25,
      roughness: 0.1,
      metalness: 0.3,
      flatShading: true,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.64, 8), shaftMat);
    shaft.position.y = 0.22;
    g.add(shaft);
    const crystalHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), iceMat);
    crystalHead.scale.set(1.35, 0.85, 0.85);
    crystalHead.position.y = 0.54;
    g.add(crystalHead);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 10), iceMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.4;
    g.add(collar);
  } else {
    // Winged Spectral Phase Boots (pair of violet-silver greaves with cyan glowing soles & mercury wings)
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x6d28d9,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.55,
      roughness: 0.28,
      metalness: 0.65,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35,
      roughness: 0.15,
      metalness: 0.5,
    });
    for (const side of [-1, 1]) {
      const boot = new THREE.Group();
      boot.position.set(side * 0.14, 0.18, 0);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.24, 8), bootMat);
      cuff.position.y = 0.08;
      boot.add(cuff);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.24), bootMat);
      foot.position.set(0, -0.05, 0.05);
      boot.add(foot);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.03, 0.25), wingMat);
      sole.position.set(0, -0.1, 0.05);
      boot.add(sole);
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 4), wingMat);
      wing.position.set(side * 0.09, 0.11, -0.06);
      wing.rotation.z = side * -0.9;
      wing.rotation.x = -0.5;
      boot.add(wing);
      g.add(boot);
    }
  }
  return g;
}

export function applyExplorerArmor(rig: ExplorerRig, armorId: ArmorId): void {
  const spec = getArmorSpec(armorId);
  rig.vestMat.color.setHex(spec.vestHex);
  rig.vestMat.emissive.setHex(spec.emissiveHex);
  rig.vestMat.emissiveIntensity = spec.emissiveIntensity;
  rig.vestMat.metalness = spec.metalness;
  rig.vestMat.roughness = spec.roughness;
  rig.vestMat.needsUpdate = true;

  rig.tunicMat.color.setHex(spec.tunicHex);
  rig.tunicMat.needsUpdate = true;

  rig.trimMat.color.setHex(spec.trimColorNum);
  rig.trimMat.emissive.setHex(armorId === 'crystal' ? 0x22d3ee : armorId === 'mithril' ? 0x38bdf8 : 0x000000);
  rig.trimMat.emissiveIntensity = armorId === 'crystal' ? 1.15 : armorId === 'mithril' ? 0.55 : 0.12;
  rig.trimMat.needsUpdate = true;

  const hasPauldrons = armorId !== 'explorer';
  rig.pauldronL.scale.setScalar(hasPauldrons ? 1 : 0.0001);
  rig.pauldronR.scale.setScalar(hasPauldrons ? 1 : 0.0001);

  const hasCrystalCollar = armorId === 'magical' || armorId === 'mithril' || armorId === 'crystal';
  rig.crystalCollar.scale.setScalar(hasCrystalCollar ? 1 : 0.0001);
}

export function keyColorHex(color: KeyColor): number {
  if (color === 'bronze') return 0xd97736;
  if (color === 'silver') return 0xd8e4f0;
  return 0xffc83d;
}

export function makeShadowDisc(shadowTex: THREE.CanvasTexture, radius = 0.42): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 18);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.018;
  return mesh;
}

export function buildExplorerMesh(shadowTex: THREE.CanvasTexture): ExplorerRig {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, 0.44));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.85, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x4b5340, roughness: 0.82, metalness: 0.02 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: 0xd9c298, roughness: 0.78, metalness: 0.04 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x7c4627, roughness: 0.72, metalness: 0.08 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0c29e, roughness: 0.65, metalness: 0.02 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x6b3e22, roughness: 0.82, metalness: 0.04 });
  const hatBandMat = new THREE.MeshStandardMaterial({ color: 0xc98a2c, roughness: 0.35, metalness: 0.45 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.28, metalness: 0.82 });
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xfff0a6,
    emissive: 0xff922b,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  // Legs (articulated at hip)
  const legGeo = new THREE.CapsuleGeometry(0.08, 0.14, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.11, 0.18, 0);
  leftLeg.castShadow = true;
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.11, 0.18, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(rightLeg);

  // Boots
  const bootGeo = new THREE.BoxGeometry(0.14, 0.1, 0.2);
  const leftBoot = new THREE.Mesh(bootGeo, bootMat);
  leftBoot.position.set(0, -0.11, 0.03);
  leftLeg.add(leftBoot);
  const rightBoot = new THREE.Mesh(bootGeo, bootMat);
  rightBoot.position.set(0, -0.11, 0.03);
  rightLeg.add(rightBoot);

  // Torso (tunic + explorer vest)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.36, 12), tunicMat);
  torso.position.set(0, 0.46, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.23, 0.3, 12), vestMat);
  vest.position.set(0, 0.47, -0.005);
  vest.castShadow = true;
  bodyPivot.add(vest);

  // Armor Shoulder Pauldrons & Collar Trim (visible when Chain Vest / Magical Suit / Mithril / Crystal equipped!)
  const pauldronGeo = new THREE.SphereGeometry(0.115, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65);
  const pauldronL = new THREE.Mesh(pauldronGeo, vestMat);
  pauldronL.position.set(-0.24, 0.6, 0.01);
  pauldronL.rotation.z = 0.35;
  pauldronL.scale.setScalar(0.0001);
  bodyPivot.add(pauldronL);

  const pauldronR = new THREE.Mesh(pauldronGeo, vestMat);
  pauldronR.position.set(0.24, 0.6, 0.01);
  pauldronR.rotation.z = -0.35;
  pauldronR.scale.setScalar(0.0001);
  bodyPivot.add(pauldronR);

  const crystalCollar = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.036, 7, 14), hatBandMat);
  crystalCollar.rotation.x = Math.PI / 2;
  crystalCollar.position.set(0, 0.62, 0);
  crystalCollar.scale.setScalar(0.0001);
  bodyPivot.add(crystalCollar);

  // Leather Satchel on back/hip + buckle
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.14), bootMat);
  satchel.position.set(0, 0.45, -0.2);
  satchel.castShadow = true;
  bodyPivot.add(satchel);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), hatBandMat);
  buckle.position.set(0, 0.45, -0.27);
  bodyPivot.add(buckle);

  // Head + expressive eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), skinMat);
  head.position.set(0, 0.77, 0);
  head.castShadow = true;
  bodyPivot.add(head);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1b1614, roughness: 0.2 });
  const eyeGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.065, 0.79, 0.155);
  bodyPivot.add(eyeL);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.065, 0.79, 0.155);
  bodyPivot.add(eyeR);

  // Wide-brim Adventure Hat (brim + crown + brass-accent band)
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.9, -0.01);
  hatGroup.rotation.x = -0.08;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.04, 18), hatMat);
  brim.castShadow = true;
  hatGroup.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.2, 14), hatMat);
  crown.position.y = 0.1;
  crown.castShadow = true;
  hatGroup.add(crown);

  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.215, 0.045, 14), hatBandMat);
  hatBand.position.y = 0.035;
  hatGroup.add(hatBand);
  bodyPivot.add(hatGroup);

  // Articulated Arms + Explorer Hands (clearly visible when raised overhead holding a relic!)
  const armGeo = new THREE.CapsuleGeometry(0.062, 0.2, 6, 8);
  const handGeo = new THREE.SphereGeometry(0.064, 10, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.25, 0.57, 0.02);
  const leftArmMesh = new THREE.Mesh(armGeo, tunicMat);
  leftArmMesh.position.y = -0.12;
  leftArmMesh.castShadow = true;
  leftArm.add(leftArmMesh);
  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.position.set(0, -0.25, 0.01);
  leftArm.add(leftHand);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.25, 0.57, 0.04);
  const rightArmMesh = new THREE.Mesh(armGeo, tunicMat);
  rightArmMesh.position.y = -0.1;
  rightArmMesh.rotation.x = -0.6;
  rightArmMesh.castShadow = true;
  rightArm.add(rightArmMesh);
  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.position.set(0, -0.21, 0.14);
  rightArm.add(rightHand);

  // Handheld Brass Lantern (reused as celebration glow light so ZERO extra PointLights exist!)
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0.02, -0.16, 0.2);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.08, 6), brassMat);
  lanternCap.position.y = 0.11;
  lanternGroup.add(lanternCap);

  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.04, 6), brassMat);
  lanternBase.position.y = -0.06;
  lanternGroup.add(lanternBase);

  const lanternFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), flameMat);
  lanternFlame.position.y = 0.025;
  lanternGroup.add(lanternFlame);

  const lanternLight = new THREE.PointLight(0xffb454, 2.2, 5.8, 1.6);
  lanternLight.castShadow = false;
  lanternLight.position.set(0, 0.08, 0.05);
  lanternGroup.add(lanternLight);

  rightArm.add(lanternGroup);
  bodyPivot.add(rightArm);

  // Pre-allocated overhead Relic Hold-Up anchor for iconic chest celebration (zero runtime light/shader compile)
  const heldRelicAnchor = new THREE.Group();
  heldRelicAnchor.position.set(0, 1.58, 0.16);
  bodyPivot.add(heldRelicAnchor);

  const relicHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const relicHalo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.42, 22), relicHaloMat);
  relicHalo.rotation.x = -0.58;
  relicHalo.scale.setScalar(0.0001);
  heldRelicAnchor.add(relicHalo);

  const heldRuby = buildGemMesh('ruby', shadowTex);
  heldRuby.children[0].visible = false; // Hide ground contact shadow disc on held relic
  if (heldRuby.children[1]) heldRuby.children[1].position.y = 0;
  heldRuby.position.set(0, 0, 0);
  heldRuby.scale.setScalar(0.0001);
  heldRelicAnchor.add(heldRuby);

  const heldDiamond = buildGemMesh('diamond', shadowTex);
  heldDiamond.children[0].visible = false;
  if (heldDiamond.children[1]) heldDiamond.children[1].position.y = 0;
  heldDiamond.position.set(0, 0, 0);
  heldDiamond.scale.setScalar(0.0001);
  heldRelicAnchor.add(heldDiamond);

  const heldKey = buildKeyMesh('gold', shadowTex);
  heldKey.children[0].visible = false;
  if (heldKey.children[1]) heldKey.children[1].position.y = 0;
  heldKey.position.set(0, 0, 0);
  heldKey.scale.setScalar(0.0001);
  heldRelicAnchor.add(heldKey);

  // Pre-allocated 3D Tool Swing Pivot (Mystic Mallet & Freeze Hammer swing forward in a bold 3D arc!)
  const swingPivot = new THREE.Group();
  swingPivot.position.set(0.14, 0.56, 0.14);
  bodyPivot.add(swingPivot);

  const swingMallet = buildToolPropMesh('mallet');
  swingMallet.scale.setScalar(0.0001);
  swingPivot.add(swingMallet);

  const swingFreeze = buildToolPropMesh('freeze');
  swingFreeze.scale.setScalar(0.0001);
  swingPivot.add(swingFreeze);

  const heldMallet = buildToolPropMesh('mallet');
  heldMallet.position.set(0, -0.22, 0);
  heldMallet.scale.setScalar(0.0001);
  heldRelicAnchor.add(heldMallet);

  const heldHook = buildToolPropMesh('hook');
  heldHook.position.set(0, -0.18, 0);
  heldHook.scale.setScalar(0.0001);
  heldRelicAnchor.add(heldHook);

  const heldFreeze = buildToolPropMesh('freeze');
  heldFreeze.position.set(0, -0.22, 0);
  heldFreeze.scale.setScalar(0.0001);
  heldRelicAnchor.add(heldFreeze);

  const heldPhase = buildToolPropMesh('phase');
  heldPhase.position.set(0, -0.14, 0);
  heldPhase.scale.setScalar(0.0001);
  heldRelicAnchor.add(heldPhase);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    lanternGroup,
    lanternFlame,
    lanternLight,
    vestMat,
    tunicMat,
    trimMat: hatBandMat,
    pauldronL,
    pauldronR,
    crystalCollar,
    swingPivot,
    swingMallet,
    swingFreeze,
    heldRelicAnchor,
    relicHalo,
    heldRuby,
    heldDiamond,
    heldKey,
    heldMallet,
    heldHook,
    heldFreeze,
    heldPhase,
    hitFlashMaterials: [tunicMat, vestMat, hatMat, skinMat],
  };
}

export function buildBoulderMesh(
  boulderMap: THREE.CanvasTexture,
  boulderBump: THREE.CanvasTexture,
  shadowTex: THREE.CanvasTexture,
  biome: BiomeId,
): THREE.Group {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, 0.48));

  const mainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: boulderMap,
    bumpMap: boulderBump,
    bumpScale: 0.05,
    roughness: 0.84,
    metalness: 0.08,
    flatShading: true,
  });

  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), mainMat);
  core.position.y = 0.44;
  core.castShadow = true;
  core.receiveShadow = true;
  root.add(core);

  // Carved temple relief band + accent wedges (3-part composite silhouette)
  const accentColor = biome === 'angkor' ? 0x3b7a47 : biome === 'bavaria' ? 0x3d424d : 0x8ad8ff;
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: biome === 'siberia' ? 0.25 : 0.65,
    metalness: biome === 'bavaria' ? 0.55 : 0.1,
    flatShading: true,
  });

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.045, 6, 10), accentMat);
  band.position.y = 0.44;
  band.rotation.x = Math.PI / 2;
  root.add(band);

  const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), accentMat);
  cap.position.set(0.16, 0.72, 0.12);
  cap.scale.set(1.2, 0.6, 1.1);
  root.add(cap);

  return root;
}

export function buildGemMesh(
  kind: 'diamond' | 'purple_diamond' | 'ruby',
  shadowTex: THREE.CanvasTexture,
): THREE.Group {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, kind === 'purple_diamond' ? 0.26 : 0.3));

  const isRuby = kind === 'ruby';
  const isPurple = kind === 'purple_diamond';
  const color = isRuby ? 0xff2452 : isPurple ? 0xc084fc : 0x1ee3ff;
  const emissive = isRuby ? 0xb5092f : isPurple ? 0x7e22ce : 0x0080a8;

  const gemGroup = new THREE.Group();
  gemGroup.position.y = 0.5;
  gemGroup.rotation.x = 0.24;
  if (isPurple) gemGroup.scale.setScalar(0.84);
  gemGroup.name = 'gemSpinner';

  const outerMat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: 0.95,
    roughness: 0.08,
    metalness: 0.42,
    flatShading: true,
  });

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.29, 0.16, 8), outerMat);
  crown.position.y = 0.11;
  crown.castShadow = true;
  gemGroup.add(crown);

  const pavilion = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.36, 8), outerMat);
  pavilion.rotation.x = Math.PI;
  pavilion.position.y = -0.15;
  pavilion.castShadow = true;
  gemGroup.add(pavilion);

  const tableMat = new THREE.MeshStandardMaterial({
    color: isRuby ? 0xffb3c4 : isPurple ? 0xf3e8ff : 0xd4fcff,
    emissive: color,
    emissiveIntensity: 1.4,
    roughness: 0.05,
    metalness: 0.2,
    flatShading: true,
  });
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.03, 8), tableMat);
  tableTop.position.y = 0.2;
  gemGroup.add(tableTop);

  const girdleMat = new THREE.MeshStandardMaterial({
    color: isRuby ? 0xffd166 : isPurple ? 0xe9d5ff : 0x7df5ff,
    emissive: color,
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.85,
  });
  const girdle = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.014, 6, 8), girdleMat);
  girdle.rotation.x = Math.PI / 2;
  girdle.position.y = 0.03;
  gemGroup.add(girdle);

  root.add(gemGroup);
  return root;
}

export function buildChestMesh(shadowTex: THREE.CanvasTexture): ChestRig {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, 0.46));

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e3d1e, roughness: 0.78, metalness: 0.05 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4bd47, roughness: 0.25, metalness: 0.85 });

  // Chest lower box + dark velvet & gold interior lining (clearly reads as OPEN once lid swings back!)
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.48), woodMat);
  base.position.y = 0.17;
  base.castShadow = true;
  base.receiveShadow = true;
  root.add(base);

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x1a0b12,
    emissive: 0x3b1222,
    emissiveIntensity: 0.45,
    roughness: 0.9,
  });
  const interiorWell = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.36), interiorMat);
  interiorWell.position.set(0, 0.342, 0);
  root.add(interiorWell);

  const goldCoinsGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.028, 0.24),
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.8,
      roughness: 0.25,
      metalness: 0.8,
    }),
  );
  goldCoinsGlow.position.set(0, 0.352, 0);
  root.add(goldCoinsGlow);

  // Gold straps on base
  for (const xOff of [-0.26, 0.26]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.51), goldMat);
    strap.position.set(xOff, 0.18, 0);
    root.add(strap);
  }

  // Front clasp
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.06), goldMat);
  clasp.position.set(0, 0.29, 0.25);
  root.add(clasp);

  // Hinged arched lid
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.34, -0.24);
  const lidArch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 12, 1, false, 0, Math.PI), woodMat);
  lidArch.rotation.z = Math.PI / 2;
  lidArch.position.set(0, 0, 0.24);
  lidArch.castShadow = true;
  lidPivot.add(lidArch);

  const lidRim = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.04, 0.49), goldMat);
  lidRim.position.set(0, 0.015, 0.24);
  lidPivot.add(lidRim);

  for (const xOff of [-0.26, 0.26]) {
    const lidBand = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.252, 0.07, 12, 1, false, 0, Math.PI), goldMat);
    lidBand.rotation.z = Math.PI / 2;
    lidBand.position.set(xOff, 0, 0.24);
    lidPivot.add(lidBand);
  }
  root.add(lidPivot);

  // Hidden crimson ruby inside (pre-allocated at near-zero scale so no shader recompile on open)
  const rubyGem = buildGemMesh('ruby', shadowTex);
  rubyGem.children[0].visible = false;
  rubyGem.scale.setScalar(0.0001);
  rubyGem.position.set(0, 0.12, 0);
  root.add(rubyGem);

  return { root, lidPivot, rubyGem, currentLidAngle: 0, targetLidAngle: 0 };
}

export function buildKeyMesh(color: KeyColor, shadowTex: THREE.CanvasTexture): THREE.Group {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, 0.28));

  const keyGroup = new THREE.Group();
  keyGroup.position.y = 0.45;
  keyGroup.name = 'keySpinner';

  const hex = keyColorHex(color);
  const metalMat = new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.32,
    roughness: 0.22,
    metalness: 0.88,
  });

  // Bow (ring)
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 16), metalMat);
  bow.position.set(-0.14, 0, 0);
  bow.castShadow = true;
  keyGroup.add(bow);

  // Shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 10), metalMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(0.1, 0, 0);
  shaft.castShadow = true;
  keyGroup.add(shaft);

  // Teeth
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.04), metalMat);
  tooth1.position.set(0.18, -0.07, 0);
  keyGroup.add(tooth1);

  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.04), metalMat);
  tooth2.position.set(0.25, -0.055, 0);
  keyGroup.add(tooth2);

  keyGroup.rotation.z = 0.35;
  root.add(keyGroup);
  return root;
}

export function buildDoorMesh(color: KeyColor): THREE.Group {
  const root = new THREE.Group();
  const hex = keyColorHex(color);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b3838, roughness: 0.85, metalness: 0.2 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x4f3422, roughness: 0.72, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.25,
    roughness: 0.25,
    metalness: 0.85,
  });

  // Solid stone jambs + lintel
  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.06, 0.88), frameMat);
  leftJamb.position.set(-0.42, 0.53, 0);
  leftJamb.castShadow = true;
  root.add(leftJamb);

  const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.06, 0.88), frameMat);
  rightJamb.position.set(0.42, 0.53, 0);
  rightJamb.castShadow = true;
  root.add(rightJamb);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 0.92), frameMat);
  lintel.position.set(0, 1.02, 0);
  lintel.castShadow = true;
  root.add(lintel);

  // Heavy door leaf
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.94, 0.3), doorMat);
  leaf.position.set(0, 0.47, 0);
  leaf.castShadow = true;
  root.add(leaf);

  // Colored lock escutcheon & metal bands (front + back)
  for (const zSign of [-1, 1]) {
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), trimMat);
    crest.scale.set(1, 1.25, 0.35);
    crest.position.set(0, 0.52, zSign * 0.17);
    root.add(crest);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.05), trimMat);
    band.position.set(0, 0.24, zSign * 0.16);
    root.add(band);
  }

  return root;
}

export function buildSpikeGateMesh(): GateRig {
  const root = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b3d46, roughness: 0.82, metalness: 0.22 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x737d8c, roughness: 0.3, metalness: 0.85 });

  // Stone gate pillars
  for (const xOff of [-0.42, 0.42]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.08, 0.36), stoneMat);
    pillar.position.set(xOff, 0.54, 0);
    pillar.castShadow = true;
    root.add(pillar);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.38), stoneMat);
  topBar.position.set(0, 1.04, 0);
  root.add(topBar);

  // Sliding iron portcullis bars
  const barsGroup = new THREE.Group();
  const barGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.95, 8);
  for (const xOff of [-0.26, -0.09, 0.09, 0.26]) {
    const bar = new THREE.Mesh(barGeo, ironMat);
    bar.position.set(xOff, 0.48, 0);
    bar.castShadow = true;
    barsGroup.add(bar);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.08), ironMat);
  cross.position.set(0, 0.62, 0);
  barsGroup.add(cross);
  const crossLow = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.08), ironMat);
  crossLow.position.set(0, 0.26, 0);
  barsGroup.add(crossLow);

  root.add(barsGroup);
  return { root, barsGroup };
}

export function buildPressurePlateMesh(): { root: THREE.Group; pad: THREE.Mesh; padMat: THREE.MeshStandardMaterial } {
  const root = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3f3c42, roughness: 0.78, metalness: 0.35 });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0xc98b34,
    emissive: 0x5c3208,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.7,
  });

  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.86), frameMat);
  rim.position.y = 0.025;
  rim.receiveShadow = true;
  root.add(rim);

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.09, 0.66), padMat);
  pad.position.y = 0.065;
  pad.receiveShadow = true;
  root.add(pad);

  return { root, pad, padMat };
}

export function buildRetractSpikeMesh(): SpikeRig {
  const root = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x2c2d34, roughness: 0.72, metalness: 0.55 });
  const warningMat = new THREE.MeshStandardMaterial({
    color: 0x4a3535,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.5,
    metalness: 0.4,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd9e1ec, roughness: 0.22, metalness: 0.88 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.9), baseMat);
  base.position.y = 0.025;
  base.receiveShadow = true;
  root.add(base);

  const warningPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.76), warningMat);
  warningPlate.position.y = 0.032;
  root.add(warningPlate);

  const spikesGroup = new THREE.Group();
  const coneGeo = new THREE.ConeGeometry(0.065, 0.46, 6);
  for (const x of [-0.24, 0, 0.24]) {
    for (const z of [-0.24, 0, 0.24]) {
      const spike = new THREE.Mesh(coneGeo, steelMat);
      spike.position.set(x, 0.23, z);
      spike.castShadow = true;
      spikesGroup.add(spike);
    }
  }
  spikesGroup.position.y = -0.36;
  root.add(spikesGroup);

  return { root, spikesGroup, warningPlate, warningMat };
}

export function buildSnakeMesh(
  biome: BiomeId,
  shadowTex: THREE.CanvasTexture,
  variant: 'normal' | 'red' = 'normal',
): SnakeRig {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, 0.4));

  const isIce = biome === 'siberia';
  const isRed = variant === 'red';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0xdc2626 : isIce ? 0x2bb8d6 : 0x2ca851,
    emissive: isRed ? 0x7f1d1d : 0x000000,
    emissiveIntensity: isRed ? 0.28 : 0,
    roughness: isRed ? 0.38 : 0.48,
    metalness: isRed ? 0.18 : 0.12,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0xfca5a5 : isIce ? 0xd9f7ff : 0xe3cf6b,
    roughness: 0.55,
    metalness: 0.08,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0xfef08a : 0xffd000,
    emissive: isRed ? 0xf59e0b : 0xff6200,
    emissiveIntensity: isRed ? 1.9 : 1.5,
  });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xff3b5c, roughness: 0.3 });

  const segments: THREE.Mesh[] = [];
  const radii = [0.15, 0.14, 0.13, 0.11, 0.085, 0.06];
  for (let i = 0; i < radii.length; i++) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(radii[i], 10, 10), i % 2 === 0 ? bodyMat : bellyMat);
    seg.position.set(0, radii[i] + 0.03, -i * 0.14 + 0.12);
    seg.castShadow = true;
    root.add(seg);
    segments.push(seg);
  }

  // Raised Cobra Hood + Head
  const hoodGroup = new THREE.Group();
  hoodGroup.position.set(0, 0.32, 0.22);

  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), bodyMat);
  hood.scale.set(1.2, 1.15, 0.5);
  hood.castShadow = true;
  hoodGroup.add(hood);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 8), bodyMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.06, 0.14);
  hoodGroup.add(snout);

  for (const xOff of [-0.07, 0.07]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    eye.position.set(xOff, 0.1, 0.13);
    hoodGroup.add(eye);
  }

  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.015, 0.16), tongueMat);
  tongue.position.set(0, 0.03, 0.28);
  hoodGroup.add(tongue);

  root.add(hoodGroup);

  const iceCube = makeEnemyIceCube();
  root.add(iceCube);

  return { kind: isRed ? 'red_snake' : 'snake', root, segments, hoodGroup, iceCube };
}

function makeEnemyIceCube(): THREE.Mesh {
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.5,
    transparent: true,
    opacity: 0.62,
    roughness: 0.08,
    metalness: 0.15,
    depthWrite: false,
  });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.92, 0.76), iceMat);
  cube.position.y = 0.46;
  cube.scale.setScalar(0.0001);
  return cube;
}

export function buildRedSpiderMesh(
  shadowTex: THREE.CanvasTexture,
  variant: 'red' | 'yellow' = 'red',
): EnemyRig {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, 0.42));

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isYellow = variant === 'yellow';
  const carapaceMat = new THREE.MeshStandardMaterial({
    color: isYellow ? 0xeab308 : 0xdc2626,
    emissive: isYellow ? 0x854d0e : 0x7f1d1d,
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.25,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: isYellow ? 0x2c1e0c : 0x271216, roughness: 0.55, metalness: 0.2 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: isYellow ? 0x67e8f9 : 0xfef08a,
    emissive: isYellow ? 0x06b6d4 : 0xf59e0b,
    emissiveIntensity: 2.0,
  });

  // Abdomen + Cephalothorax
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), carapaceMat);
  abdomen.scale.set(1.05, 0.85, 1.25);
  abdomen.position.set(0, 0.26, -0.14);
  abdomen.castShadow = true;
  bodyGroup.add(abdomen);

  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), darkMat);
  thorax.position.set(0, 0.23, 0.14);
  thorax.castShadow = true;
  bodyGroup.add(thorax);

  // Glowing 4-eye cluster
  for (const [ex, ey] of [
    [-0.06, 0.28],
    [0.06, 0.28],
    [-0.028, 0.24],
    [0.028, 0.24],
  ]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), eyeMat);
    eye.position.set(ex, ey, 0.25);
    bodyGroup.add(eye);
  }

  // 8 articulated legs
  const legs: THREE.Mesh[] = [];
  const legGeo = new THREE.BoxGeometry(0.28, 0.045, 0.045);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.Mesh(legGeo, i % 2 === 0 ? darkMat : carapaceMat);
      leg.position.set(side * 0.24, 0.15, -0.18 + i * 0.12);
      leg.rotation.z = side * -0.42;
      leg.rotation.y = side * (0.35 - i * 0.22);
      leg.castShadow = true;
      bodyGroup.add(leg);
      legs.push(leg);
    }
  }

  const iceCube = makeEnemyIceCube();
  root.add(iceCube);

  return { kind: isYellow ? 'yellow_spider' : 'red_spider', root, bodyGroup, legs, iceCube };
}

export function buildArmorKnightMesh(shadowTex: THREE.CanvasTexture): EnemyRig {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, 0.45));

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.26,
    metalness: 0.88,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.78,
  });
  const plumeMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.7,
    metalness: 0.05,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.2,
  });

  // Armored Greaves & Plinth boots
  for (const xOff of [-0.12, 0.12]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.34, 8), darkSteelMat);
    leg.position.set(xOff, 0.17, 0);
    leg.castShadow = true;
    bodyGroup.add(leg);
  }

  // Breastplate Cuirass
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.42, 10), steelMat);
  torso.position.set(0, 0.54, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Heavy Pauldrons
  for (const xOff of [-0.27, 0.27]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), steelMat);
    pauldron.position.set(xOff, 0.68, 0);
    pauldron.castShadow = true;
    bodyGroup.add(pauldron);
  }

  // Greathelm + Visor Slit + Glowing Red Eyes (ignite when awake!)
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.17, 0.28, 10), steelMat);
  helm.position.set(0, 0.89, 0);
  helm.castShadow = true;
  bodyGroup.add(helm);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.06), darkSteelMat);
  visor.position.set(0, 0.9, 0.145);
  bodyGroup.add(visor);

  for (const xOff of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(xOff, 0.9, 0.172);
    bodyGroup.add(eye);
  }

  // Crimson Plume Crest
  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), plumeMat);
  plume.position.set(0, 1.1, -0.04);
  plume.rotation.x = -0.35;
  bodyGroup.add(plume);

  // Kite Shield (left) + Halberd (right)
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.28), steelMat);
  shield.position.set(-0.32, 0.48, 0.1);
  bodyGroup.add(shield);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 7), darkSteelMat);
  pole.position.set(0.32, 0.56, 0.12);
  bodyGroup.add(pole);
  const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.18), steelMat);
  axeBlade.position.set(0.32, 0.94, 0.2);
  bodyGroup.add(axeBlade);

  const iceCube = makeEnemyIceCube();
  root.add(iceCube);

  return { kind: 'armor_knight', root, bodyGroup, eyeMat, iceCube };
}

export function buildBombMesh(shadowTex: THREE.CanvasTexture): BombRig {
  const root = new THREE.Group();
  root.add(makeShadowDisc(shadowTex, 0.4));

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.34,
    metalness: 0.78,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.3,
    metalness: 0.85,
  });
  const fuseMat = new THREE.MeshStandardMaterial({ color: 0xd6b98c, roughness: 0.85 });
  const sparkMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xff5500,
    emissiveIntensity: 2.5,
    roughness: 0.15,
  });

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), bodyMat);
  sphere.position.y = 0.36;
  sphere.castShadow = true;
  root.add(sphere);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 10), brassMat);
  collar.position.y = 0.7;
  root.add(collar);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.028, 6, 16), brassMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.36;
  root.add(band);

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.18, 6), fuseMat);
  fuse.position.set(0.04, 0.81, 0);
  fuse.rotation.z = -0.35;
  root.add(fuse);

  const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), sparkMat);
  spark.position.set(0.09, 0.9, 0);
  spark.scale.setScalar(0.0001);
  root.add(spark);

  return { root, bodyMat, spark };
}

export function buildCheckpointMesh(biome: BiomeId): CheckpointRig {
  const root = new THREE.Group();
  const stoneColor = biome === 'siberia' ? 0x62809c : biome === 'bavaria' ? 0x676a75 : 0x9b8967;
  const stoneMat = new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.82, metalness: 0.08 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.3, metalness: 0.78 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.68), stoneMat);
  plinth.position.y = 0.08;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.46, 8), stoneMat);
  column.position.y = 0.39;
  column.castShadow = true;
  root.add(column);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 0.16, 8), goldMat);
  bowl.position.y = 0.68;
  bowl.castShadow = true;
  root.add(bowl);

  // Always keep flameGroup visible in scene graph (tween scale from 0.0001 -> 1.0).
  // Illumination uses TempleSceneManager's single pre-allocated pooled checkpointGlowLight -> ZERO shader recompile!
  const flameGroup = new THREE.Group();
  flameGroup.position.y = 0.8;
  flameGroup.scale.setScalar(0.0001);

  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.17, 0.42, 7),
    new THREE.MeshStandardMaterial({
      color: 0xffa73b,
      emissive: 0xff6200,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
  );
  outerFlame.position.y = 0.16;
  flameGroup.add(outerFlame);

  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, 0.26, 6),
    new THREE.MeshStandardMaterial({
      color: 0xfff5b8,
      emissive: 0xffcf40,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    }),
  );
  innerFlame.position.y = 0.14;
  flameGroup.add(innerFlame);

  const emberRing = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.34, 16),
    new THREE.MeshBasicMaterial({
      color: 0xffae38,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  emberRing.rotation.x = -Math.PI / 2;
  emberRing.position.y = 0.02;
  flameGroup.add(emberRing);

  root.add(flameGroup);

  return { root, flameGroup, litAmount: 0 };
}

export function buildPortalMesh(biome: BiomeId): PortalRig {
  const root = new THREE.Group();
  const stoneColor = biome === 'siberia' ? 0x527494 : biome === 'bavaria' ? 0x575b69 : 0x8f7c58;
  const stoneMat = new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.78, metalness: 0.14 });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0x44f2ff,
    emissive: 0x00c8ff,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.6,
  });

  // Stepped altar base
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.12, 12), stoneMat);
  dais.position.y = 0.06;
  dais.receiveShadow = true;
  root.add(dais);

  // Twin carved arch pillars
  for (const xOff of [-0.36, 0.36]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.24), stoneMat);
    pillar.position.set(xOff, 0.58, 0);
    pillar.castShadow = true;
    root.add(pillar);
  }
  const archTop = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.1, 8, 16, Math.PI), stoneMat);
  archTop.position.set(0, 1.04, 0);
  archTop.castShadow = true;
  root.add(archTop);

  // Keystone crystal
  const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), runeMat);
  keystone.position.set(0, 1.44, 0);
  root.add(keystone);

  // Swirling portal vortex & inner ring
  const vortexMat = new THREE.MeshStandardMaterial({
    color: 0x3ef0ff,
    emissive: 0x00d9ff,
    emissiveIntensity: 1.5,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    roughness: 0.1,
  });
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), vortexMat);
  vortex.position.set(0, 0.68, 0);
  root.add(vortex);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 8, 22), runeMat);
  innerRing.position.set(0, 0.68, 0);
  root.add(innerRing);

  const light = new THREE.PointLight(0x38f2ff, 0.4, 5.5, 1.6);
  light.position.set(0, 0.72, 0.25);
  root.add(light);

  return { root, vortex, innerRing, light };
}

export function buildWallTorchMesh(withLight: boolean): {
  root: THREE.Group;
  flame: THREE.Mesh;
  light?: THREE.PointLight;
} {
  const root = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.45, metalness: 0.8 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c381f, roughness: 0.82 });
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xffe594,
    emissive: 0xff7b1c,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.14), ironMat);
  root.add(bracket);

  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.34, 7), woodMat);
  stick.position.set(0, 0.12, 0.08);
  stick.rotation.x = 0.25;
  root.add(stick);

  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), flameMat);
  flame.scale.set(0.85, 1.45, 0.85);
  flame.position.set(0, 0.32, 0.12);
  root.add(flame);

  let light: THREE.PointLight | undefined;
  if (withLight) {
    light = new THREE.PointLight(0xff9d42, 3.0, 6.8, 1.5);
    light.position.set(0, 0.4, 0.22);
    root.add(light);
  }

  return { root, flame, light };
}

export function buildBiomeDecorProp(biome: BiomeId, variant: number): THREE.Group {
  const g = new THREE.Group();
  if (biome === 'angkor') {
    // Lush emerald fern cluster
    const leafMat = new THREE.MeshStandardMaterial({
      color: variant % 2 === 0 ? 0x2ea04b : 0x3eb85d,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const frondGeo = new THREE.ConeGeometry(0.14, 0.52, 4);
    for (let i = 0; i < 5; i++) {
      const frond = new THREE.Mesh(frondGeo, leafMat);
      const ang = (i / 5) * Math.PI * 2 + variant * 0.4;
      frond.position.set(Math.cos(ang) * 0.14, 0.18, Math.sin(ang) * 0.14);
      frond.rotation.z = -Math.cos(ang) * 0.7;
      frond.rotation.x = Math.sin(ang) * 0.7;
      g.add(frond);
    }
  } else if (biome === 'bavaria') {
    // Crimson royal banner on dark oak post
    const oakMat = new THREE.MeshStandardMaterial({ color: 0x3f2718, roughness: 0.8 });
    const bannerMat = new THREE.MeshStandardMaterial({ color: 0xa81d2c, roughness: 0.78 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.3, metalness: 0.8 });

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 8), oakMat);
    pole.position.y = 0.42;
    g.add(pole);

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), goldMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 0.78, 0.06);
    g.add(crossbar);

    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.03), bannerMat);
    cloth.position.set(0, 0.54, 0.06);
    g.add(cloth);

    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), goldMat);
    emblem.scale.set(1, 1.3, 0.3);
    emblem.position.set(0, 0.56, 0.09);
    g.add(emblem);
  } else if (biome === 'siberia') {
    // Glowing pale-blue Siberia ice crystal cluster
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x7ce6ff,
      emissive: 0x1d8fc9,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.25,
      flatShading: true,
    });
    const heights = [0.56, 0.38, 0.44];
    const offsets: [number, number, number][] = [
      [0, 0, 0],
      [-0.14, 0, 0.1],
      [0.14, 0, -0.08],
    ];
    heights.forEach((h, idx) => {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.11, h, 5), crystalMat);
      shard.position.set(offsets[idx][0], h * 0.5, offsets[idx][2]);
      shard.rotation.z = (idx - 1) * 0.24;
      shard.rotation.x = idx === 1 ? 0.18 : -0.14;
      g.add(shard);
    });
  } else {
    // Obsidian Caldera volcanic basalt spikes + glowing magma crystal core
    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x261d29,
      roughness: 0.52,
      metalness: 0.35,
      flatShading: true,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa94d,
      emissive: 0xf97316,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const heights = [0.62, 0.42, 0.48];
    const offsets: [number, number, number][] = [
      [0, 0, 0],
      [-0.15, 0, 0.11],
      [0.15, 0, -0.09],
    ];
    heights.forEach((h, idx) => {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.12, h, 5), basaltMat);
      spire.position.set(offsets[idx][0], h * 0.5, offsets[idx][2]);
      spire.rotation.z = (idx - 1) * 0.2;
      g.add(spire);
    });
    const ember = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), emberMat);
    ember.position.set(0, 0.14, 0.12);
    g.add(ember);
  }
  return g;
}

export interface SwitchLeverRig {
  root: THREE.Group;
  handlePivot: THREE.Group;
  orbMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
}

export function buildSwitchLeverMesh(): SwitchLeverRig {
  const root = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b3844,
    roughness: 0.78,
    metalness: 0.2,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc99c4a,
    roughness: 0.32,
    metalness: 0.8,
  });
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.25,
    roughness: 0.18,
    metalness: 0.2,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 8), stoneMat);
  base.position.y = 0.07;
  base.receiveShadow = true;
  root.add(base);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 8, 20), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.14;
  root.add(ring);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.18), brassMat);
  housing.position.y = 0.18;
  root.add(housing);

  const handlePivot = new THREE.Group();
  handlePivot.position.set(0, 0.22, 0);
  handlePivot.rotation.z = -0.5;
  root.add(handlePivot);

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.44, 8), brassMat);
  rod.position.y = 0.22;
  handlePivot.add(rod);

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), orbMat);
  orb.position.y = 0.46;
  handlePivot.add(orb);

  return { root, handlePivot, orbMat, ringMat };
}

export interface ColorGateRig {
  root: THREE.Group;
  polarity: SwitchPolarity;
  barrierGroup: THREE.Group;
  crystalMat: THREE.MeshStandardMaterial;
}

export function buildColorGateMesh(polarity: SwitchPolarity): ColorGateRig {
  const root = new THREE.Group();
  const isAmber = polarity === 'amber';
  const colorHex = isAmber ? 0xfbbf24 : 0x818cf8;
  const emissiveHex = isAmber ? 0xd97706 : 0x4f46e5;

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x2d2b36,
    roughness: 0.65,
    metalness: 0.45,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity: 1.05,
    roughness: 0.18,
    metalness: 0.3,
    transparent: true,
    opacity: 0.9,
  });

  // Low stone floor socket & side bollards (always visible even when lowered)
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.28), frameMat);
  sill.position.y = 0.04;
  root.add(sill);

  for (const sx of [-0.42, 0.42]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.24), frameMat);
    post.position.set(sx, 0.14, 0);
    root.add(post);
  }

  // Distinct animated barrier group (retractable below floor when open)
  const barrierGroup = new THREE.Group();
  root.add(barrierGroup);

  const barXs = [-0.28, 0, 0.28];
  for (const bx of barXs) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.92, 8), crystalMat);
    bar.position.set(bx, 0.48, 0);
    barrierGroup.add(bar);
  }

  // Distinct geometric emblem (Amber = Diamond Prism; Indigo = Twin Arcane Ring)
  if (isAmber) {
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), crystalMat);
    diamond.scale.set(1.0, 1.35, 0.55);
    diamond.position.set(0, 0.62, 0);
    barrierGroup.add(diamond);
  } else {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 8, 18), crystalMat);
    ring.position.set(0, 0.62, 0);
    barrierGroup.add(ring);
  }

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.16), frameMat);
  topRail.position.set(0, 0.92, 0);
  barrierGroup.add(topRail);

  return { root, polarity, barrierGroup, crystalMat };
}

export interface TeleporterRig {
  root: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  crystal: THREE.Mesh;
}

export function buildTeleporterMesh(channel: 1 | 2): TeleporterRig {
  const root = new THREE.Group();
  const isCyan = channel === 1;
  const primary = isCyan ? 0x22d3ee : 0xc084fc;
  const emissive = isCyan ? 0x0891b2 : 0x7e22ce;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x2b2936,
    roughness: 0.72,
    metalness: 0.25,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: primary,
    emissive,
    emissiveIntensity: 1.45,
    roughness: 0.15,
    metalness: 0.2,
  });

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.09, 8), stoneMat);
  dais.position.y = 0.045;
  dais.receiveShadow = true;
  root.add(dais);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 8, 24), glowMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 0.1;
  root.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 6), glowMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.13;
  root.add(innerRing);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
  crystal.scale.set(0.75, 1.5, 0.75);
  crystal.position.y = 0.32;
  root.add(crystal);

  return { root, outerRing, innerRing, crystal };
}

export interface DartTurretRig {
  root: THREE.Group;
  irisMat: THREE.MeshStandardMaterial;
  iceCube: THREE.Mesh;
}

function dirToYaw(dir: Direction): number {
  if (dir === 'down') return 0;
  if (dir === 'up') return Math.PI;
  if (dir === 'right') return Math.PI / 2;
  return -Math.PI / 2;
}

export function buildDartTurretMesh(dir: Direction): DartTurretRig {
  const root = new THREE.Group();
  root.rotation.y = dirToYaw(dir);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x45414c,
    roughness: 0.78,
    metalness: 0.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x26242b,
    roughness: 0.45,
    metalness: 0.7,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0xfca5a5,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });

  const block = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 0.88), stoneMat);
  block.position.y = 0.46;
  block.castShadow = true;
  block.receiveShadow = true;
  root.add(block);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.12, 0.94), trimMat);
  cap.position.y = 0.92;
  root.add(cap);

  // Carved front dart barrel pointing +Z (rotated by dirToYaw)
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.2, 10), trimMat);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.48, 0.42);
  root.add(muzzle);

  const iris = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 8, 14), irisMat);
  iris.position.set(0, 0.48, 0.52);
  root.add(iris);

  // Pre-allocated translucent Frost Cube (scaled to 0.0001 when not frozen)
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    transparent: true,
    opacity: 0.62,
  });
  const iceCube = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.08, 1.04), iceMat);
  iceCube.position.y = 0.54;
  iceCube.scale.setScalar(0.0001);
  root.add(iceCube);

  return { root, irisMat, iceCube };
}

export function buildDartMesh(): THREE.Group {
  const g = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.3,
    metalness: 0.8,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xf97316,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.46, 6), shaftMat);
  shaft.rotation.x = Math.PI / 2;
  g.add(shaft);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 6), tipMat);
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.28;
  g.add(tip);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.12), tipMat);
  fin.position.z = -0.2;
  g.add(fin);

  return g;
}

export interface FireVentRig {
  root: THREE.Group;
  emberMat: THREE.MeshStandardMaterial;
  flameGroup: THREE.Group;
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  iceCube: THREE.Mesh;
}

export function buildFireVentMesh(dir: Direction): FireVentRig {
  const root = new THREE.Group();
  root.rotation.y = dirToYaw(dir);

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2c2529,
    roughness: 0.5,
    metalness: 0.78,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xffa94d,
    emissive: 0xea580c,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });

  // Volcanic stone & iron grate nozzle block
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.84), ironMat);
  housing.position.y = 0.28;
  housing.castShadow = true;
  housing.receiveShadow = true;
  root.add(housing);

  const grate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.12), emberMat);
  grate.position.set(0, 0.3, 0.41);
  root.add(grate);

  // Pre-allocated sweeping flame jet cones pointing +Z along vent direction
  const flameGroup = new THREE.Group();
  flameGroup.position.set(0, 0.34, 0.44);
  flameGroup.scale.setScalar(0.0001);
  root.add(flameGroup);

  const outerFlameMat = new THREE.MeshStandardMaterial({
    color: 0xff6b1a,
    emissive: 0xff3d00,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    transparent: true,
    opacity: 0.84,
  });
  const innerFlameMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 2.6,
    roughness: 0.15,
    transparent: true,
    opacity: 0.92,
  });

  const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.0, 9), outerFlameMat);
  outerFlame.rotation.x = Math.PI / 2;
  outerFlame.position.z = 0.5;
  flameGroup.add(outerFlame);

  const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.82, 8), innerFlameMat);
  innerFlame.rotation.x = Math.PI / 2;
  innerFlame.position.z = 0.42;
  flameGroup.add(innerFlame);

  // Pre-allocated Frost Cube when doused with Freeze Hammer
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    transparent: true,
    opacity: 0.65,
  });
  const iceCube = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.72, 0.98), iceMat);
  iceCube.position.y = 0.36;
  iceCube.scale.setScalar(0.0001);
  root.add(iceCube);

  return { root, emberMat, flameGroup, outerFlame, innerFlame, iceCube };
}

export interface BossTitanRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  leftPauldron: THREE.Mesh;
  rightPauldron: THREE.Mesh;
  sealsPivot: THREE.Group;
  seals: THREE.Mesh[];
  vulnerableRing: THREE.Mesh;
}

export function buildBossTitanMesh(shadowTex: THREE.CanvasTexture): BossTitanRig {
  const root = new THREE.Group();

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x261d2b,
    roughness: 0.42,
    metalness: 0.62,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.32,
    metalness: 0.78,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffa94d,
    emissive: 0xf97316,
    emissiveIntensity: 1.9,
    roughness: 0.18,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xff3d00,
    emissiveIntensity: 2.5,
    roughness: 0.15,
  });

  // Obsidian altar base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.24, 8), armorMat);
  plinth.position.y = 0.12;
  plinth.castShadow = true;
  bodyGroup.add(plinth);

  // Towering jagged obsidian torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.88, 7), armorMat);
  torso.position.y = 0.68;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Glowing Prism Core embedded in chest
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
  chestCore.scale.set(0.95, 1.3, 0.8);
  chestCore.position.set(0, 0.72, 0.26);
  bodyGroup.add(chestCore);

  // Floating volcanic shoulder pauldrons
  const pauldronGeo = new THREE.ConeGeometry(0.24, 0.54, 5);
  const leftPauldron = new THREE.Mesh(pauldronGeo, armorMat);
  leftPauldron.position.set(-0.52, 0.96, 0);
  leftPauldron.rotation.z = 0.42;
  leftPauldron.castShadow = true;
  bodyGroup.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, armorMat);
  rightPauldron.position.set(0.52, 0.96, 0);
  rightPauldron.rotation.z = -0.42;
  rightPauldron.castShadow = true;
  bodyGroup.add(rightPauldron);

  // Monolith horned helm & blazing visor eyes
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.4), armorMat);
  head.position.set(0, 1.32, 0.02);
  head.castShadow = true;
  bodyGroup.add(head);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.34, 4), trimMat);
  crown.position.set(0, 1.64, 0.02);
  crown.rotation.y = Math.PI / 4;
  bodyGroup.add(crown);

  for (const ex of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.05), eyeMat);
    eye.position.set(ex, 1.34, 0.22);
    bodyGroup.add(eye);
  }

  // 4 Orbiting Crystal Seal Gems (Seal I Boulder, Seal II Bomb, + 2 Exposed Core Seals)
  const sealsPivot = new THREE.Group();
  sealsPivot.position.set(0, 0.95, 0);
  bodyGroup.add(sealsPivot);

  const sealColors: Array<[number, number]> = [
    [0xfbbf24, 0xd97706], // Seal I (Amber - Boulder)
    [0xfb7185, 0xe11d48], // Seal II (Crimson - Bomb)
    [0x22d3ee, 0x0891b2], // Seal III (Cyan Prism - Core Hit 1)
    [0xfde047, 0xeab308], // Seal IV (Solar Core - Killing Blow)
  ];
  const seals: THREE.Mesh[] = sealColors.map(([c, em], idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: c,
      emissive: em,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.25,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mat);
    const ang = (idx / sealColors.length) * Math.PI * 2;
    gem.position.set(Math.cos(ang) * 0.72, 0, Math.sin(ang) * 0.72);
    gem.scale.set(0.85, 1.45, 0.85);
    sealsPivot.add(gem);
    return gem;
  });

  // Radiant exposed-core vulnerability ring (scales up in Phase 3 when magma vents are frozen)
  const vulnMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const vulnerableRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), vulnMat);
  vulnerableRing.rotation.x = -Math.PI / 2;
  vulnerableRing.position.y = 0.08;
  vulnerableRing.scale.setScalar(0.0001);
  root.add(vulnerableRing);

  return {
    root,
    bodyGroup,
    coreMat,
    eyeMat,
    armorMat,
    leftPauldron,
    rightPauldron,
    sealsPivot,
    seals,
    vulnerableRing,
  };
}

export function buildBossGuardianMesh(
  archetype: BossArchetype,
  shadowTex: THREE.CanvasTexture,
): BossTitanRig {
  if (archetype === 'obsidian_titan') {
    return buildBossTitanMesh(shadowTex);
  }

  const root = new THREE.Group();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isSerpent = archetype === 'serpent_idol';
  const isWarden = archetype === 'citadel_warden';

  const armorMat = new THREE.MeshStandardMaterial({
    color: isSerpent ? 0x2d6a4f : isWarden ? 0x334155 : 0x1e3a5f,
    roughness: isSerpent ? 0.55 : isWarden ? 0.34 : 0.22,
    metalness: isSerpent ? 0.24 : isWarden ? 0.84 : 0.35,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isSerpent ? 0xd99b26 : isWarden ? 0x991b1b : 0x7dd3fc,
    roughness: isSerpent ? 0.32 : isWarden ? 0.45 : 0.16,
    metalness: isSerpent ? 0.78 : isWarden ? 0.5 : 0.25,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: isSerpent ? 0x34d399 : isWarden ? 0xfb7185 : 0x38bdf8,
    emissive: isSerpent ? 0x059669 : isWarden ? 0xe11d48 : 0x0284c7,
    emissiveIntensity: 1.8,
    roughness: 0.18,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: isSerpent ? 0xfda4af : isWarden ? 0xfef08a : 0xe0f2fe,
    emissive: isSerpent ? 0xf43f5e : isWarden ? 0xff2200 : 0x22d3ee,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });

  // Base pedestal
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.54, 0.22, 8), armorMat);
  plinth.position.y = 0.11;
  plinth.castShadow = true;
  bodyGroup.add(plinth);

  let leftPauldron: THREE.Mesh;
  let rightPauldron: THREE.Mesh;

  if (isSerpent) {
    // Jade Serpent Idol: coiled emerald-jade stone pillar with flared cobra hood wings & golden sun crown
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 14), armorMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = 0.32;
    bodyGroup.add(coil);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.82, 7), armorMat);
    torso.position.y = 0.72;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.21, 0), coreMat);
    chestGem.scale.set(0.95, 1.35, 0.75);
    chestGem.position.set(0, 0.76, 0.26);
    bodyGroup.add(chestGem);

    const hoodWingGeo = new THREE.BoxGeometry(0.28, 0.62, 0.12);
    leftPauldron = new THREE.Mesh(hoodWingGeo, trimMat);
    leftPauldron.position.set(-0.46, 1.0, -0.04);
    leftPauldron.rotation.z = 0.28;
    leftPauldron.castShadow = true;
    bodyGroup.add(leftPauldron);

    rightPauldron = new THREE.Mesh(hoodWingGeo, trimMat);
    rightPauldron.position.set(0.46, 1.0, -0.04);
    rightPauldron.rotation.z = -0.28;
    rightPauldron.castShadow = true;
    bodyGroup.add(rightPauldron);

    const serpentHead = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.48, 6), armorMat);
    serpentHead.rotation.x = Math.PI / 2;
    serpentHead.position.set(0, 1.24, 0.16);
    serpentHead.castShadow = true;
    bodyGroup.add(serpentHead);

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 6, 10), trimMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, 1.48, 0.02);
    bodyGroup.add(crown);

    for (const ex of [-0.11, 0.11]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
      eye.position.set(ex, 1.28, 0.3);
      bodyGroup.add(eye);
    }
  } else if (isWarden) {
    // Iron Citadel Warden: heavy armored fortress colossus with spiked pauldrons & crowned greathelm
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.8, 0.5), armorMat);
    torso.position.y = 0.66;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), coreMat);
    chestCore.scale.set(1.0, 1.2, 0.65);
    chestCore.position.set(0, 0.72, 0.27);
    bodyGroup.add(chestCore);

    const pauldronGeo = new THREE.DodecahedronGeometry(0.24, 0);
    leftPauldron = new THREE.Mesh(pauldronGeo, trimMat);
    leftPauldron.position.set(-0.5, 0.98, 0);
    leftPauldron.castShadow = true;
    bodyGroup.add(leftPauldron);

    rightPauldron = new THREE.Mesh(pauldronGeo, trimMat);
    rightPauldron.position.set(0.5, 0.98, 0);
    rightPauldron.castShadow = true;
    bodyGroup.add(rightPauldron);

    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.26, 0.42, 8), armorMat);
    helm.position.set(0, 1.28, 0);
    helm.castShadow = true;
    bodyGroup.add(helm);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.06), eyeMat);
    visor.position.set(0, 1.3, 0.24);
    bodyGroup.add(visor);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), trimMat);
    crest.position.set(0, 1.62, 0);
    bodyGroup.add(crest);
  } else {
    // Frost Leviathan: jagged glacial crystal monolith with floating sapphire ice fins & radiant core
    const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), armorMat);
    torso.scale.set(0.95, 1.65, 0.85);
    torso.position.y = 0.78;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.23, 0), coreMat);
    chestCore.scale.set(0.9, 1.4, 0.85);
    chestCore.position.set(0, 0.76, 0.28);
    bodyGroup.add(chestCore);

    const finGeo = new THREE.ConeGeometry(0.2, 0.68, 4);
    leftPauldron = new THREE.Mesh(finGeo, trimMat);
    leftPauldron.position.set(-0.52, 0.96, -0.02);
    leftPauldron.rotation.z = 0.58;
    leftPauldron.castShadow = true;
    bodyGroup.add(leftPauldron);

    rightPauldron = new THREE.Mesh(finGeo, trimMat);
    rightPauldron.position.set(0.52, 0.96, -0.02);
    rightPauldron.rotation.z = -0.58;
    rightPauldron.castShadow = true;
    bodyGroup.add(rightPauldron);

    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), trimMat);
    head.scale.set(1.0, 0.85, 1.25);
    head.position.set(0, 1.36, 0.08);
    head.castShadow = true;
    bodyGroup.add(head);

    for (const ex of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.055, 0.05), eyeMat);
      eye.position.set(ex, 1.38, 0.28);
      bodyGroup.add(eye);
    }
  }

  // 3 Orbiting Crystal Seal Gems for Worlds 1-3 mini-bosses (1 Armor Seal + 2 Core Seals)
  const sealsPivot = new THREE.Group();
  sealsPivot.position.set(0, 0.95, 0);
  bodyGroup.add(sealsPivot);

  const sealColors: Array<[number, number]> = isSerpent
    ? [
        [0x34d399, 0x059669], // Seal I (Jade Armor)
        [0xfbbf24, 0xd97706], // Seal II (Sun Gold Core)
        [0x22d3ee, 0x0891b2], // Seal III (Inner Prism Core)
      ]
    : isWarden
      ? [
          [0xfb7185, 0xe11d48], // Seal I (Crimson Iron Armor)
          [0x93c5fd, 0x2563eb], // Seal II (Citadel Steel Core)
          [0x22d3ee, 0x0891b2], // Seal III (Inner Prism Core)
        ]
      : [
          [0x67e8f9, 0x0891b2], // Seal I (Glacier Armor)
          [0xc084fc, 0x7e22ce], // Seal II (Aurora Core)
          [0xe0f2fe, 0x38bdf8], // Seal III (Frost Heart Core)
        ];

  const seals: THREE.Mesh[] = sealColors.map(([c, em], idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: c,
      emissive: em,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.25,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), mat);
    const ang = (idx / sealColors.length) * Math.PI * 2;
    gem.position.set(Math.cos(ang) * 0.68, 0, Math.sin(ang) * 0.68);
    gem.scale.set(0.85, 1.45, 0.85);
    sealsPivot.add(gem);
    return gem;
  });

  const vulnMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const vulnerableRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), vulnMat);
  vulnerableRing.rotation.x = -Math.PI / 2;
  vulnerableRing.position.y = 0.08;
  vulnerableRing.scale.setScalar(0.0001);
  root.add(vulnerableRing);

  return {
    root,
    bodyGroup,
    coreMat,
    eyeMat,
    armorMat,
    leftPauldron,
    rightPauldron,
    sealsPivot,
    seals,
    vulnerableRing,
  };
}
