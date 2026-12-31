import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GRID_SIZE, TILE_META } from '../game/config';
import { audio } from '../game/audio';
import { extendPath, isChainExecutable, previewChainEffect } from '../game/logic';
import type { FloatingPop, GridPos, RunState, Tile, TileKind } from '../game/types';

interface GameBoardProps {
  run: RunState;
  gamepadCursor: GridPos | null;
  gamepadLinkingPath: GridPos[];
  onExecuteChain: (path: GridPos[]) => void;
  onUnlockAudio: () => void;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const MAX_PARTICLES = 90;

function TileEmblem({ kind, charged }: { kind: TileKind; charged: boolean }) {
  const accent = TILE_META[kind].accent;
  const stroke = charged ? '#fff2b2' : accent;

  switch (kind) {
    case 'sword':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <path d="M27 7 L15 19 L17 21 L29 9 Z" fill={stroke} />
          <path d="M12 18 L18 24 M11 25 L8 28" stroke="#f4b841" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'skull':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <path d="M10 17 C10 10, 26 10, 26 17 C26 21, 23 23, 22 25 L14 25 C13 23, 10 21, 10 17 Z" fill={stroke} />
          <circle cx="14.5" cy="17.5" r="2.1" fill="#120e0b" />
          <circle cx="21.5" cy="17.5" r="2.1" fill="#120e0b" />
          <path d="M16 25 L16 28 M20 25 L20 28" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <path d="M10 9 L26 9 L26 19 C26 24, 18 28, 18 28 C18 28, 10 24, 10 19 Z" fill="none" stroke={stroke} strokeWidth="2.6" />
          <path d="M18 12 L18 24 M13 16 L23 16" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'potion':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <rect x="15" y="7" width="6" height="4" rx="1" fill="#f7eedc" />
          <path d="M15 11 L21 11 L26 21 C27 25, 24 28, 18 28 C12 28, 9 25, 10 21 Z" fill={stroke} />
          <path d="M15 20 L21 20 M18 17 L18 23" stroke="#120e0b" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'coin':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <circle cx="18" cy="18" r="9.5" fill="#f4b841" stroke="#fff2b2" strokeWidth="1.8" />
          <path d="M18 12 L22 18 L18 24 L14 18 Z" fill="#8f5c0d" />
        </svg>
      );
    case 'chest':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <rect x="8" y="13" width="20" height="15" rx="3" fill="#9a5c22" stroke="#ffd97d" strokeWidth="2" />
          <path d="M8 18 L28 18" stroke="#ffd97d" strokeWidth="2.2" />
          <rect x="16" y="16" width="4" height="5" rx="1" fill="#ffd97d" />
        </svg>
      );
    case 'fire':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <path d="M18 7 C22 12, 26 16, 25 22 C24 26, 21 28, 18 28 C14 28, 11 25, 11 21 C11 16, 15 13, 18 7 Z" fill={stroke} />
          <path d="M18 16 C20 19, 21 21, 20 24 C19 25, 17 25, 16 24 C15 22, 16 19, 18 16 Z" fill="#ffd97d" />
        </svg>
      );
    case 'frost':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <path d="M18 7 L18 29 M8 18 L28 18 M11 11 L25 25 M25 11 L11 25" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="18" cy="18" r="3" fill="#120e0b" stroke={stroke} strokeWidth="2" />
        </svg>
      );
    case 'shock':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
          <path d="M20 7 L11 19 L18 19 L15 29 L25 16 L18 16 Z" fill={stroke} />
        </svg>
      );
  }
}

