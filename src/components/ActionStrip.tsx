import React from 'react';
import type { Enemy, EnemySprite, FloatingPop } from '../game/types';

interface ActionStripProps {
  enemy: Enemy;
  heroAction: 'idle' | 'slash' | 'hurt';
  enemyAction: 'idle' | 'hit';
  freezeTurnsLeft: number;
  feverTurnsLeft: number;
  pops: FloatingPop[];
}

function HeroSprite({ action }: { action: 'idle' | 'slash' | 'hurt' }) {
  const animClass =
    action === 'slash' ? 'anim-hero-slash' : 'anim-hero-march';

  return (
    <svg
      viewBox="0 0 64 64"
      className={`h-14 w-14 shrink-0 ${animClass}`}
      aria-hidden="true"
    >
      {/* Torchlit shadow */}
      <ellipse cx="32" cy="56" rx="16" ry="4" fill="rgba(0,0,0,0.45)" />
      {/* Cloak */}
      <path d="M18 32 L14 52 L28 48 Z" fill="#99322c" />
      {/* Body armor */}
      <rect x="23" y="29" width="18" height="20" rx="4" fill="#5e6b7a" stroke="#9bb0c4" strokeWidth="1.5" />
      {/* Helmet */}
      <path d="M21 26 C21 15, 43 15, 43 26 L43 31 L21 31 Z" fill="#7c8b9c" stroke="#c9d6e3" strokeWidth="1.5" />
      {/* Plume */}
      <path d="M30 10 Q38 8 40 17 Q33 17 28 16 Z" fill="#f4b841" />
      {/* Visor */}
      <rect x="26" y="23" width="13" height="4" rx="1.5" fill="#120e0b" />
      <circle cx="30" cy="25" r="1.1" fill="#ffd97d" />
      <circle cx="36" cy="25" r="1.1" fill="#ffd97d" />
      {/* Shield */}
      <path d="M17 33 L26 33 L26 44 L21.5 48 L17 44 Z" fill="#2b6496" stroke="#8ed0ff" strokeWidth="1.5" />
      {/* Sword */}
      <path
        d={action === 'slash' ? 'M41 34 L59 20 L55 28 L43 38 Z' : 'M42 35 L54 18 L57 21 L45 38 Z'}
        fill="#eef3f8"
        stroke="#f4b841"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function EnemyVisual({ sprite, hit }: { sprite: EnemySprite; hit: boolean }) {
  const animClass = hit ? 'anim-enemy-hit' : 'anim-hero-march';

  if (sprite === 'chest') {
    return (
      <svg viewBox="0 0 64 64" className={`h-14 w-14 shrink-0 ${animClass}`} aria-hidden="true">
        <ellipse cx="32" cy="56" rx="17" ry="4" fill="rgba(0,0,0,0.45)" />
        <rect x="14" y="24" width="36" height="26" rx="4" fill="#6b4222" stroke="#f4b841" strokeWidth="2" />
        <path d="M14 31 L50 31" stroke="#f4b841" strokeWidth="3" />
        <rect x="28" y="27" width="8" height="10" rx="2" fill="#ffd97d" stroke="#120e0b" strokeWidth="1.5" />
      </svg>
    );
  }

  if (sprite === 'frost_wyrm') {
    return (
      <svg viewBox="0 0 64 64" className={`h-14 w-14 shrink-0 ${animClass}`} aria-hidden="true">
        <ellipse cx="32" cy="56" rx="18" ry="4" fill="rgba(0,0,0,0.45)" />
        <path d="M14 44 Q18 20 34 16 L48 22 L42 30 L50 36 L34 48 Z" fill="#2c6f96" stroke="#8ed0ff" strokeWidth="1.8" />
        <path d="M26 17 L20 9 L31 15 Z M36 16 L38 7 L43 16 Z" fill="#a2e4ff" />
        <circle cx="38" cy="24" r="2.2" fill="#ffd97d" />
      </svg>
    );
  }

  if (sprite === 'ember_golem') {
    return (
      <svg viewBox="0 0 64 64" className={`h-14 w-14 shrink-0 ${animClass}`} aria-hidden="true">
        <ellipse cx="32" cy="56" rx="19" ry="4" fill="rgba(0,0,0,0.45)" />
        <rect x="16" y="16" width="32" height="34" rx="7" fill="#4b2922" stroke="#ef6c3b" strokeWidth="2" />
        <path d="M22 28 L42 28 M24 38 L40 38" stroke="#ff9f6e" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="25" cy="23" r="2.4" fill="#ffd97d" />
        <circle cx="39" cy="23" r="2.4" fill="#ffd97d" />
      </svg>
    );
  }

  if (sprite === 'lich_king') {
    return (
      <svg viewBox="0 0 64 64" className={`h-14 w-14 shrink-0 ${animClass}`} aria-hidden="true">
        <ellipse cx="32" cy="56" rx="18" ry="4" fill="rgba(0,0,0,0.45)" />
        <path d="M18 50 L23 22 L41 22 L46 50 Z" fill="#2c2430" stroke="#f4b841" strokeWidth="1.6" />
        <circle cx="32" cy="21" r="10" fill="#dfd5c5" stroke="#120e0b" strokeWidth="1.5" />
        <path d="M21 15 L25 7 L32 13 L39 7 L43 15 Z" fill="#f4b841" />
        <circle cx="28" cy="21" r="2" fill="#46c47e" />
        <circle cx="36" cy="21" r="2" fill="#46c47e" />
      </svg>
    );
  }

  if (sprite === 'crypt_warden') {
    return (
      <svg viewBox="0 0 64 64" className={`h-14 w-14 shrink-0 ${animClass}`} aria-hidden="true">
        <ellipse cx="32" cy="56" rx="18" ry="4" fill="rgba(0,0,0,0.45)" />
        <path d="M16 50 L20 20 L44 20 L48 50 Z" fill="#3a332e" stroke="#d96b43" strokeWidth="2" />
        <path d="M20 20 L14 10 L26 16 M44 20 L50 10 L38 16" stroke="#f4b841" strokeWidth="2.5" fill="none" />
        <circle cx="27" cy="27" r="2.2" fill="#ff8a8a" />
        <circle cx="37" cy="27" r="2.2" fill="#ff8a8a" />
      </svg>
    );
  }

  // Standard dungeon monsters
  const colorMap: Record<string, { body: string; stroke: string; eye: string }> = {
    goblin: { body: '#3c6e47', stroke: '#7ee6ac', eye: '#ffd97d' },
    skeleton: { body: '#cfc4b4', stroke: '#8c7d6d', eye: '#e05252' },
    slime: { body: '#2f7a68', stroke: '#7ee6ac', eye: '#ffd97d' },
    gargoyle: { body: '#5a5552', stroke: '#b8a58e', eye: '#ff9b6a' },
  };
  const pal = colorMap[sprite] ?? colorMap.goblin;

  return (
    <svg viewBox="0 0 64 64" className={`h-14 w-14 shrink-0 ${animClass}`} aria-hidden="true">
      <ellipse cx="32" cy="56" rx="16" ry="4" fill="rgba(0,0,0,0.45)" />
      <rect x="19" y="20" width="26" height="28" rx="10" fill={pal.body} stroke={pal.stroke} strokeWidth="1.8" />
      <circle cx="27" cy="31" r="2.3" fill={pal.eye} />
      <circle cx="37" cy="31" r="2.3" fill={pal.eye} />
      <path d="M26 40 Q32 37 38 40" stroke="#120e0b" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export const ActionStrip: React.FC<ActionStripProps> = ({
  enemy,
  heroAction,
  enemyAction,
  freezeTurnsLeft,
  feverTurnsLeft,
  pops,
}) => {
  const hpRatio = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));
  const stripPops = pops.filter((p) => p.area !== 'board');

  return (
    <section
      aria-label="Battle Strip"
      className={`relative flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
        feverTurnsLeft > 0
          ? 'border-[#f4b841] bg-[#2a1f10]/90 shadow-[0_0_20px_rgba(244,184,65,0.22)]'
          : 'border-[#3d2e22] bg-[#1d1611]/95'
      }`}
    >
      {/* Hero side */}
      <div className="flex items-center gap-2">
        <HeroSprite action={heroAction} />
        <div className="hidden sm:flex flex-col">
          <span className="text-xs font-semibold tracking-wide text-[#f4b841]">DELVER</span>
          <span className="text-[11px] text-[#b8a58e]">
            {feverTurnsLeft > 0 ? `Fever ${feverTurnsLeft}t` : 'Ready'}
          </span>
        </div>
      </div>

      {/* Center enemy status */}
      <div className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1">
        <div className="flex w-full max-w-xs items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            {enemy.isBoss && (
              <span className="shrink-0 rounded bg-[#e05252]/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#ff8a8a] border border-[#e05252]/40">
                BOSS
              </span>
            )}
            <span className="truncate font-display text-sm font-bold text-[#f7eedc]">
              {enemy.name}
            </span>
          </div>
          <span className="shrink-0 tabular-nums text-xs font-semibold text-[#ffd97d]">
            {enemy.hp}/{enemy.maxHp}
          </span>
        </div>

        {/* Enemy HP bar */}
        <div className="h-2.5 w-full max-w-xs overflow-hidden rounded-full border border-[#3d2e22] bg-[#120e0b]">
          <div
            className={`h-full transition-[width] duration-200 ${
              enemy.isBoss ? 'bg-[#e05252]' : enemy.kind === 'chest' ? 'bg-[#f4b841]' : 'bg-[#d96b43]'
            }`}
            style={{ width: `${hpRatio * 100}%` }}
          />
        </div>

        {/* Intent & countdown */}
        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-[#b8a58e] truncate">{enemy.intent}</span>
          {freezeTurnsLeft > 0 ? (
            <span className="rounded-full bg-[#4fa8e8]/20 px-2 py-0.5 font-semibold text-[#8ed0ff] border border-[#4fa8e8]/40">
              Frozen {freezeTurnsLeft}t
            </span>
          ) : (
            <span
              className={`tabular-nums rounded-full px-2 py-0.5 font-bold ${
                enemy.countdown <= 1
                  ? 'bg-[#e05252]/25 text-[#ff8a8a] border border-[#e05252]/50'
                  : 'bg-[#281f18] text-[#ffd97d] border border-[#3d2e22]'
              }`}
            >
              {enemy.kind === 'chest' ? `Escapes ${enemy.countdown}t` : `Hits ${enemy.countdown}t (${enemy.atk})`}
            </span>
          )}
        </div>
      </div>

      {/* Enemy side */}
      <EnemyVisual sprite={enemy.sprite} hit={enemyAction === 'hit'} />

      {/* Floating strip pops */}
      <div className="pointer-events-none absolute inset-0 overflow-visible" aria-live="polite">
        {stripPops.map((pop, idx) => {
          const toneColor =
            pop.tone === 'damage'
              ? 'text-[#ff8a8a]'
              : pop.tone === 'gold'
                ? 'text-[#ffd97d]'
                : pop.tone === 'heal'
                  ? 'text-[#7ee6ac]'
                  : pop.tone === 'shield'
                    ? 'text-[#8ed0ff]'
                    : pop.tone === 'fever'
                      ? 'text-[#ffd97d]'
                      : 'text-[#ff6b6b]';
          return (
            <div
              key={pop.id}
              className={`anim-pop-float absolute top-1/2 left-1/2 font-display text-sm font-extrabold drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${toneColor}`}
              style={{ marginTop: `${(idx - 1) * -14}px` }}
            >
              {pop.text}
            </div>
          );
        })}
      </div>
    </section>
  );
};
