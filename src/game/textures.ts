import * as THREE from 'three';
import { BiomeId } from './types';

export interface BiomeTextureSet {
  wallMap: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  wallTopMap: THREE.CanvasTexture;
  crackedWallMap: THREE.CanvasTexture;
  falseWallMap: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  dirtMap: THREE.CanvasTexture;
  dirtBump: THREE.CanvasTexture;
  boulderMap: THREE.CanvasTexture;
  boulderBump: THREE.CanvasTexture;
  iceMap: THREE.CanvasTexture;
  thinIceMap: THREE.CanvasTexture;
  thinIceCrackedMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  frozenWaterMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawStoneBlocks(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  palette: { mortar: string; stones: string[]; accent?: string; accentAlpha?: number; frost?: boolean },
  seed: number,
  rows = 4,
  cols = 3,
): void {
  const size = ctx.canvas.width;
  const rand = seededRand(seed);

  ctx.fillStyle = palette.mortar;
  ctx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#1d1d1d';
  bumpCtx.fillRect(0, 0, size, size);

  const rowH = size / rows;
  const colW = size / cols;
  const gap = 5;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const color = palette.stones[Math.floor(rand() * palette.stones.length)];

      // Stone face
      ctx.fillStyle = color;
      ctx.fillRect(x + gap * 0.5, y + gap * 0.5, colW - gap, rowH - gap);

      // Subtle bevel highlight & shadow
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + gap * 0.5, y + gap * 0.5, colW - gap, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + gap * 0.5, y + rowH - gap * 0.5 - 5, colW - gap, 5);

      // Bump height
      const bVal = 170 + Math.floor(rand() * 55);
      bumpCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bumpCtx.fillRect(x + gap * 0.5, y + gap * 0.5, colW - gap, rowH - gap);

      // Surface grain speckles
      for (let i = 0; i < 24; i++) {
        const sx = x + gap + rand() * (colW - gap * 2);
        const sy = y + gap + rand() * (rowH - gap * 2);
        const sr = 1 + rand() * 2.5;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(sx, sy, sr, sr);
        bumpCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.2)';
        bumpCtx.fillRect(sx, sy, sr, sr);
      }
    }
  }

  // Biome moss / frost accents
  if (palette.accent) {
    ctx.save();
    ctx.globalAlpha = palette.accentAlpha ?? 0.55;
    for (let i = 0; i < 22; i++) {
      const cx = rand() * size;
      const cy = palette.frost ? rand() * size * 0.65 : rand() * size;
      const rad = 8 + rand() * 20;
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad);
      grad.addColorStop(0, palette.accent);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFalseWallOverlay(ctx: CanvasRenderingContext2D, glowColor: string): void {
  const s = ctx.canvas.width;
  // Subtle shimmering crack lines signaling secret passage
  ctx.save();
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 3.5;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 10;

  ctx.beginPath();
  ctx.moveTo(s * 0.25, s * 0.14);
  ctx.lineTo(s * 0.44, s * 0.36);
  ctx.lineTo(s * 0.38, s * 0.62);
  ctx.lineTo(s * 0.56, s * 0.85);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(s * 0.44, s * 0.36);
  ctx.lineTo(s * 0.72, s * 0.48);
  ctx.stroke();

  // Soft diamond rune hint
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.38);
  ctx.lineTo(s * 0.6, s * 0.5);
  ctx.lineTo(s * 0.5, s * 0.62);
  ctx.lineTo(s * 0.4, s * 0.5);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawCrackedWallOverlay(ctx: CanvasRenderingContext2D): void {
  const s = ctx.canvas.width;
  ctx.save();
  // Bold dark fractured fault lines with amber dust highlight so breakable walls read immediately
  ctx.strokeStyle = '#120d0a';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawPaths = () => {
    ctx.beginPath();
    ctx.moveTo(s * 0.14, s * 0.12);
    ctx.lineTo(s * 0.42, s * 0.34);
    ctx.lineTo(s * 0.34, s * 0.58);
    ctx.lineTo(s * 0.62, s * 0.88);
    ctx.moveTo(s * 0.42, s * 0.34);
    ctx.lineTo(s * 0.82, s * 0.24);
    ctx.moveTo(s * 0.34, s * 0.58);
    ctx.lineTo(s * 0.12, s * 0.78);
    ctx.moveTo(s * 0.48, s * 0.52);
    ctx.lineTo(s * 0.86, s * 0.68);
    ctx.stroke();
  };

  drawPaths();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
  ctx.lineWidth = 2.6;
  ctx.translate(2, 2);
  drawPaths();
  ctx.restore();
}

function drawWaterTexture(ctx: CanvasRenderingContext2D, frozen: boolean): void {
  const s = ctx.canvas.width;
  const grad = ctx.createLinearGradient(0, 0, s, s);
  if (frozen) {
    grad.addColorStop(0, '#9beeff');
    grad.addColorStop(0.5, '#67d8f7');
    grad.addColorStop(1, '#c7f7ff');
  } else {
    grad.addColorStop(0, '#072a4a');
    grad.addColorStop(0.5, '#0c4a6e');
    grad.addColorStop(1, '#083358');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  if (frozen) {
    // Solid frost-crystal lattice texture
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s * 0.5);
      ctx.lineTo(s * 0.5 + Math.cos(ang) * s * 0.44, s * 0.5 + Math.sin(ang) * s * 0.44);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(224, 249, 255, 0.85)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, s - 8, s - 8);
  } else {
    // Rippling dark water caustics
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 4;
    for (let y = 26; y < s; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += 32) {
        ctx.lineTo(x, y + Math.sin((x / s) * Math.PI * 4 + y) * 8);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, s - 8, s - 8);
  }
}

