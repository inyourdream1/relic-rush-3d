import React from 'react';
import { KeyColor } from '../game/types';

export function RelicRushLogo({ className = 'w-72 h-auto' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 360 108"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Relic Rush 3D"
    >
      {/* Carved Weathered Slate Crest Behind Title */}
      <path
        d="M180 4L204 20L196 42L180 50L164 42L156 20L180 4Z"
        fill="#0f172a"
        stroke="#22d3ee"
        strokeWidth="2.4"
      />
      {/* Faceted Glowing Electric Cyan Diamond Inside Crest */}
      <polygon points="180,10 194,23 180,43 166,23" fill="#22d3ee" stroke="#083344" strokeWidth="2" />
      <polygon points="180,10 187,23 180,43" fill="#a5f3fc" opacity="0.75" />
      <polygon points="180,10 194,23 180,23" fill="#ffffff" opacity="0.7" />

      {/* Carved Weathered Slate Stone Side Wings with Cyan Crystal Trim */}
      <path d="M22 44H142L150 52H28L22 44Z" fill="#334155" stroke="#64748b" strokeWidth="1" />
      <path d="M338 44H218L210 52H332L338 44Z" fill="#334155" stroke="#64748b" strokeWidth="1" />
      <rect x="44" y="96" width="272" height="2.5" rx="1.25" fill="#22d3ee" opacity="0.6" />
      <polygon points="180,91 186,97.5 180,104 174,97.5" fill="#f43f5e" stroke="#0f172a" strokeWidth="1.5" />

      {/* Carved Cool-White Serif Wordmark with deep slate-navy outer stroke */}
      <text
        x="180"
        y="83"
        textAnchor="middle"
        fontFamily="Georgia, 'Palatino Linotype', serif"
        fontWeight="900"
        fontSize="43"
        letterSpacing="4"
        fill="#f1f5f9"
        stroke="#09111f"
        strokeWidth="6.5"
        style={{ paintOrder: 'stroke fill' }}
      >
        RELIC RUSH
      </text>
    </svg>
  );
}

export function HeartIcon({ filled, className = 'w-6 h-6' }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 21.2C11.6 21.2 4 15.6 2.6 9.8C1.7 6.1 4.4 3.2 7.8 3.2C9.7 3.2 11.2 4.2 12 5.7C12.8 4.2 14.3 3.2 16.2 3.2C19.6 3.2 22.3 6.1 21.4 9.8C20 15.6 12.4 21.2 12 21.2Z"
        fill={filled ? '#f43f5e' : '#1e293b'}
        stroke="#09111f"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {filled ? (
        <>
          <path d="M6.4 6.5C7.3 5.5 8.7 5.5 9.6 6.4" stroke="#fda4af" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M12 18.6C15.2 16 18.2 12.6 19.1 9.4" stroke="#be123c" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <path
          d="M7.5 6.8C8.5 6.1 9.6 6.4 10.5 7.4"
          stroke="#475569"
          strokeWidth="1.4"
          strokeLinecap="round"
          fill="none"
        />
      )}
    </svg>
  );
}

export function DiamondIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <polygon
        points="6,4 18,4 22,10 12,21 2,10"
        fill="#22d3ee"
        stroke="#082f49"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon points="6,4 12,10 2,10" fill="#cffafe" />
      <polygon points="18,4 22,10 12,10" fill="#67e8f9" />
      <polygon points="12,10 22,10 12,21" fill="#0891b2" />
    </svg>
  );
}

export function RubyIcon({ active = true, className = 'w-5 h-5' }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <polygon
        points="12,2 20,9 17,21 7,21 4,9"
        fill={active ? '#f43f5e' : '#1e293b'}
        stroke="#09111f"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {active && (
        <>
          <polygon points="12,2 20,9 12,10" fill="#fda4af" opacity="0.88" />
          <polygon points="12,10 20,9 17,21" fill="#be123c" />
        </>
      )}
    </svg>
  );
}

export function KeyIcon({ color, className = 'w-5 h-5' }: { color: KeyColor; className?: string }) {
  const fill = color === 'bronze' ? '#df7f3b' : color === 'silver' ? '#dbe7f5' : '#ffd046';
  const hi = color === 'bronze' ? '#f7b57c' : color === 'silver' ? '#ffffff' : '#fff2a6';
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M7.5 16.5C4.5 16.5 2.5 14.3 2.5 11.5C2.5 8.7 4.5 6.5 7.5 6.5C9.8 6.5 11.7 8 12.3 10H21.5V13.5H19V16H16V13.5H12.3C11.7 15.3 9.8 16.5 7.5 16.5Z"
        fill={fill}
        stroke="#0f172a"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <circle cx="7.5" cy="11.5" r="2.1" fill="#0f172a" />
      <path d="M13 11.2H20.2" stroke={hi} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function StarIcon({ filled, className = 'w-5 h-5' }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <polygon
        points="12,2.5 15,8.7 21.8,9.6 16.8,14.4 18.1,21.2 12,17.9 5.9,21.2 7.2,14.4 2.2,9.6 9,8.7"
        fill={filled ? '#22d3ee' : '#1e293b'}
        stroke="#09111f"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {filled && <polygon points="12,4.5 14.1,9.1 12,11.6 9.9,9.1" fill="#cffafe" opacity="0.88" />}
    </svg>
  );
}