export const GameBoard: React.FC<GameBoardProps> = ({
  run,
  gamepadCursor,
  gamepadLinkingPath,
  onExecuteChain,
  onUnlockAudio,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>(
    Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      color: '#ffd97d',
    }))
  );
  const rafRef = useRef<number | null>(null);
  const [dragPath, setDragPath] = useState<GridPos[]>([]);
  const draggingPointerId = useRef<number | null>(null);

  const activePath = dragPath.length > 0 ? dragPath : gamepadLinkingPath;
  const preview = useMemo(() => previewChainEffect(run, activePath), [run, activePath]);

  const spawnParticleBurst = useCallback((normX: number, normY: number, color: string, count = 12) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pool = particlesRef.current;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i++) {
      if (!pool[i].active) {
        const angle = (Math.PI * 2 * spawned) / count + Math.random() * 0.5;
        const speed = 1.4 + Math.random() * 2.8;
        pool[i].active = true;
        pool[i].x = normX * canvas.width;
        pool[i].y = normY * canvas.height;
        pool[i].vx = Math.cos(angle) * speed;
        pool[i].vy = Math.sin(angle) * speed - 0.6;
        pool[i].life = 1;
        pool[i].maxLife = 18 + Math.random() * 14;
        pool[i].size = 2.5 + Math.random() * 2.5;
        pool[i].color = color;
        spawned += 1;
      }
    }

    if (rafRef.current === null) {
      const tick = () => {
        const cvs = canvasRef.current;
        if (!cvs) {
          rafRef.current = null;
          return;
        }
        const ctx = cvs.getContext('2d');
        if (!ctx) {
          rafRef.current = null;
          return;
        }
        ctx.clearRect(0, 0, cvs.width, cvs.height);
        let anyActive = false;
        for (const p of particlesRef.current) {
          if (!p.active) continue;
          anyActive = true;
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.12;
          p.life += 1;
          const alpha = Math.max(0, 1 - p.life / p.maxLife);
          if (alpha <= 0) {
            p.active = false;
            continue;
          }
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (anyActive) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const boardEl = boardRef.current;
    if (!canvas || !boardEl) return;
    const syncSize = () => {
      const rect = boardEl.getBoundingClientRect();
      canvas.width = Math.max(240, Math.floor(rect.width));
      canvas.height = Math.max(240, Math.floor(rect.height));
    };
    syncSize();
    const obs = new ResizeObserver(syncSize);
    obs.observe(boardEl);
    return () => {
      obs.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const getCellFromClientPoint = useCallback(
    (clientX: number, clientY: number, forgiveDiagonal: boolean): GridPos | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const cellW = rect.width / GRID_SIZE;
      const cellH = rect.height / GRID_SIZE;
      const relX = (clientX - rect.left) / cellW;
      const relY = (clientY - rect.top) / cellH;
      const col = Math.min(GRID_SIZE - 1, Math.max(0, Math.floor(relX)));
      const row = Math.min(GRID_SIZE - 1, Math.max(0, Math.floor(relY)));

      if (forgiveDiagonal) {
        // Forgiving inner hitbox prevents accidental corner-clipping when swiping diagonally
        const dx = Math.abs(relX - (col + 0.5));
        const dy = Math.abs(relY - (row + 0.5));
        if (dx > 0.43 || dy > 0.43) {
          return null;
        }
      }
      return { row, col };
    },
    []
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (run.phase !== 'playing') return;
    onUnlockAudio();
    const pos = getCellFromClientPoint(e.clientX, e.clientY, false);
    if (!pos) return;
    const tile = run.board[pos.row]?.[pos.col];
    if (!tile || tile.hazard?.kind === 'ice') return;

    draggingPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragPath([pos]);
    audio.playChainStep(0, run.feverTurnsLeft > 0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerId.current !== e.pointerId) return;
    const pos = getCellFromClientPoint(e.clientX, e.clientY, true);
    if (!pos) return;

    setDragPath((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      if (last.row === pos.row && last.col === pos.col) return prev;

      const res = extendPath(run.board, prev, pos);
      if (res.action === 'add') {
        audio.playChainStep(res.path.length - 1, run.feverTurnsLeft > 0);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(10);
        }
        return res.path;
      }
      if (res.action === 'backtrack') {
        audio.playBacktrack();
        return res.path;
      }
      return prev;
    });
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (draggingPointerId.current !== e.pointerId) return;
    draggingPointerId.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!cancelled && isChainExecutable(run.board, dragPath)) {
      const burstColor =
        run.feverTurnsLeft > 0 || dragPath.some((p) => run.board[p.row][p.col].charged)
          ? '#ffd97d'
          : TILE_META[run.board[dragPath[0].row][dragPath[0].col].kind].accent;
      for (const pos of dragPath) {
        spawnParticleBurst(
          (pos.col + 0.5) / GRID_SIZE,
          (pos.row + 0.5) / GRID_SIZE,
          burstColor,
          dragPath.length >= 6 ? 14 : 8
        );
      }
      if (dragPath.length >= 6 && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(22);
      }
      onExecuteChain(dragPath);
    }
    setDragPath([]);
  };

  const pathSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of activePath) set.add(`${p.row},${p.col}`);
    return set;
  }, [activePath]);

  const boardPops = run.pops.filter((p): p is FloatingPop & { row: number; col: number } =>
    p.area === 'board' && typeof p.row === 'number' && typeof p.col === 'number'
  );

  const linePoints = activePath
    .map((p) => `${((p.col + 0.5) / GRID_SIZE) * 100},${((p.row + 0.5) / GRID_SIZE) * 100}`)
    .join(' ');

  return (
    <div className="relative flex w-full flex-col items-center justify-center">
      {/* Live chain preview pill */}
      <div className="mb-1.5 flex h-6 items-center justify-center">
        {activePath.length > 0 ? (
          <div
            className={`rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide shadow-sm ${
              preview.valid
                ? preview.hasCharged || run.feverTurnsLeft > 0
                  ? 'border-[#ffd97d] bg-[#3b2a10] text-[#ffd97d]'
                  : 'border-[#f4b841]/60 bg-[#281f18] text-[#f7eedc]'
                : 'border-[#3d2e22] bg-[#1d1611] text-[#b8a58e]'
            }`}
          >
            {preview.summary}
          </div>
        ) : (
          <div className="text-[11px] font-medium text-[#b8a58e]">
            Drag 3+ matching tiles (or link Sword to Skull)
          </div>
        )}
      </div>

      {/* 6x6 Interactive Grid */}
      <div
        ref={boardRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        role="application"
        aria-label="6 by 6 Relic Match Dungeon Board"
        className={`relative aspect-square w-full max-w-[min(92vw,52dvh)] sm:max-w-[min(78vw,54dvh)] lg:max-w-[460px] select-none rounded-2xl border-2 p-1.5 sm:p-2 touch-none ${
          run.feverTurnsLeft > 0
            ? 'border-[#f4b841] bg-[#1c140d] shadow-[0_0_28px_rgba(244,184,65,0.28)]'
            : 'border-[#3d2e22] bg-[#18120e] shadow-[0_14px_34px_rgba(0,0,0,0.65)]'
        } ${run.shakeLevel > 0 ? 'anim-board-shake' : ''}`}
      >
        <div className="grid h-full w-full grid-cols-6 grid-rows-6 gap-1 sm:gap-1.5">
          {run.board.map((row) =>
            row.map((tile: Tile) => {
              const meta = TILE_META[tile.kind];
              const isSelected = pathSet.has(`${tile.row},${tile.col}`);
              const isCursor =
                gamepadCursor?.row === tile.row && gamepadCursor?.col === tile.col;
              const isIce = tile.hazard?.kind === 'ice';
              const isBomb = tile.hazard?.kind === 'bomb';
              const isVenom = tile.hazard?.kind === 'venom';

              return (
                <div
                  key={tile.id}
                  style={{
                    backgroundColor: meta.fill,
                    borderColor: isSelected
                      ? run.feverTurnsLeft > 0 || tile.charged
                        ? '#ffd97d'
                        : meta.accent
                      : tile.charged
                        ? '#f4b841'
                        : meta.border,
                    boxShadow: isSelected
                      ? `0 0 14px ${meta.glow}`
                      : tile.charged
                        ? '0 0 12px rgba(244, 184, 65, 0.5)'
                        : undefined,
                  }}
                  className={`anim-tile-pop relative flex items-center justify-center rounded-xl border-2 transition-transform duration-100 ${
                    isSelected ? 'scale-[0.93] ring-2 ring-[#ffd97d]/80' : 'scale-100'
                  } ${tile.charged ? 'anim-relic-pulse' : ''} ${
                    isCursor ? 'outline-2 outline-offset-1 outline-[#ffd97d]' : ''
                  }`}
                >
                  <TileEmblem kind={tile.kind} charged={tile.charged} />

                  {/* Charged Relic badge */}
                  {tile.charged && (
                    <span className="absolute -top-1 -right-1 rounded-full bg-[#f4b841] px-1 text-[9px] font-black text-[#120e0b] shadow">
                      x2
                    </span>
                  )}

                  {/* Skull HP & countdown */}
                  {tile.kind === 'skull' && (
                    <>
                      <span className="tabular-nums absolute top-0.5 left-1 text-[10px] font-extrabold text-[#ff9b9b] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        {tile.hp}
                      </span>
                      <span
                        className={`tabular-nums absolute bottom-0.5 right-1 rounded px-1 text-[9px] font-bold ${
                          (tile.countdown ?? 3) <= 1
                            ? 'bg-[#e05252] text-white'
                            : 'bg-[#120e0b]/85 text-[#ffd97d]'
                        }`}
                      >
                        {tile.countdown}t
                      </span>
                    </>
                  )}

                  {/* Hazard Overlays */}
                  {isIce && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[10px] bg-[#7cd4ff]/28 border border-[#a2e4ff]/70">
                      <span className="rounded bg-[#102536]/90 px-1 text-[9px] font-bold text-[#a2e4ff]">
                        ICE
                      </span>
                    </div>
                  )}
                  {isBomb && (
                    <span className="tabular-nums absolute -top-1 -left-1 rounded-full bg-[#ef6c3b] px-1.5 text-[9px] font-black text-[#120e0b] shadow">
                      B:{tile.hazard?.turnsLeft}
                    </span>
                  )}
                  {isVenom && (
                    <span className="absolute bottom-0.5 left-1 rounded bg-[#275e42] px-1 text-[8px] font-bold text-[#9cf5c5]">
                      VENOM
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* SVG Chain Link Overlay */}
        {activePath.length >= 2 && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-1.5 sm:inset-2 h-[calc(100%-0.75rem)] w-[calc(100%-0.75rem)] sm:h-[calc(100%-1rem)] sm:w-[calc(100%-1rem)]"
            aria-hidden="true"
          >
            <polyline
              points={linePoints}
              fill="none"
              stroke={run.feverTurnsLeft > 0 || preview.hasCharged ? '#ffd97d' : '#f4b841'}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.88"
            />
          </svg>
        )}

        {/* Pooled Canvas2D Particle Layer */}
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full rounded-2xl"
          aria-hidden="true"
        />

        {/* Floating Board Pops */}
        <div className="pointer-events-none absolute inset-0 overflow-visible" aria-live="polite">
          {boardPops.map((pop) => (
            <div
              key={pop.id}
              style={{
                left: `${((pop.col + 0.5) / GRID_SIZE) * 100}%`,
                top: `${((pop.row + 0.5) / GRID_SIZE) * 100}%`,
              }}
              className={`anim-pop-float absolute font-display text-xs sm:text-sm font-black drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
                pop.tone === 'gold'
                  ? 'text-[#ffd97d]'
                  : pop.tone === 'fever'
                    ? 'text-[#ffe985]'
                    : 'text-[#ff7a7a]'
              }`}
            >
              {pop.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
