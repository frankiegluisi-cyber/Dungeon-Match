import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { GRID_SIZE, TILE_META } from '../game/config';
import { audio } from '../game/audio';
import { extendPath, isChainExecutable, previewChainEffect } from '../game/logic';
import type { FloatingPop, GridPos, RunState, SkillId, Tile, TileKind } from '../game/types';

export interface SkillBurstEvent {
  seq: number;
  skillId: SkillId;
  positions?: GridPos[];
}

export interface ComboBannerState {
  seq: number;
  text: string;
  tone: 'nice' | 'brutal' | 'fury';
}

interface GameBoardProps {
  run: RunState;
  gamepadCursor: GridPos | null;
  gamepadLinkingPath: GridPos[];
  hitstopActive?: boolean;
  combatPulse?: number;
  skillBurstEvent?: SkillBurstEvent | null;
  comboBanner?: ComboBannerState | null;
  boardContainerRef?: React.RefObject<HTMLDivElement | null>;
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
  kind: 'spark' | 'ember';
}

interface Shockwave {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

const MAX_PARTICLES = 150;
const MAX_SHOCKWAVES = 16;

function TileEmblem({
  kind,
  charged,
  urgent,
}: {
  kind: TileKind;
  charged: boolean;
  urgent?: boolean;
}) {
  const accent = TILE_META[kind].accent;
  const stroke = charged ? '#fff4bd' : accent;

  switch (kind) {
    case 'sword':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Blade shadow & bevel */}
          <path
            d="M28.5 5.5 L29.5 11.5 L17.5 23.5 L13.5 19.5 L25.5 7.5 Z"
            fill="#d9e5f0"
            stroke="#0f0a08"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M28.5 5.5 L25.5 7.5 L13.5 19.5 L15.5 21.5 Z" fill="#ffffff" opacity="0.75" />
          <path d="M28.5 5.5 L29.5 11.5 L17.5 23.5 L15.5 21.5 Z" fill="#8ea4ba" opacity="0.85" />
          {/* Specular glint */}
          <path d="M25.5 9.5 L22 13" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
          {/* Crossguard */}
          <path
            d="M10.5 17.5 L19.5 26.5"
            stroke="#0f0a08"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <path
            d="M10.5 17.5 L19.5 26.5"
            stroke="#f4b841"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Grip & pommel */}
          <path d="M13.5 23.5 L8.5 28.5" stroke="#0f0a08" strokeWidth="3.8" strokeLinecap="round" />
          <path d="M13.5 23.5 L8.5 28.5" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="7.8" cy="29.2" r="2.2" fill="#ffd97d" stroke="#0f0a08" strokeWidth="1.2" />
        </svg>
      );
    case 'skull':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Cranium */}
          <path
            d="M9.5 16.5 C9.5 9.5, 26.5 9.5, 26.5 16.5 C26.5 20.5, 23.5 22.8, 22.2 24.5 L22.2 28 L13.8 28 L13.8 24.5 C12.5 22.8, 9.5 20.5, 9.5 16.5 Z"
            fill="#ede0d4"
            stroke="#0f0a08"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Brow highlight */}
          <path
            d="M12.5 14 C14.5 11.2, 21.5 11.2, 23.5 14"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Cheek shadow */}
          <path d="M11 19.5 Q18 22.5 25 19.5" fill="none" stroke="#b9a496" strokeWidth="1.2" />
          {/* Eye sockets */}
          <ellipse cx="14.2" cy="17.5" rx="2.5" ry="2.7" fill="#120e0b" />
          <ellipse cx="21.8" cy="17.5" rx="2.5" ry="2.7" fill="#120e0b" />
          {/* Menacing eye glow */}
          <circle
            cx="14.2"
            cy="17.6"
            r={urgent ? '1.45' : '1.05'}
            fill={urgent ? '#ff4a4a' : '#ff7b6b'}
          />
          <circle
            cx="21.8"
            cy="17.6"
            r={urgent ? '1.45' : '1.05'}
            fill={urgent ? '#ff4a4a' : '#ff7b6b'}
          />
          {/* Nasal cavity & teeth */}
          <path d="M18 19.5 L16.8 22 L19.2 22 Z" fill="#120e0b" />
          <path d="M15.8 24.5 L15.8 28 M18 24.5 L18 28 M20.2 24.5 L20.2 28" stroke="#120e0b" strokeWidth="1.4" />
        </svg>
      );
    case 'shield':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Outer rim */}
          <path
            d="M9 8.5 L27 8.5 L27 18.5 C27 24.5, 18 29, 18 29 C18 29, 9 24.5, 9 18.5 Z"
            fill="#286094"
            stroke="#0f0a08"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Left bright bevel half */}
          <path
            d="M10.5 10 L18 10 L18 27.2 C15.2 25.5, 10.5 22, 10.5 18.2 Z"
            fill="#4fa8e8"
            opacity="0.72"
          />
          {/* Inner metallic rim */}
          <path
            d="M10.5 10 L25.5 10 L25.5 18.2 C25.5 23, 18 27, 18 27 C18 27, 10.5 23, 10.5 18.2 Z"
            fill="none"
            stroke={stroke}
            strokeWidth="1.5"
          />
          {/* Gilded central cross */}
          <path d="M18 12.2 L18 24 M13.2 16.2 L22.8 16.2" stroke="#ffd97d" strokeWidth="2.4" strokeLinecap="round" />
          {/* Specular glint */}
          <path d="M12.5 12.2 L15.5 12.2" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
        </svg>
      );
    case 'potion':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Cork & neck */}
          <rect x="14.5" y="6.5" width="7" height="4" rx="1.2" fill="#c78b4b" stroke="#0f0a08" strokeWidth="1.3" />
          <rect x="13.5" y="9.8" width="9" height="2.4" rx="1" fill="#d9ece3" stroke="#0f0a08" strokeWidth="1.2" />
          {/* Glass flask */}
          <path
            d="M14.5 12 L21.5 12 L26.5 21 C27.8 25.2, 24.5 29, 18 29 C11.5 29, 8.2 25.2, 9.5 21 Z"
            fill="#1f6e46"
            stroke="#0f0a08"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          {/* Glowing elixir */}
          <path
            d="M11.8 18.8 L24.2 18.8 L25.4 21.4 C26.2 24.6, 23.4 27.4, 18 27.4 C12.6 27.4, 9.8 24.6, 10.6 21.4 Z"
            fill={stroke}
          />
          {/* Cross emblem */}
          <path d="M15.2 22.4 L20.8 22.4 M18 19.6 L18 25.2" stroke="#0f291c" strokeWidth="2.2" strokeLinecap="round" />
          {/* Curved glass reflection */}
          <path d="M12.2 19.5 Q11.4 23 13.8 25.6" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.75" />
          <circle cx="21.5" cy="17" r="1.1" fill="#b4ffd5" opacity="0.9" />
        </svg>
      );
    case 'coin':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Outer sovereign */}
          <circle cx="18" cy="18" r="10.5" fill="#f4b841" stroke="#0f0a08" strokeWidth="1.8" />
          {/* Inner recessed ring */}
          <circle cx="18" cy="18" r="8.2" fill="#c98518" stroke="#ffe599" strokeWidth="1.3" />
          {/* Raised diamond crest */}
          <path d="M18 11.8 L22.5 18 L18 24.2 L13.5 18 Z" fill="#ffd97d" stroke="#7a4c06" strokeWidth="1.1" />
          {/* Diagonal sheen */}
          <path d="M12 12.5 L15.5 10" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
        </svg>
      );
    case 'chest':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Body */}
          <rect x="7.5" y="13" width="21" height="15.5" rx="3" fill="#7c471b" stroke="#0f0a08" strokeWidth="1.7" />
          {/* Arched lid highlight */}
          <path d="M8.5 14 C8.5 10.5, 27.5 10.5, 27.5 14 L27.5 18 L8.5 18 Z" fill="#a86226" stroke="#0f0a08" strokeWidth="1.4" />
          {/* Golden trim & straps */}
          <path d="M8 18 L28 18" stroke="#ffd97d" strokeWidth="2.4" />
          <path d="M12.5 12.2 L12.5 28 M23.5 12.2 L23.5 28" stroke="#f4b841" strokeWidth="1.8" opacity="0.9" />
          {/* Keyhole clasp */}
          <rect x="15.5" y="15.8" width="5" height="6" rx="1.2" fill="#ffd97d" stroke="#0f0a08" strokeWidth="1.2" />
          <circle cx="18" cy="18.5" r="0.9" fill="#0f0a08" />
        </svg>
      );
    case 'fire':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Outer flame */}
          <path
            d="M18.5 6 C23 11.5, 26.8 15.8, 25.6 22 C24.6 26.6, 21.4 29, 18 29 C13.5 29, 10.2 25.4, 10.6 20.6 C11 16, 14.5 13, 18.5 6 Z"
            fill="#ef6c3b"
            stroke="#0f0a08"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          {/* Mid gold flame */}
          <path
            d="M18.2 12 C21 16, 23 18.8, 22.2 22.8 C21.5 25.6, 19.8 27, 17.8 27 C15.2 27, 13.6 24.8, 14 21.8 C14.4 18.8, 16.4 16, 18.2 12 Z"
            fill="#f4b841"
          />
          {/* White-hot core */}
          <path
            d="M18 18.2 C19.5 20.5, 20.2 22.2, 19.5 24.2 C19 25.4, 17.2 25.4, 16.5 24.2 C15.8 22.4, 16.8 20.2, 18 18.2 Z"
            fill="#fff5c4"
          />
          <circle cx="13" cy="11" r="1.1" fill="#ffb86c" />
          <circle cx="24" cy="12" r="0.9" fill="#ffd97d" />
        </svg>
      );
    case 'frost':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Dark outline */}
          <path
            d="M18 6.5 L18 29.5 M6.5 18 L29.5 18 M10.2 10.2 L25.8 25.8 M25.8 10.2 L10.2 25.8"
            stroke="#0f0a08"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          {/* Icy cyan arms */}
          <path
            d="M18 6.5 L18 29.5 M6.5 18 L29.5 18 M10.2 10.2 L25.8 25.8 M25.8 10.2 L10.2 25.8"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Crystal tips */}
          <path d="M15.5 9.5 L18 12 L20.5 9.5 M15.5 26.5 L18 24 L20.5 26.5" fill="none" stroke="#e6f9ff" strokeWidth="1.4" strokeLinecap="round" />
          {/* Diamond core */}
          <path d="M18 13.5 L22.5 18 L18 22.5 L13.5 18 Z" fill="#102536" stroke="#e6f9ff" strokeWidth="1.6" />
          <circle cx="18" cy="18" r="1.5" fill="#ffffff" />
        </svg>
      );
    case 'shock':
      return (
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Jagged bolt */}
          <path
            d="M20.5 6 L10 19.2 L17.4 19.2 L14.5 30 L26.5 15.8 L19 15.8 Z"
            fill={stroke}
            stroke="#0f0a08"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* White-hot core */}
          <path d="M19.5 9.5 L13.5 18 L18.5 18 L16.8 25.2 L23.2 17 L18.2 17 Z" fill="#fffbe0" />
          {/* Micro arc sparks */}
          <path d="M10.5 11.5 L12.5 13 M24.5 23 L26.5 24.5" stroke="#ffe985" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