export function UndoIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M9 14L4 9L9 4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 9H14.5C17.8 9 20.5 11.7 20.5 15C20.5 18.3 17.8 21 14.5 21H11" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function RestartIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M20 12A8 8 0 1 1 17.6 6.3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M20 4V9H15" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MapIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
      <rect x="14" y="4" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
      <rect x="3" y="13" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
      <rect x="14" y="13" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

export function PauseIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="6" y="4.5" width="4.5" height="15" rx="1.2" />
      <rect x="13.5" y="4.5" width="4.5" height="15" rx="1.2" />
    </svg>
  );
}

export function SoundIcon({ muted, className = 'w-4 h-4' }: { muted: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M11 5L6 9H3V15H6L11 19V5Z" fill="currentColor" />
      {muted ? (
        <path d="M15.5 9.5L21 15M21 9.5L15.5 15" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      ) : (
        <>
          <path d="M15 9.2C16.4 10.6 16.4 13.4 15 14.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M17.8 6.8C20.5 9.6 20.5 14.4 17.8 17.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function ArrowChevron({ dir, className = 'w-6 h-6' }: { dir: 'up' | 'down' | 'left' | 'right'; className?: string }) {
  const rot = dir === 'up' ? 0 : dir === 'right' ? 90 : dir === 'down' ? 180 : 270;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={{ transform: `rotate(${rot}deg)` }}
      aria-hidden="true"
    >
      <path d="M6 15L12 9L18 15" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PurpleDiamondIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <polygon
        points="6,4 18,4 22,10 12,21 2,10"
        fill="#a855f7"
        stroke="#1e1b4b"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon points="6,4 12,10 2,10" fill="#f3e8ff" />
      <polygon points="18,4 22,10 12,10" fill="#d8b4fe" />
      <polygon points="12,10 22,10 12,21" fill="#7e22ce" />
    </svg>
  );
}

export function MalletIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M5 19L12.5 11.5"
        stroke="#b4783c"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <rect
        x="11"
        y="3.5"
        width="9"
        height="6.2"
        rx="1.5"
        transform="rotate(45 15.5 6.6)"
        fill="#eab308"
        stroke="#0f172a"
        strokeWidth="1.6"
      />
      <path d="M13.6 6.2L17.4 10" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function HookIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M5 19L14 10" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="2.5 2.5" />
      <path
        d="M12.5 5.5L19 5L18.5 11.5M18.8 5.2L13 11"
        stroke="#e2e8f0"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="13" cy="11" r="2.2" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.4" />
    </svg>
  );
}

export function FreezeIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M5 19L12.5 11.5" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
      <polygon
        points="14.5,3 21,9.5 16.5,14 10,7.5"
        fill="#67e8f9"
        stroke="#083344"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M14.5 5.5L18.5 9.5" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function ArmorIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 3L19.5 6.2V12.2C19.5 16.7 16.2 20.1 12 21.5C7.8 20.1 4.5 16.7 4.5 12.2V6.2L12 3Z"
        fill="#22d3ee"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M12 6.5V17.5M8.5 10.5H15.5" stroke="#67e8f9" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ClockIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2.2" />
      <path d="M12 7.5V12.2L15.2 14.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PhaseBootsIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M8.5 5.5H14V13L18.8 15.2C19.6 15.6 20 16.3 20 17.2V19H7.5V7C7.5 6.2 8 5.5 8.5 5.5Z"
        fill="#a855f7"
        stroke="#0f172a"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M7.5 19H20" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M3.5 9.5L8.2 8.2L6.8 11.8L3.5 9.5Z" fill="#67e8f9" stroke="#083344" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M4.2 13.4L8 12.6L7.2 15.2" stroke="#c4b5fd" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SettingsIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M19.4 15A1.65 1.65 0 0 0 19.73 16.82L19.79 16.88A2 2 0 1 1 16.96 19.71L16.9 19.65A1.65 1.65 0 0 0 15.08 19.32A1.65 1.65 0 0 0 14.08 20.83V21A2 2 0 1 1 10.08 21V20.91A1.65 1.65 0 0 0 9 19.4A1.65 1.65 0 0 0 7.18 19.73L7.12 19.79A2 2 0 1 1 4.29 16.96L4.35 16.9A1.65 1.65 0 0 0 4.68 15.08A1.65 1.65 0 0 0 3.17 14.08H3A2 2 0 1 1 3 10.08H3.09A1.65 1.65 0 0 0 4.6 9A1.65 1.65 0 0 0 4.27 7.18L4.21 7.12A2 2 0 1 1 7.04 4.29L7.1 4.35A1.65 1.65 0 0 0 8.92 4.68H9A1.65 1.65 0 0 0 10 3.17V3A2 2 0 1 1 14 3V3.09A1.65 1.65 0 0 0 15 4.6A1.65 1.65 0 0 0 16.82 4.27L16.88 4.21A2 2 0 1 1 19.71 7.04L19.65 7.1A1.65 1.65 0 0 0 19.32 8.92V9A1.65 1.65 0 0 0 20.83 10H21A2 2 0 1 1 21 14H20.91A1.65 1.65 0 0 0 19.4 15Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StopwatchIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M9.5 2.5H14.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M12 2.5V5.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M18.4 6.6L19.8 5.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="12" cy="13.2" r="7.8" stroke="currentColor" strokeWidth="2.1" />
      <path d="M12 9.4V13.4L15 15" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
