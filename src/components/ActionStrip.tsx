import React, { useEffect, useRef, useState } from 'react';
import type { Enemy, EnemySprite, FloatingPop } from '../game/types';

interface ActionStripProps {
  enemy: Enemy;
  heroAction: 'idle' | 'slash' | 'hurt';
  enemyAction: 'idle' | 'hit';
  freezeTurnsLeft: number;
  feverTurnsLeft: number;
  pops: FloatingPop[];
  combatPulse?: number;
  heroAnchorRef?: React.RefObject<HTMLDivElement | null>;
  enemyAnchorRef?: React.RefObject<HTMLDivElement | null>;
}

function HeroSprite({
  action,
  fever,
  pulse,
}: {
  action: 'idle' | 'slash' | 'hurt';
  fever: boolean;
  pulse: number;
}) {
  const animClass =
    action === 'slash'
      ? 'anim-hero-slash'
      : action === 'hurt'
        ? 'anim-hero-hurt'
        : 'anim-hero-march';

  return (
    <div className="relative flex items-center justify-center shrink-0">
      {fever && (
        <div
          className="pointer-events-none absolute -inset-1 rounded-full bg-[radial-gradient(circle,rgba(244,184,65,0.42),transparent_70%)]"
          aria-hidden="true"
        />
      )}
      <svg
        key={action !== 'idle' ? `hero-${action}-${pulse}` : 'hero-idle'}
        viewBox="0 0 64 64"
        className={`hitstop-target h-14 w-14 shrink-0 drop-shadow-[0_3px_5px_rgba(0,0,0,0.8)] ${animClass}`}
        aria-hidden="true"
      >
        {/* Torchlit shadow */}
        <ellipse cx="32" cy="56" rx="16" ry="4" fill="rgba(0,0,0,0.52)" />
        {/* Cloak */}
        <path d="M18 31 L12 52 L28 48 Z" fill="#9e2f29" stroke="#120e0b" strokeWidth="1.2" />
        {/* Pauldron & body armor */}
        <rect
          x="23"
          y="29"
          width="18"
          height="20"
          rx="4"
          fill="#5c6c7e"
          stroke="#120e0b"
          strokeWidth="1.6"
        />
        <path d="M25 31 L39 31" stroke="#b6cbe0" strokeWidth="1.4" strokeLinecap="round" />
        {/* Helmet */}
        <path
          d="M20.5 26 C20.5 14, 43.5 14, 43.5 26 L43.5 31 L20.5 31 Z"
          fill="#7e90a4"
          stroke="#120e0b"
          strokeWidth="1.6"
        />
        <path d="M24 18 Q32 14 40 18" fill="none" stroke="#dbe7f3" strokeWidth="1.4" opacity="0.8" />
        {/* Plume */}
        <path d="M29 10 Q38 6 42 17 Q33 17 27 16 Z" fill="#f4b841" stroke="#120e0b" strokeWidth="1.1" />
        {/* Visor */}
        <rect x="25.5" y="22.5" width="14" height="4.5" rx="1.5" fill="#120e0b" />
        <circle cx="30" cy="24.8" r="1.2" fill="#ffd97d" />
        <circle cx="36" cy="24.8" r="1.2" fill="#ffd97d" />
        {/* Heater Shield */}
        <path
          d="M16 32 L26.5 32 L26.5 44 L21.25 48.5 L16 44 Z"
          fill="#265f94"
          stroke="#120e0b"
          strokeWidth="1.6"
        />
        <path d="M18 34 L24.5 34 L24.5 43 L21.25 46 L18 43 Z" fill="none" stroke="#8ed0ff" strokeWidth="1.2" />
        <path d="M21.25 35.5 L21.25 43.5 M18.5 39 L24 39" stroke="#ffd97d" strokeWidth="1.5" strokeLinecap="round" />
        {/* Broadsword */}
        <path
          d={action === 'slash' ? 'M41 34 L60 18 L56 27 L43 38 Z' : 'M42 35 L55 17 L58 20 L45 38 Z'}
          fill="#f2f7fc"
          stroke="#120e0b"
          strokeWidth="1.3"
        />
        <path d="M40 33 L46 39" stroke="#f4b841" strokeWidth="2.4" strokeLinecap="round" />
      </svg>

      {/* Attack slash arc */}
      {action === 'slash' && (
        <svg
          key={`slash-arc-${pulse}`}
          viewBox="0 0 48 48"
          className="anim-slash-arc pointer-events-none absolute -right-4 top-0 h-14 w-14"
          aria-hidden="true"
        >
          <path
            d="M8 38 Q28 24 40 6"
            fill="none"
            stroke="#ffd97d"
            strokeWidth="4.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path
            d="M10 36 Q28 24 39 8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}

function EnemyVisual({
  sprite,
  hit,
  isBoss,
  frozen,
  pulse,
}: {
  sprite: EnemySprite;
  hit: boolean;
  isBoss: boolean;
  frozen: boolean;
  pulse: number;
}) {
  const animClass = hit ? 'anim-enemy-hit' : 'anim-enemy-breathe';

  const renderBody = () => {
    if (sprite === 'chest') {
      return (
        <svg
          key={hit ? `enemy-hit-${pulse}` : 'enemy-idle'}
          viewBox="0 0 64 64"
          className={`hitstop-target h-14 w-14 shrink-0 drop-shadow-[0_3px_5px_rgba(0,0,0,0.85)] ${animClass}`}
          aria-hidden="true"
        >
          <ellipse cx="32" cy="56" rx="17" ry="4" fill="rgba(0,0,0,0.5)" />
          <rect x="13" y="24" width="38" height="26" rx="4" fill="#6b4222" stroke="#120e0b" strokeWidth="2" />
          <path d="M14 25 C14 19, 50 19, 50 25 L50 31 L14 31 Z" fill="#8f582c" stroke="#120e0b" strokeWidth="1.6" />
          <path d="M14 31 L50 31" stroke="#ffd97d" strokeWidth="3" />
          <path d="M21 22 L21 50 M43 22 L43 50" stroke="#f4b841" strokeWidth="2" />
          <rect x="28" y="27" width="8" height="10" rx="2" fill="#ffd97d" stroke="#120e0b" strokeWidth="1.5" />
        </svg>
      );
    }

    if (sprite === 'frost_wyrm') {
      return (
        <svg
          key={hit ? `enemy-hit-${pulse}` : 'enemy-idle'}
          viewBox="0 0 64 64"
          className={`hitstop-target h-14 w-14 shrink-0 drop-shadow-[0_3px_6px_rgba(79,168,232,0.4)] ${animClass}`}
          aria-hidden="true"
        >
          <ellipse cx="32" cy="56" rx="18" ry="4" fill="rgba(0,0,0,0.5)" />
          <path
            d="M14 46 Q17 20 34 15 L49 21 L43 29 L51 36 L34 49 Z"
            fill="#28688e"
            stroke="#0f0a08"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M18 42 Q22 24 34 19 L44 23" fill="none" stroke="#8ed0ff" strokeWidth="1.6" />
          <path d="M25 17 L19 8 L31 14 Z M36 15 L38 6 L43 16 Z" fill="#a2e4ff" stroke="#0f0a08" strokeWidth="1.2" />
          <circle cx="38" cy="24" r="2.4" fill="#ffd97d" />
          <path d="M37 32 L45 34 L41 37" fill="none" stroke="#e6f9ff" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    }

    if (sprite === 'ember_golem') {
      return (
        <svg
          key={hit ? `enemy-hit-${pulse}` : 'enemy-idle'}
          viewBox="0 0 64 64"
          className={`hitstop-target h-14 w-14 shrink-0 drop-shadow-[0_3px_6px_rgba(239,108,59,0.45)] ${animClass}`}
          aria-hidden="true"
        >
          <ellipse cx="32" cy="56" rx="19" ry="4" fill="rgba(0,0,0,0.5)" />
          <rect x="15" y="15" width="34" height="35" rx="7" fill="#4b2922" stroke="#0f0a08" strokeWidth="2.2" />
          <rect x="17" y="17" width="30" height="31" rx="5.5" fill="none" stroke="#ef6c3b" strokeWidth="1.6" />
          <path d="M21 29 L43 29 M23 39 L41 39 M32 29 L32 45" stroke="#ff9f6e" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="25" cy="23" r="2.6" fill="#ffd97d" />
          <circle cx="39" cy="23" r="2.6" fill="#ffd97d" />
        </svg>
      );
    }

    if (sprite === 'lich_king') {
      return (
        <svg
          key={hit ? `enemy-hit-${pulse}` : 'enemy-idle'}
          viewBox="0 0 64 64"
          className={`hitstop-target h-14 w-14 shrink-0 drop-shadow-[0_3px_6px_rgba(70,196,126,0.35)] ${animClass}`}
          aria-hidden="true"
        >
          <ellipse cx="32" cy="56" rx="18" ry="4" fill="rgba(0,0,0,0.5)" />
          <path d="M17 51 L23 22 L41 22 L47 51 Z" fill="#2c2430" stroke="#f4b841" strokeWidth="1.8" />
          <circle cx="32" cy="21" r="10.5" fill="#e2d7c7" stroke="#120e0b" strokeWidth="1.8" />
          <path d="M20 15 L25 6 L32 13 L39 6 L44 15 Z" fill="#f4b841" stroke="#120e0b" strokeWidth="1.3" />
          <circle cx="28" cy="21" r="2.1" fill="#46c47e" />
          <circle cx="36" cy="21" r="2.1" fill="#46c47e" />
        </svg>
      );
    }

    if (sprite === 'crypt_warden') {
      return (
        <svg
          key={hit ? `enemy-hit-${pulse}` : 'enemy-idle'}
          viewBox="0 0 64 64"
          className={`hitstop-target h-14 w-14 shrink-0 drop-shadow-[0_3px_6px_rgba(217,107,67,0.4)] ${animClass}`}
          aria-hidden="true"
        >
          <ellipse cx="32" cy="56" rx="18" ry="4" fill="rgba(0,0,0,0.5)" />
          <path d="M15 51 L20 19 L44 19 L49 51 Z" fill="#3a332e" stroke="#0f0a08" strokeWidth="2" />
          <path d="M17 48 L22 21 L42 21 L47 48" fill="none" stroke="#d96b43" strokeWidth="1.6" />
          <path d="M20 19 L13 9 L26 15 M44 19 L51 9 L38 15" stroke="#f4b841" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <circle cx="27" cy="27" r="2.3" fill="#ff7a7a" />
          <circle cx="37" cy="27" r="2.3" fill="#ff7a7a" />
        </svg>
      );
    }

    // Standard dungeon monsters
    const colorMap: Record<string, { body: string; stroke: string; eye: string }> = {
      goblin: { body: '#3a6f46', stroke: '#7ee6ac', eye: '#ffd97d' },
      skeleton: { body: '#d5cab9', stroke: '#9e8e7c', eye: '#ff5c5c' },
      slime: { body: '#2c7e6a', stroke: '#7ee6ac', eye: '#ffd97d' },
      gargoyle: { body: '#5a5450', stroke: '#b8a58e', eye: '#ff9b6a' },
    };
    const pal = colorMap[sprite] ?? colorMap.goblin;

    return (
      <svg
        key={hit ? `enemy-hit-${pulse}` : 'enemy-idle'}
        viewBox="0 0 64 64"
        className={`hitstop-target h-14 w-14 shrink-0 drop-shadow-[0_3px_5px_rgba(0,0,0,0.85)] ${animClass}`}
        aria-hidden="true"
      >
        <ellipse cx="32" cy="56" rx="16" ry="4" fill="rgba(0,0,0,0.5)" />
        <rect
          x="18"
          y="19"
          width="28"
          height="29"
          rx="10"
          fill={pal.body}
          stroke="#120e0b"
          strokeWidth="2"
        />
        <rect
          x="20"
          y="21"
          width="24"
          height="25"
          rx="8"
          fill="none"
          stroke={pal.stroke}
          strokeWidth="1.3"
          opacity="0.7"
        />
        {sprite === 'goblin' && (
          <>
            <path d="M18 27 L11 22 L18 32 Z" fill={pal.body} stroke="#120e0b" strokeWidth="1.4" />
            <path d="M46 27 L53 22 L46 32 Z" fill={pal.body} stroke="#120e0b" strokeWidth="1.4" />
          </>
        )}
        {sprite === 'gargoyle' && (
          <>
            <path d="M21 20 L16 11 L26 18 Z" fill={pal.body} stroke="#120e0b" strokeWidth="1.4" />
            <path d="M43 20 L48 11 L38 18 Z" fill={pal.body} stroke="#120e0b" strokeWidth="1.4" />
          </>
        )}
        <circle cx="27" cy="31" r="2.5" fill={pal.eye} />
        <circle cx="37" cy="31" r="2.5" fill={pal.eye} />
        <path d="M26 40 Q32 37 38 40" stroke="#120e0b" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </svg>
    );
  };

  return (
    <div className="relative flex items-center justify-center shrink-0">
      {isBoss && (
        <div
          className="pointer-events-none absolute -inset-1.5 rounded-full bg-[radial-gradient(circle,rgba(224,82,82,0.36),transparent_70%)]"
          aria-hidden="true"
        />
      )}
      {renderBody()}
      {frozen && (
        <svg
          viewBox="0 0 64 64"
          className="pointer-events-none absolute inset-0 h-14 w-14 opacity-80"
          aria-hidden="true"
        >
          <polygon
            points="14,48 18,16 32,10 46,16 50,48"
            fill="rgba(124, 212, 255, 0.22)"
            stroke="#a2e4ff"
            strokeWidth="1.8"
          />
          <path d="M20 22 L32 32 L44 22 M22 42 L32 32 L42 42" stroke="#e6f9ff" strokeWidth="1.4" fill="none" />
        </svg>
      )}
    </div>
  );
}

export const ActionStrip: React.FC<ActionStripProps> = ({
  enemy,
  heroAction,
  enemyAction,
  freezeTurnsLeft,
  feverTurnsLeft,
  pops,
  combatPulse = 0,
  heroAnchorRef,
  enemyAnchorRef,
}) => {
  const hpRatio = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));
  const [trailRatio, setTrailRatio] = useState(hpRatio);
  const prevEnemyIdRef = useRef(enemy.id);

  useEffect(() => {
    if (prevEnemyIdRef.current !== enemy.id) {
      prevEnemyIdRef.current = enemy.id;
      setTrailRatio(hpRatio);
      return;
    }
    const timer = window.setTimeout(() => {
      setTrailRatio(hpRatio);
    }, 90);
    return () => window.clearTimeout(timer);
  }, [enemy.id, hpRatio]);

  const stripPops = pops.filter((p) => p.area !== 'board');
  const enemyUrgent = freezeTurnsLeft <= 0 && enemy.countdown <= 1;

  return (
    <section
      aria-label="Battle Strip"
      className={`stone-panel relative flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
        feverTurnsLeft > 0
          ? 'border-[#f4b841] bg-[#2a1f10]/95 shadow-[0_0_24px_rgba(244,184,65,0.28)]'
          : enemy.isBoss
            ? 'border-[#e05252]/55 bg-[#211514]/95'
            : 'border-[#4a3728] bg-[#1d1611]/95'
      }`}
    >
      {/* Hero side */}
      <div ref={heroAnchorRef} className="flex items-center gap-2">
        <HeroSprite action={heroAction} fever={feverTurnsLeft > 0} pulse={combatPulse} />
        <div className="hidden sm:flex flex-col">
          <span className="text-xs font-extrabold tracking-wide text-[#f4b841]">DELVER</span>
          <span className="text-[11px] font-medium text-[#b8a58e]">
            {feverTurnsLeft > 0 ? `Fever ${feverTurnsLeft}t` : 'Ready'}
          </span>
        </div>
      </div>

      {/* Center enemy status */}
      <div className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1">
        <div className="flex w-full max-w-xs items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            {enemy.isBoss && (
              <span className="shrink-0 rounded border border-[#e05252]/60 bg-[#e05252]/25 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-[#ff9494]">
                BOSS
              </span>
            )}
            <span className="truncate font-display text-sm font-bold text-[#f7eedc]">
              {enemy.name}
            </span>
          </div>
          <span className="shrink-0 tabular-nums text-xs font-extrabold text-[#ffd97d]">
            {enemy.hp}/{enemy.maxHp}
          </span>
        </div>

        {/* Chunkier Trailing-Damage Enemy HP bar */}
        <div className="relative h-3.5 w-full max-w-xs overflow-hidden rounded-full border border-[#4a3728] bg-[#120e0b] shadow-inner">
          {/* Trailing damage bar */}
          <div
            className="absolute inset-y-0 left-0 bg-[#ffe49e]/75 transition-[width] duration-500 ease-out"
            style={{ width: `${trailRatio * 100}%` }}
          />
          {/* Primary HP fill */}
          <div
            className={`relative h-full transition-[width] duration-150 ${
              enemy.isBoss
                ? 'bg-gradient-to-r from-[#b82828] to-[#f06565]'
                : enemy.kind === 'chest'
                  ? 'bg-gradient-to-r from-[#c4831a] to-[#ffd97d]'
                  : 'bg-gradient-to-r from-[#b84828] to-[#f08354]'
            }`}
            style={{ width: `${hpRatio * 100}%` }}
          >
            <div className="absolute inset-x-0 top-0 h-[40%] bg-white/20" />
          </div>
        </div>

        {/* Intent & countdown */}
        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-[#c7b59e] truncate font-medium">{enemy.intent}</span>
          {freezeTurnsLeft > 0 ? (
            <span className="rounded-full border border-[#56c2f0]/60 bg-[#17364a] px-2 py-0.5 font-bold text-[#a2e4ff]">
              Frozen {freezeTurnsLeft}t
            </span>
          ) : (
            <span
              className={`tabular-nums rounded-full border px-2 py-0.5 font-extrabold ${
                enemyUrgent
                  ? 'anim-urgency-pulse border-[#ff9b9b] bg-[#c93434] text-white'
                  : 'border-[#4a3728] bg-[#281f18] text-[#ffd97d]'
              }`}
            >
              {enemy.kind === 'chest'
                ? `Escapes ${enemy.countdown}t`
                : `Hits ${enemy.countdown}t (${enemy.atk})`}
            </span>
          )}
        </div>
      </div>

      {/* Enemy side */}
      <div ref={enemyAnchorRef} className="flex items-center justify-center">
        <EnemyVisual
          sprite={enemy.sprite}
          hit={enemyAction === 'hit'}
          isBoss={enemy.isBoss}
          frozen={freezeTurnsLeft > 0}
          pulse={combatPulse}
        />
      </div>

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