function getLinkDirectionTilt(prev: GridPos | undefined, curr: GridPos): number {
  if (!prev) return 0;
  const dc = curr.col - prev.col;
  return dc * 4;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  run,
  gamepadCursor,
  gamepadLinkingPath,
  hitstopActive = false,
  combatPulse = 0,
  skillBurstEvent = null,
  comboBanner = null,
  boardContainerRef,
  onExecuteChain,
  onUnlockAudio,
}) => {
  const internalBoardRef = useRef<HTMLDivElement | null>(null);
  const setBoardRefs = useCallback(
    (el: HTMLDivElement | null) => {
      internalBoardRef.current = el;
      if (boardContainerRef) {
        boardContainerRef.current = el;
      }
    },
    [boardContainerRef]
  );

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
      kind: 'spark',
    }))
  );
  const shockwavesRef = useRef<Shockwave[]>(
    Array.from({ length: MAX_SHOCKWAVES }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 4,
      maxRadius: 48,
      life: 0,
      maxLife: 20,
      color: '#ffd97d',
    }))
  );
  const rafRef = useRef<number | null>(null);
  const [dragPath, setDragPath] = useState<GridPos[]>([]);
  const draggingPointerId = useRef<number | null>(null);
  const [lastLinkAnim, setLastLinkAnim] = useState<{
    key: string;
    tilt: number;
    seq: number;
  } | null>(null);

  // Refs for gravity fall & spring bounce
  const tileElMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevRowByIdRef = useRef<Map<string, number>>(new Map());

  const activePath = dragPath.length > 0 ? dragPath : gamepadLinkingPath;
  const preview = useMemo(() => previewChainEffect(run, activePath), [run, activePath]);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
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

      ctx.globalCompositeOperation = 'lighter';
      for (const sw of shockwavesRef.current) {
        if (!sw.active) continue;
        anyActive = true;
        sw.life += 1;
        const t = sw.life / sw.maxLife;
        if (t >= 1) {
          sw.active = false;
          continue;
        }
        const easeOut = 1 - Math.pow(1 - t, 3);
        const r = sw.radius + (sw.maxRadius - sw.radius) * easeOut;
        ctx.globalAlpha = (1 - t) * 0.72;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1.2, 4 * (1 - t));
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const p of particlesRef.current) {
        if (!p.active) continue;
        anyActive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy += p.kind === 'ember' ? -0.025 : 0.11;
        p.life += 1;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (alpha <= 0) {
          p.active = false;
          continue;
        }
        ctx.globalAlpha = alpha;
        if (p.kind === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.2, p.size * 0.65);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (anyActive) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const spawnShockwave = useCallback(
    (normX: number, normY: number, color: string, maxRadius = 46) => {
      if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      const canvas = canvasRef.current;
      if (!canvas) return;
      for (const sw of shockwavesRef.current) {
        if (!sw.active) {
          sw.active = true;
          sw.x = normX * canvas.width;
          sw.y = normY * canvas.height;
          sw.radius = 6;
          sw.maxRadius = maxRadius;
          sw.life = 0;
          sw.maxLife = 22;
          sw.color = color;
          break;
        }
      }
      startLoop();
    },
    [startLoop]
  );

  const spawnParticleBurst = useCallback(
    (normX: number, normY: number, color: string, count = 12) => {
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
          const angle = (Math.PI * 2 * spawned) / count + (Math.random() - 0.5) * 0.5;
          const speed = 1.6 + Math.random() * 3.4;
          pool[i].active = true;
          pool[i].x = normX * canvas.width;
          pool[i].y = normY * canvas.height;
          pool[i].vx = Math.cos(angle) * speed;
          pool[i].vy = Math.sin(angle) * speed - 0.7;
          pool[i].life = 1;
          pool[i].maxLife = 18 + Math.random() * 14;
          pool[i].size = 2.2 + Math.random() * 2.6;
          pool[i].color = color;
          pool[i].kind = spawned % 3 === 0 ? 'ember' : 'spark';
          spawned += 1;
        }
      }
      startLoop();
    },
    [startLoop]
  );

  // Trigger board particle & shockwave bursts when skills are cast
  useEffect(() => {
    if (!skillBurstEvent) return;
    if (skillBurstEvent.skillId === 'fireball') {
      spawnParticleBurst(0.5, 0.5, '#ff9f6e', 34);
      spawnShockwave(0.5, 0.5, '#ffd97d', 110);
    } else if (skillBurstEvent.skillId === 'frost') {
      spawnParticleBurst(0.25, 0.35, '#a2e4ff', 14);
      spawnParticleBurst(0.75, 0.35, '#a2e4ff', 14);
      spawnParticleBurst(0.5, 0.65, '#8ed0ff', 16);
      spawnShockwave(0.5, 0.5, '#a2e4ff', 95);
    } else if (skillBurstEvent.skillId === 'lightning') {
      const pts =
        skillBurstEvent.positions && skillBurstEvent.positions.length > 0
          ? skillBurstEvent.positions
          : [{ row: 2, col: 2 }];
      for (const pos of pts) {
        const nx = (pos.col + 0.5) / GRID_SIZE;
        const ny = (pos.row + 0.5) / GRID_SIZE;
        spawnParticleBurst(nx, ny, '#ffe985', 14);
        spawnShockwave(nx, ny, '#ffe985', 46);
      }
    }
  }, [skillBurstEvent, spawnParticleBurst, spawnShockwave]);

  // Gravity fall & spring bounce animation per tile.id
  useLayoutEffect(() => {
    const prevMap = prevRowByIdRef.current;
    const nextMap = new Map<string, number>();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const t = run.board[r][c];
        nextMap.set(t.id, t.row);
      }
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!reducedMotion && prevMap.size > 0 && internalBoardRef.current) {
      const rect = internalBoardRef.current.getBoundingClientRect();
      const cellStep = rect.height / GRID_SIZE;

      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const tile = run.board[r][c];
          const el = tileElMapRef.current.get(tile.id);
          if (!el || typeof el.animate !== 'function') continue;

          const prevRow = prevMap.get(tile.id);
          if (prevRow === undefined) {
            // Newly spawned tile drops in from above the board
            const dropPx = (tile.row + 1.4) * cellStep;
            el.animate(
              [
                { transform: `translate3d(0, ${-dropPx}px, 0) scale(0.92)`, opacity: 0.7 },
                { transform: 'translate3d(0, 4px, 0) scale(1.03)', opacity: 1, offset: 0.72 },
                { transform: 'translate3d(0, -1.5px, 0) scale(0.99)', opacity: 1, offset: 0.88 },
                { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
              ],
              {
                duration: 280 + tile.row * 18,
                delay: c * 14,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'both',
              }
            );
          } else if (tile.row > prevRow) {
            // Surviving tile drops down
            const dropPx = (tile.row - prevRow) * cellStep;
            el.animate(
              [
                { transform: `translate3d(0, ${-dropPx}px, 0)` },
                { transform: 'translate3d(0, 3.5px, 0)', offset: 0.74 },
                { transform: 'translate3d(0, -1px, 0)', offset: 0.9 },
                { transform: 'translate3d(0, 0, 0)' },
              ],
              {
                duration: 240,
                delay: c * 10,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'both',
              }
            );
          }
        }
      }
    }

    prevRowByIdRef.current = nextMap;
  }, [run.board]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const boardEl = internalBoardRef.current;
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
      const el = internalBoardRef.current;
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
    setLastLinkAnim((prev) => ({
      key: `${pos.row},${pos.col}`,
      tilt: 0,
      seq: (prev?.seq ?? 0) + 1,
    }));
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
        setLastLinkAnim((la) => ({
          key: `${pos.row},${pos.col}`,
          tilt: getLinkDirectionTilt(last, pos),
          seq: (la?.seq ?? 0) + 1,
        }));
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(10);
        }
        return res.path;
      }
      if (res.action === 'backtrack') {
        audio.playBacktrack();
        const head = res.path[res.path.length - 1];
        if (head) {
          setLastLinkAnim((la) => ({
            key: `${head.row},${head.col}`,
            tilt: -3,
            seq: (la?.seq ?? 0) + 1,
          }));
        }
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
      const isChargedOrFever =
        run.feverTurnsLeft > 0 || dragPath.some((p) => run.board[p.row][p.col].charged);
      const burstColor = isChargedOrFever
        ? '#ffd97d'
        : TILE_META[run.board[dragPath[0].row][dragPath[0].col].kind].accent;
      for (const pos of dragPath) {
        spawnParticleBurst(
          (pos.col + 0.5) / GRID_SIZE,
          (pos.row + 0.5) / GRID_SIZE,
          burstColor,
          dragPath.length >= 6 ? 15 : 9
        );
      }
      const head = dragPath[dragPath.length - 1];
      spawnShockwave(
        (head.col + 0.5) / GRID_SIZE,
        (head.row + 0.5) / GRID_SIZE,
        burstColor,
        dragPath.length >= 6 || isChargedOrFever ? 68 : 42
      );
      if (dragPath.length >= 6 || isChargedOrFever) {
        spawnShockwave(
          (head.col + 0.5) / GRID_SIZE,
          (head.row + 0.5) / GRID_SIZE,
          '#ffffff',
          48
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

  const boardPops = run.pops.filter(
    (p): p is FloatingPop & { row: number; col: number } =>
      p.area === 'board' && typeof p.row === 'number' && typeof p.col === 'number'
  );

  const pathPoints = useMemo(
    () =>
      activePath.map((p) => ({
        x: ((p.col + 0.5) / GRID_SIZE) * 100,
        y: ((p.row + 0.5) / GRID_SIZE) * 100,
      })),
    [activePath]
  );

  const linePoints = pathPoints.map((pt) => `${pt.x},${pt.y}`).join(' ');
  const ribbonColor =
    run.feverTurnsLeft > 0 || preview.hasCharged
      ? '#ffd97d'
      : preview.family
        ? TILE_META[preview.family].accent
        : '#f4b841';

  const shakeClass = hitstopActive
    ? ''
    : run.shakeLevel === 2
      ? 'anim-board-shake-heavy'
      : run.shakeLevel === 1
        ? 'anim-board-shake-light'
        : '';

  return (
    <div className="relative flex w-full flex-col items-center justify-center">
      {/* Live chain preview pill */}
      <div className="mb-1.5 flex h-6 items-center justify-center">
        {activePath.length > 0 ? (
          <div
            className={`rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide shadow-sm transition-colors ${
              preview.valid
                ? preview.hasCharged || run.feverTurnsLeft > 0
                  ? 'border-[#ffd97d] bg-[#3b2a10] text-[#ffd97d] shadow-[0_0_12px_rgba(255,217,125,0.35)]'
                  : 'border-[#f4b841]/70 bg-[#281f18] text-[#f7eedc]'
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
        key={run.shakeLevel > 0 && !hitstopActive ? `shake-${combatPulse}` : 'board-frame'}
        ref={setBoardRefs}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        role="application"
        aria-label="6 by 6 Relic Match Dungeon Board"
        className={`hitstop-target stone-panel relative aspect-square w-full max-w-[min(92vw,50dvh)] sm:max-w-[min(78vw,52dvh)] lg:max-w-[460px] select-none rounded-2xl border-2 p-1.5 sm:p-2 touch-none ${
          run.feverTurnsLeft > 0
            ? 'border-[#f4b841] bg-[#1c140d] shadow-[0_0_32px_rgba(244,184,65,0.32)]'
            : 'border-[#4a3728] bg-[#17110d]'
        } ${shakeClass}`}
      >
        <div className="grid h-full w-full grid-cols-6 grid-rows-6 gap-1 sm:gap-1.5 overflow-hidden rounded-xl">
          {run.board.map((row) =>
            row.map((tile: Tile) => {
              const meta = TILE_META[tile.kind];
              const key = `${tile.row},${tile.col}`;
              const isSelected = pathSet.has(key);
              const isJustLinked = isSelected && lastLinkAnim?.key === key;
              const isCursor =
                gamepadCursor?.row === tile.row && gamepadCursor?.col === tile.col;
              const isIce = tile.hazard?.kind === 'ice';
              const isBomb = tile.hazard?.kind === 'bomb';
              const isVenom = tile.hazard?.kind === 'venom';
              const isSpecial =
                tile.charged ||
                tile.kind === 'chest' ||
                tile.kind === 'fire' ||
                tile.kind === 'frost' ||
                tile.kind === 'shock';
              const skullUrgent = tile.kind === 'skull' && (tile.countdown ?? 3) <= 1;
              const bombUrgent = isBomb && (tile.hazard?.turnsLeft ?? 3) <= 1;

              return (
                <div
                  key={tile.id}
                  ref={(el) => {
                    if (el) tileElMapRef.current.set(tile.id, el);
                    else tileElMapRef.current.delete(tile.id);
                  }}
                  style={
                    {
                      background: `radial-gradient(circle at 50% 42%, ${meta.glow.replace(/0\.\d+\)$/, '0.24)')}, transparent 72%), linear-gradient(180deg, ${meta.fillTop} 0%, ${meta.fillBottom} 100%)`,
                      borderColor: isSelected
                        ? run.feverTurnsLeft > 0 || tile.charged
                          ? '#ffd97d'
                          : meta.accent
                        : tile.charged
                          ? '#f4b841'
                          : meta.border,
                      boxShadow: isSelected
                        ? `0 0 16px ${meta.glow}, inset 0 1px 0 rgba(255,245,215,0.35)`
                        : tile.charged
                          ? '0 0 14px rgba(244, 184, 65, 0.58), inset 0 0 12px rgba(255, 217, 125, 0.25)'
                          : undefined,
                      '--link-tilt': `${isJustLinked ? lastLinkAnim.tilt : 0}deg`,
                    } as React.CSSProperties
                  }
                  className={`tile-bevel relative flex items-center justify-center rounded-xl border-2 transition-[transform,border-color,box-shadow] duration-100 ${
                    isSelected
                      ? 'scale-[0.94] ring-2 ring-[#ffd97d]/85 z-10'
                      : 'scale-100 hover:brightness-110'
                  } ${isJustLinked ? 'anim-tile-link' : ''} ${
                    !isSelected && isSpecial ? 'anim-tile-idle-special' : ''
                  } ${tile.charged && !isSelected ? 'anim-relic-pulse' : ''} ${
                    isCursor ? 'outline-2 outline-offset-1 outline-[#ffd97d]' : ''
                  }`}
                >
                  {/* Charged Relic rotating golden energy ring */}
                  {tile.charged && (
                    <svg
                      viewBox="0 0 40 40"
                      className="anim-relic-spin pointer-events-none absolute inset-0 h-full w-full p-0.5 opacity-85"
                      aria-hidden="true"
                    >
                      <circle
                        cx="20"
                        cy="20"
                        r="17"
                        fill="none"
                        stroke="#ffd97d"
                        strokeWidth="1.5"
                        strokeDasharray="6 4 2 4"
                      />
                    </svg>
                  )}

                  {/* Venom dripping rim */}
                  {isVenom && (
                    <svg
                      viewBox="0 0 40 40"
                      className="pointer-events-none absolute inset-0 h-full w-full rounded-[10px]"
                      aria-hidden="true"
                    >
                      <rect
                        x="1"
                        y="1"
                        width="38"
                        height="38"
                        rx="8"
                        fill="rgba(45, 168, 102, 0.14)"
                        stroke="#46c47e"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M5 2 Q8 10 11 2 Q15 7 18 2 Q22 11 25 2 Q30 8 34 2"
                        fill="#46c47e"
                        opacity="0.72"
                      />
                    </svg>
                  )}

                  {/* Bomb ember rim */}
                  {isBomb && (
                    <div
                      className="pointer-events-none absolute inset-0 rounded-[10px] border border-[#ef6c3b]/70 shadow-[inset_0_0_10px_rgba(239,108,59,0.35)]"
                      aria-hidden="true"
                    />
                  )}

                  <TileEmblem kind={tile.kind} charged={tile.charged} urgent={skullUrgent} />

                  {/* Charged Relic x2 badge */}
                  {tile.charged && (
                    <span className="absolute -top-1 -right-1 rounded-full border border-[#fff2b2] bg-gradient-to-b from-[#ffd97d] to-[#d9921c] px-1.5 py-[1px] text-[9px] font-black leading-none text-[#120e0b] shadow-md">
                      x2
                    </span>
                  )}

                  {/* Skull HP & countdown */}
                  {tile.kind === 'skull' && (
                    <>
                      <span className="tabular-nums absolute top-0.5 left-0.5 rounded bg-[#180a0c]/90 border border-[#e05252]/65 px-1 py-[1px] text-[9px] font-black leading-none text-[#ffb0b0] shadow">
                        {tile.hp}
                      </span>
                      <span
                        className={`tabular-nums absolute bottom-0.5 right-0.5 rounded px-1 py-[1px] text-[9px] font-black leading-none shadow ${
                          skullUrgent
                            ? 'anim-urgency-pulse bg-[#e05252] text-white border border-[#ffb0b0]'
                            : 'bg-[#120e0b]/90 text-[#ffd97d] border border-[#3d2e22]'
                        }`}
                      >
                        {tile.countdown}t
                      </span>
                    </>
                  )}

                  {/* Ice Hazard Crystalline Overlay */}
                  {isIce && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[10px] bg-[#7cd4ff]/26 border border-[#a2e4ff]/80 backdrop-blur-[0.5px]">
                      <svg
                        viewBox="0 0 40 40"
                        className="absolute inset-0 h-full w-full opacity-80"
                        aria-hidden="true"
                      >
                        <path
                          d="M3 8 L13 15 L8 22 M37 10 L26 16 L31 25 M14 37 L20 27 L27 34"
                          fill="none"
                          stroke="#e6f9ff"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                        <polygon points="2,2 10,2 2,10" fill="#a2e4ff" opacity="0.65" />
                        <polygon points="38,38 30,38 38,30" fill="#a2e4ff" opacity="0.65" />
                      </svg>
                      <span className="relative rounded bg-[#0c2030]/90 border border-[#a2e4ff]/60 px-1 py-[1px] text-[8px] font-black tracking-wider text-[#b9ecff] shadow">
                        ICE
                      </span>
                    </div>
                  )}

                  {/* Bomb Fuse Badge */}
                  {isBomb && (
                    <span
                      className={`tabular-nums absolute -top-1 -left-1 flex items-center gap-0.5 rounded-full border px-1.5 py-[1px] text-[9px] font-black leading-none shadow ${
                        bombUrgent
                          ? 'anim-urgency-pulse border-[#ffd97d] bg-[#e05252] text-white'
                          : 'border-[#ffd97d]/70 bg-[#ef6c3b] text-[#120e0b]'
                      }`}
                    >
                      <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" aria-hidden="true">
                        <circle cx="5.5" cy="7" r="3.5" fill="#120e0b" />
                        <path d="M7.5 4 L9.5 2" stroke="#ffd97d" strokeWidth="1.4" strokeLinecap="round" />
                        <circle cx="10" cy="1.8" r="1.2" fill="#fff5b8" />
                      </svg>
                      {tile.hazard?.turnsLeft}
                    </span>
                  )}

                  {/* Venom Badge */}
                  {isVenom && (
                    <span className="absolute bottom-0.5 left-0.5 rounded border border-[#7ee6ac]/50 bg-[#143d29]/95 px-1 py-[1px] text-[8px] font-black tracking-wide leading-none text-[#9cf5c5] shadow">
                      VENOM
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Tapered Glowing SVG Chain Ribbon Overlay */}
        {pathPoints.length >= 1 && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-1.5 sm:inset-2 h-[calc(100%-0.75rem)] w-[calc(100%-0.75rem)] sm:h-[calc(100%-1rem)] sm:w-[calc(100%-1rem)] z-20"
            aria-hidden="true"
          >
            {pathPoints.length >= 2 && (
              <>
                {/* Soft outer glow */}
                <polyline
                  points={linePoints}
                  fill="none"
                  stroke={ribbonColor}
                  strokeWidth="4.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.24"
                />
                {/* Mid energy ribbon */}
                <polyline
                  points={linePoints}
                  fill="none"
                  stroke={ribbonColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.85"
                />
                {/* Tapered bright white-gold core */}
                {pathPoints.slice(0, -1).map((pt, idx) => {
                  const next = pathPoints[idx + 1];
                  const t = (idx + 1) / Math.max(1, pathPoints.length - 1);
                  return (
                    <line
                      key={idx}
                      x1={pt.x}
                      y1={pt.y}
                      x2={next.x}
                      y2={next.y}
                      stroke="#fff9dc"
                      strokeWidth={0.7 + t * 1.15}
                      strokeLinecap="round"
                      strokeOpacity={0.65 + t * 0.35}
                    />
                  );
                })}
              </>
            )}

            {/* Pulsing anchor nodes at each linked GridPos */}
            {pathPoints.map((pt, idx) => {
              const isHead = idx === pathPoints.length - 1;
              return (
                <g key={idx}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHead ? 3.2 : 2.1}
                    fill={ribbonColor}
                    fillOpacity={isHead ? 0.42 : 0.3}
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHead ? 1.7 : 1.05}
                    fill="#fff9dc"
                    fillOpacity="0.95"
                  />
                </g>
              );
            })}
          </svg>
        )}

        {/* Pooled Canvas2D Particle & Shockwave Layer */}
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full rounded-2xl z-30"
          aria-hidden="true"
        />

        {/* Escalating Combo Banner */}
        {comboBanner && (
          <div
            key={comboBanner.seq}
            className={`anim-combo-banner pointer-events-none absolute top-4 left-1/2 z-40 whitespace-nowrap rounded-full border px-3.5 py-1 font-display text-sm sm:text-base font-black tracking-wider shadow-xl ${
              comboBanner.tone === 'fury'
                ? 'border-[#fff2b2] bg-gradient-to-b from-[#f4b841] to-[#c47a14] text-[#120e0b] shadow-[0_0_24px_rgba(255,217,125,0.7)]'
                : comboBanner.tone === 'brutal'
                  ? 'border-[#ff9b6a] bg-[#3b1812]/95 text-[#ffd97d] shadow-[0_0_18px_rgba(239,108,59,0.55)]'
                  : 'border-[#f4b841]/70 bg-[#281f18]/95 text-[#ffd97d]'
            }`}
          >
            {comboBanner.text}
          </div>
        )}

        {/* Floating Board Pops */}
        <div className="pointer-events-none absolute inset-0 overflow-visible z-40" aria-live="polite">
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