function drawDiggableTexture(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  biome: BiomeId,
): void {
  const s = ctx.canvas.width;
  const rand = seededRand(
    biome === 'angkor' ? 77 : biome === 'bavaria' ? 88 : biome === 'siberia' ? 99 : 111,
  );

  if (biome === 'siberia') {
    ctx.fillStyle = '#c8dff0';
    ctx.fillRect(0, 0, s, s);
    bumpCtx.fillStyle = '#999999';
    bumpCtx.fillRect(0, 0, s, s);
    for (let i = 0; i < 240; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = 4 + rand() * 14;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(255,255,255,0.45)' : 'rgba(130,175,212,0.3)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      bumpCtx.fillStyle = rand() > 0.5 ? 'rgba(245,245,245,0.28)' : 'rgba(60,60,60,0.22)';
      bumpCtx.beginPath();
      bumpCtx.arc(x, y, r, 0, Math.PI * 2);
      bumpCtx.fill();
    }
  } else {
    ctx.fillStyle =
      biome === 'angkor' ? '#6d4c31' : biome === 'caldera' ? '#463338' : '#584437';
    ctx.fillRect(0, 0, s, s);
    bumpCtx.fillStyle = '#757575';
    bumpCtx.fillRect(0, 0, s, s);

    // Rich soil clumps, pebbles, or volcanic cinder ash
    for (let i = 0; i < 280; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = 3 + rand() * 10;
      const shades =
        biome === 'angkor'
          ? ['#573b24', '#7f5b3a', '#4a321d', '#8c6642']
          : biome === 'caldera'
            ? ['#34252a', '#593e43', '#2b1e23', '#7a3b2a']
            : ['#453429', '#6b5344', '#3b2b22', '#775e4d'];
      ctx.fillStyle = shades[Math.floor(rand() * shades.length)];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      const bv = 90 + Math.floor(rand() * 130);
      bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bumpCtx.beginPath();
      bumpCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      bumpCtx.fill();
    }

    // Overgrown jungle vines for Angkor
    if (biome === 'angkor') {
      ctx.strokeStyle = '#3b8c4c';
      ctx.lineWidth = 4;
      for (let v = 0; v < 5; v++) {
        ctx.beginPath();
        const sy = rand() * s;
        ctx.moveTo(0, sy);
        ctx.bezierCurveTo(s * 0.33, sy + (rand() - 0.5) * 60, s * 0.66, sy + (rand() - 0.5) * 60, s, sy + (rand() - 0.5) * 30);
        ctx.stroke();
      }
      ctx.fillStyle = '#4fb360';
      for (let l = 0; l < 18; l++) {
        ctx.beginPath();
        ctx.ellipse(rand() * s, rand() * s, 6, 3, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawBoulderTexture(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  biome: BiomeId,
): void {
  const s = ctx.canvas.width;
  const rand = seededRand(
    biome === 'angkor' ? 301 : biome === 'bavaria' ? 302 : biome === 'siberia' ? 303 : 304,
  );
  const base =
    biome === 'angkor'
      ? '#7a7567'
      : biome === 'bavaria'
        ? '#5e616b'
        : biome === 'siberia'
          ? '#7b8fa3'
          : '#433845';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, s, s);

  for (let i = 0; i < 200; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 4 + rand() * 16;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    const bv = 80 + Math.floor(rand() * 150);
    bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bumpCtx.beginPath();
    bumpCtx.arc(x, y, r, 0, Math.PI * 2);
    bumpCtx.fill();
  }

  // Carved fracture lines
  ctx.strokeStyle = biome === 'caldera' ? 'rgba(249, 115, 22, 0.5)' : 'rgba(20,20,24,0.35)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    const x0 = rand() * s;
    const y0 = rand() * s;
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + (rand() - 0.5) * 65, y0 + (rand() - 0.5) * 65);
    ctx.stroke();
  }

  if (biome === 'angkor') {
    ctx.fillStyle = 'rgba(65,145,78,0.32)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, 10 + rand() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'siberia') {
    ctx.fillStyle = 'rgba(215,242,255,0.38)';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, 8 + rand() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'caldera') {
    ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, 6 + rand() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawIceTexture(ctx: CanvasRenderingContext2D, variant: 'slide' | 'thin' | 'cracked'): void {
  const s = ctx.canvas.width;
  const grad = ctx.createLinearGradient(0, 0, s, s);
  if (variant === 'slide') {
    grad.addColorStop(0, '#8fe3ff');
    grad.addColorStop(0.5, '#59c7f5');
    grad.addColorStop(1, '#a8ecff');
  } else if (variant === 'thin') {
    grad.addColorStop(0, '#bfe8ff');
    grad.addColorStop(1, '#7abde8');
  } else {
    grad.addColorStop(0, '#72add6');
    grad.addColorStop(1, '#3d729c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Diagonal crystal streaks
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = variant === 'slide' ? 6 : 3;
  for (let i = -1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 68, 0);
    ctx.lineTo(i * 68 + s * 0.7, s);
    ctx.stroke();
  }

  // Border frame
  ctx.strokeStyle = 'rgba(230,250,255,0.65)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, s - 8, s - 8);

  if (variant === 'thin' || variant === 'cracked') {
    ctx.strokeStyle = variant === 'cracked' ? '#0d263d' : 'rgba(25,75,115,0.45)';
    ctx.lineWidth = variant === 'cracked' ? 5 : 2.5;
    const cx = s * 0.5;
    const cy = s * 0.5;
    const spokes = variant === 'cracked' ? 8 : 4;
    for (let i = 0; i < spokes; i++) {
      const ang = (i / spokes) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * s * 0.25, cy + Math.sin(ang) * s * 0.25);
      ctx.lineTo(cx + Math.cos(ang + 0.16) * s * 0.46, cy + Math.sin(ang + 0.16) * s * 0.46);
      ctx.stroke();
    }
    if (variant === 'cracked') {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.22, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawWallTopTexture(ctx: CanvasRenderingContext2D, biome: BiomeId): void {
  const s = ctx.canvas.width;
  const rand = seededRand(
    biome === 'angkor' ? 701 : biome === 'bavaria' ? 702 : biome === 'siberia' ? 703 : 704,
  );

  // Carved capstone slab base
  const baseColor =
    biome === 'angkor'
      ? '#7b6c4e'
      : biome === 'bavaria'
        ? '#414552'
        : biome === 'siberia'
          ? '#40607c'
          : '#312633';
  const innerColor =
    biome === 'angkor'
      ? '#8c7a58'
      : biome === 'bavaria'
        ? '#4d5260'
        : biome === 'siberia'
          ? '#4f7494'
          : '#3c2e3e';
  const grooveColor =
    biome === 'angkor'
      ? '#2c281e'
      : biome === 'bavaria'
        ? '#22242c'
        : biome === 'siberia'
          ? '#1b3146'
          : '#1c1218';

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, s, s);

  // Outer carved cornice bevel highlight (top/left) & shadow (bottom/right)
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 0, s, 12);
  ctx.fillRect(0, 0, 12, s);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(0, s - 12, s, 12);
  ctx.fillRect(s - 12, 0, 12, s);

  // Recessed carved central slab
  const inset = 24;
  ctx.fillStyle = grooveColor;
  ctx.fillRect(inset - 4, inset - 4, s - (inset - 4) * 2, s - (inset - 4) * 2);
  ctx.fillStyle = innerColor;
  ctx.fillRect(inset, inset, s - inset * 2, s - inset * 2);

  // Subtle carved cross-joint lines
  ctx.strokeStyle = grooveColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, inset);
  ctx.lineTo(s * 0.5, s - inset);
  ctx.moveTo(inset, s * 0.5);
  ctx.lineTo(s - inset, s * 0.5);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Weathered mineral speckles
  for (let i = 0; i < 420; i++) {
    const px = rand() * s;
    const py = rand() * s;
    const r = 1 + rand() * 2.4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(px, py, r, r);
  }

  // Biome-specific architectural accents
  if (biome === 'angkor') {
    for (let i = 0; i < 48; i++) {
      const edge = rand() > 0.4;
      const mx = edge ? (rand() > 0.5 ? rand() * 58 : s - rand() * 58) : rand() * s;
      const my = edge ? rand() * s : rand() > 0.5 ? rand() * 58 : s - rand() * 58;
      const mr = 7 + rand() * 16;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(46, 108, 56, 0.65)' : 'rgba(79, 146, 78, 0.55)';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'bavaria') {
    ctx.fillStyle = '#2a2c34';
    const corners = [
      [34, 34],
      [s - 34, 34],
      [34, s - 34],
      [s - 34, s - 34],
    ];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(210, 215, 230, 0.25)';
      ctx.beginPath();
      ctx.arc(cx - 1.5, cy - 1.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a2c34';
    }
  } else if (biome === 'siberia') {
    for (let i = 0; i < 42; i++) {
      const fx = rand() > 0.5 ? rand() * 68 : s - rand() * 68;
      const fy = rand() * s;
      const fr = 8 + rand() * 18;
      ctx.fillStyle = rand() > 0.4 ? 'rgba(212, 240, 255, 0.42)' : 'rgba(155, 218, 248, 0.32)';
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(225, 248, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(inset + 2, inset + 2, s - (inset + 2) * 2, s - (inset + 2) * 2);
  } else {
    // Obsidian Caldera glowing magma rune border trim
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(inset - 2, inset - 2, s - (inset - 2) * 2, s - (inset - 2) * 2);
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(251, 146, 60, 0.32)' : 'rgba(239, 68, 68, 0.25)';
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, 4 + rand() * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function createBiomeTextures(biome: BiomeId, maxAnisotropy: number): BiomeTextureSet {
  const [wallC, wallCtx] = makeCanvas(256);
  const [wallBC, wallBCtx] = makeCanvas(256);
  const [wallTopC, wallTopCtx] = makeCanvas(256);
  const [floorC, floorCtx] = makeCanvas(256);
  const [floorBC, floorBCtx] = makeCanvas(256);
  const [dirtC, dirtCtx] = makeCanvas(256);
  const [dirtBC, dirtBCtx] = makeCanvas(256);
  const [boulderC, boulderCtx] = makeCanvas(256);
  const [boulderBC, boulderBCtx] = makeCanvas(256);

  if (biome === 'angkor') {
    drawStoneBlocks(
      wallCtx,
      wallBCtx,
      {
        mortar: '#2c291f',
        stones: ['#9e8a62', '#8f7b55', '#a9956d', '#82714f'],
        accent: '#3e8d4f',
        accentAlpha: 0.62,
      },
      101,
      4,
      3,
    );
    drawStoneBlocks(
      floorCtx,
      floorBCtx,
      {
        mortar: '#26231c',
        stones: ['#6f644d', '#645944', '#786c53', '#5c523e'],
        accent: '#387b46',
        accentAlpha: 0.32,
      },
      102,
      2,
      2,
    );
  } else if (biome === 'bavaria') {
    drawStoneBlocks(
      wallCtx,
      wallBCtx,
      {
        mortar: '#1f1e24',
        stones: ['#5e6270', '#505461', '#6c7080', '#484c57'],
        accent: '#7a2e2e',
        accentAlpha: 0.16,
      },
      201,
      4,
      3,
    );
    drawStoneBlocks(
      floorCtx,
      floorBCtx,
      {
        mortar: '#1c1a1f',
        stones: ['#4c4a54', '#57535d', '#43414a', '#5f5b66'],
      },
      202,
      2,
      2,
    );
  } else if (biome === 'siberia') {
    drawStoneBlocks(
      wallCtx,
      wallBCtx,
      {
        mortar: '#1a2c3f',
        stones: ['#4d6c87', '#5c7f9c', '#415f78', '#688ead'],
        accent: '#cceeff',
        accentAlpha: 0.45,
        frost: true,
      },
      301,
      4,
      3,
    );
    drawStoneBlocks(
      floorCtx,
      floorBCtx,
      {
        mortar: '#182b3d',
        stones: ['#365069', '#3f5d78', '#2e455c', '#486885'],
        accent: '#a7ddf7',
        accentAlpha: 0.25,
        frost: true,
      },
      302,
      2,
      2,
    );
  } else {
    // Obsidian Caldera volcanic basalt & glowing ember seams
    drawStoneBlocks(
      wallCtx,
      wallBCtx,
      {
        mortar: '#6e2410',
        stones: ['#382c3a', '#443545', '#2f2531', '#4d3c4d'],
        accent: '#f97316',
        accentAlpha: 0.22,
      },
      401,
      4,
      3,
    );
    drawStoneBlocks(
      floorCtx,
      floorBCtx,
      {
        mortar: '#3b1812',
        stones: ['#342a32', '#3d313a', '#2b2329', '#453740'],
        accent: '#ea580c',
        accentAlpha: 0.14,
      },
      402,
      2,
      2,
    );
  }

  drawWallTopTexture(wallTopCtx, biome);

  // Cracked Breakable Wall starts from the wall canvas + deep fracture lines
  const [crackedWallC, crackedWallCtx] = makeCanvas(256);
  crackedWallCtx.drawImage(wallC, 0, 0);
  drawCrackedWallOverlay(crackedWallCtx);

  // False wall starts from the wall canvas + shimmering secret cracks
  const [falseC, falseCtx] = makeCanvas(256);
  falseCtx.drawImage(wallC, 0, 0);
  drawFalseWallOverlay(
    falseCtx,
    biome === 'angkor' ? '#5ef2b8' : biome === 'bavaria' ? '#ffd166' : '#7ee8ff',
  );

  drawDiggableTexture(dirtCtx, dirtBCtx, biome);
  drawBoulderTexture(boulderCtx, boulderBCtx, biome);

  const [iceC, iceCtx] = makeCanvas(256);
  drawIceTexture(iceCtx, 'slide');
  const [thinC, thinCtx] = makeCanvas(256);
  drawIceTexture(thinCtx, 'thin');
  const [crackedC, crackedCtx] = makeCanvas(256);
  drawIceTexture(crackedCtx, 'cracked');
  const [waterC, waterCtx] = makeCanvas(256);
  drawWaterTexture(waterCtx, false);
  const [frozenWaterC, frozenWaterCtx] = makeCanvas(256);
  drawWaterTexture(frozenWaterCtx, true);

  const textures = {
    wallMap: finalizeTexture(wallC, true, maxAnisotropy),
    wallBump: finalizeTexture(wallBC, false, maxAnisotropy),
    wallTopMap: finalizeTexture(wallTopC, true, maxAnisotropy),
    crackedWallMap: finalizeTexture(crackedWallC, true, maxAnisotropy),
    falseWallMap: finalizeTexture(falseC, true, maxAnisotropy),
    floorMap: finalizeTexture(floorC, true, maxAnisotropy),
    floorBump: finalizeTexture(floorBC, false, maxAnisotropy),
    dirtMap: finalizeTexture(dirtC, true, maxAnisotropy),
    dirtBump: finalizeTexture(dirtBC, false, maxAnisotropy),
    boulderMap: finalizeTexture(boulderC, true, maxAnisotropy),
    boulderBump: finalizeTexture(boulderBC, false, maxAnisotropy),
    iceMap: finalizeTexture(iceC, true, maxAnisotropy),
    thinIceMap: finalizeTexture(thinC, true, maxAnisotropy),
    thinIceCrackedMap: finalizeTexture(crackedC, true, maxAnisotropy),
    waterMap: finalizeTexture(waterC, true, maxAnisotropy),
    frozenWaterMap: finalizeTexture(frozenWaterC, true, maxAnisotropy),
  };

  return {
    ...textures,
    dispose: () => {
      Object.values(textures).forEach((t) => t.dispose());
    },
  };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
