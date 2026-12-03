import React, { useEffect, useRef } from 'react';
import { BiomeId, MinimapSnapshot } from '../game/types';
import { BIOMES } from '../game/levels';

interface MinimapProps {
  data: MinimapSnapshot | null;
  biome: BiomeId;
  onToggle: () => void;
}

export function Minimap({ data, biome, onToggle }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const biomeMeta = BIOMES[biome];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      rows,
      cols,
      grid,
      explored,
      playerRow,
      playerCol,
      activatedCheckpoints,
      pickups,
      portalOpen,
      switchPolarity,
      boss,
    } = data;
    const cell = 4; // Crisp 4px per tile -> ~184x120px for 46x30 map
    const w = cols * cell;
    const h = rows * cell;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    // Deep unexplored fog-of-war background
    ctx.fillStyle = '#060c18';
    ctx.fillRect(0, 0, w, h);

    const litSet = new Set(activatedCheckpoints);

    // 1. Draw explored tiles
    for (let r = 0; r < rows; r++) {
      const rowOffset = r * cols;
      const y = r * cell;
      for (let c = 0; c < cols; c++) {
        if (explored[rowOffset + c] === 0) continue;
        const x = c * cell;
        const t = grid[r][c];

        if (t === 'wall' || t === 'false_wall') {
          // Disguise undiscovered false walls as regular walls on the minimap
          ctx.fillStyle = '#475569';
          ctx.fillRect(x, y, cell, cell);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(x, y, cell, 1);
          continue;
        }

        if (t === 'cracked_wall') {
          ctx.fillStyle = '#78350f';
          ctx.fillRect(x, y, cell, cell);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(x + 1, y + 1, cell - 2, 1);
          continue;
        }

        // Base walkable floor tint
        if (t === 'dirt') {
          ctx.fillStyle = '#362c22';
        } else if (t === 'ice_slide') {
          ctx.fillStyle = '#153b59';
        } else if (t === 'water') {
          ctx.fillStyle = '#0369a1';
        } else if (t === 'frozen_water') {
          ctx.fillStyle = '#38bdf8';
        } else if (t === 'thin_ice' || t === 'thin_ice_cracked') {
          ctx.fillStyle = '#1e5275';
        } else if (t === 'pit') {
          ctx.fillStyle = '#040812';
        } else {
          ctx.fillStyle = '#142036';
        }
        ctx.fillRect(x, y, cell, cell);

        // Special structural tiles
        if (t === 'door_bronze') {
          ctx.fillStyle = '#ea8c40';
          ctx.fillRect(x, y, cell, cell);
        } else if (t === 'door_silver') {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(x, y, cell, cell);
        } else if (t === 'door_gold') {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(x, y, cell, cell);
        } else if (t === 'spike_gate') {
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(x, y, cell, cell);
        } else if (t === 'plate') {
          ctx.fillStyle = '#ca8a04';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        } else if (t === 'checkpoint') {
          const isLit = litSet.has(`${r},${c}`);
          ctx.fillStyle = isLit ? '#f59e0b' : '#78350f';
          ctx.fillRect(x, y, cell, cell);
          if (isLit) {
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
          }
        } else if (t === 'switch_lever') {
          ctx.fillStyle = switchPolarity === 'amber' ? '#f59e0b' : '#818cf8';
          ctx.fillRect(x, y, cell, cell);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        } else if (t === 'gate_amber') {
          ctx.fillStyle = switchPolarity === 'amber' ? '#f59e0b' : '#451a03';
          ctx.fillRect(x, y, cell, cell);
        } else if (t === 'gate_indigo') {
          ctx.fillStyle = switchPolarity === 'indigo' ? '#818cf8' : '#1e1b4b';
          ctx.fillRect(x, y, cell, cell);
        } else if (t === 'teleporter_1') {
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(x, y, cell, cell);
          ctx.fillStyle = '#083344';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        } else if (t === 'teleporter_2') {
          ctx.fillStyle = '#c084fc';
          ctx.fillRect(x, y, cell, cell);
          ctx.fillStyle = '#3b0764';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        } else if (t === 'turret_up' || t === 'turret_down' || t === 'turret_left' || t === 'turret_right') {
          ctx.fillStyle = '#f97316';
          ctx.fillRect(x, y, cell, cell);
        } else if (t === 'fire_vent') {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(x, y, cell, cell);
          ctx.fillStyle = '#fb923c';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        } else if (t === 'boss_core') {
          if (boss && !boss.defeated) {
            ctx.fillStyle = '#fb923c';
            ctx.fillRect(x - 1, y - 1, cell + 2, cell + 2);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
          }
        } else if (t === 'portal') {
          ctx.fillStyle = portalOpen ? '#34d399' : '#64748b';
          ctx.fillRect(x - 1, y - 1, cell + 2, cell + 2);
          ctx.fillStyle = portalOpen ? '#a7f3d0' : '#94a3b8';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        }
      }
    }

    // 2. Draw uncollected explored Cyan Diamonds, Purple Diamonds, Tool Chests & Keys
    for (const p of pickups) {
      if (p.collected) continue;
      if (explored[p.row * cols + p.col] === 0) continue;
      const cx = p.col * cell + cell * 0.5;
      const cy = p.row * cell + cell * 0.5;

      if (p.kind === 'diamond') {
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 2.3);
        ctx.lineTo(cx + 2.3, cy);
        ctx.lineTo(cx, cy + 2.3);
        ctx.lineTo(cx - 2.3, cy);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'purple_diamond') {
        ctx.fillStyle = '#c084fc';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 2);
        ctx.lineTo(cx + 2, cy);
        ctx.lineTo(cx, cy + 2);
        ctx.lineTo(cx - 2, cy);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'chest_mallet' || p.kind === 'chest_hook' || p.kind === 'chest_freeze' || p.kind === 'chest_phase') {
        ctx.fillStyle = p.kind === 'chest_phase' ? '#c084fc' : '#fbbf24';
        ctx.fillRect(p.col * cell, p.row * cell, cell, cell);
      } else if (p.kind === 'key_bronze' || p.kind === 'key_silver' || p.kind === 'key_gold') {
        ctx.fillStyle =
          p.kind === 'key_bronze' ? '#fb923c' : p.kind === 'key_silver' ? '#f8fafc' : '#fde047';
        ctx.fillRect(p.col * cell + 0.5, p.row * cell + 0.5, cell - 1, cell - 1);
      }
    }

    // 3. Draw Explorer Position (bright white-cyan glowing beacon)
    const px = playerCol * cell + cell * 0.5;
    const py = playerRow * cell + cell * 0.5;
    ctx.fillStyle = 'rgba(34, 211, 238, 0.38)';
    ctx.beginPath();
    ctx.arc(px, py, 4.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }, [data]);

  if (!data) return null;

  return (
    <div
      data-testid="fog-minimap"
      className="pointer-events-auto flex flex-col rounded-xl border shadow-[inset_0_1px_0_rgba(148,163,184,0.18),0_10px_28px_rgba(2,6,23,0.72)] overflow-hidden select-none"
      style={{
        backgroundColor: 'rgba(15, 23, 42, 0.84)',
        borderColor: `${biomeMeta.borderHex}70`,
      }}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-1 border-b border-slate-700/75 text-[10px] font-bold uppercase tracking-wider">
        <span className="flex items-center gap-1.5 text-slate-200">
          <span
            className="inline-block w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: biomeMeta.accentHex }}
          />
          Map
          <span className="text-[#67e8f9] tabular-nums">{data.exploredPercent}%</span>
        </span>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggle();
          }}
          aria-label="Hide minimap"
          title="Hide Minimap (M)"
          className="text-slate-300 hover:text-[#67e8f9] cursor-pointer px-1.5 py-0.5 -mr-1 rounded"
        >
          <span className="sm:hidden text-xs font-bold leading-none">✕</span>
          <span className="hidden sm:inline">[M]</span>
        </button>
      </div>
      <div className="p-1 sm:p-1.5">
        <canvas
          ref={canvasRef}
          className="block rounded-md w-[144px] sm:w-[184px] md:w-[220px] h-auto"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
      <div className="hidden sm:flex items-center justify-between px-2.5 pb-1.5 text-[9px] text-slate-400 font-semibold">
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#22d3ee]" />
          Gem
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#f59e0b]" />
          Camp
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 rounded-sm bg-[#facc15]" />
          Door
        </span>
      </div>
    </div>
  );
}
