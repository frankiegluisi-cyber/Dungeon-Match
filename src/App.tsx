import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionStrip } from './components/ActionStrip';
import {
  GameBoard,
  type ComboBannerState,
  type SkillBurstEvent,
} from './components/GameBoard';
import { Overlays, type ModalKind } from './components/Overlays';
import { audio } from './game/audio';
import {
  ACHIEVEMENTS,
  CAMP_UPGRADE_DEFS,
  GRID_SIZE,
  MAX_UPGRADE_LEVEL,
  SKILL_DEFS,
  TILE_META,
} from './game/config';
import { getDailyModifier, getTodayDateKey } from './game/daily';
import {
  applyLootChoice,
  castSkill,
  computeHeroStats,
  createNewRun,
  extendPath,
  finalizeRunToSave,
  isChainExecutable,
  purchaseCampUpgrade,
  resolveChain,
  toHudSnapshot,
} from './game/logic';
import { loadSave, persistSave } from './game/storage';
import type {
  Achievement,
  CampUpgradeId,
  GridPos,
  RunState,
  SaveData,
  SkillId,
} from './game/types';

interface Projectile {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  progress: number;
  speed: number;
  delay: number;
  color: string;
  size: number;
  slashOnHit: boolean;
}

interface ImpactFlash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
  slash: boolean;
}

const EMBER_MOTES: Array<{
  left: string;
  bottom: string;
  dx: string;
  dur: string;
  delay: string;
  size: string;
}> = [
  { left: '8%', bottom: '6%', dx: '18px', dur: '7.2s', delay: '0s', size: '3px' },
  { left: '16%', bottom: '12%', dx: '-14px', dur: '8.4s', delay: '1.3s', size: '2px' },
  { left: '26%', bottom: '4%', dx: '12px', dur: '6.8s', delay: '2.6s', size: '3px' },
  { left: '38%', bottom: '10%', dx: '-16px', dur: '7.8s', delay: '0.7s', size: '2px' },
  { left: '52%', bottom: '5%', dx: '10px', dur: '6.4s', delay: '3.1s', size: '3px' },
  { left: '64%', bottom: '8%', dx: '-12px', dur: '8.1s', delay: '1.9s', size: '2px' },
  { left: '74%', bottom: '14%', dx: '16px', dur: '7.5s', delay: '0.4s', size: '3px' },
  { left: '84%', bottom: '6%', dx: '-18px', dur: '6.9s', delay: '2.2s', size: '2px' },
  { left: '91%', bottom: '11%', dx: '-10px', dur: '8.6s', delay: '3.7s', size: '3px' },
  { left: '44%', bottom: '15%', dx: '15px', dur: '7.9s', delay: '4.1s', size: '2px' },
];

function SkillIcon({ id }: { id: SkillId }) {
  if (id === 'fireball') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path
          d="M12.5 3 C16 7.5, 18.5 10.5, 17.5 15 C16.8 18.2, 14.5 20, 12 20 C8.8 20, 6.5 17.4, 6.8 14 C7.1 10.8, 9.6 8.2, 12.5 3 Z"
          fill="#ef6c3b"
          stroke="#120e0b"
          strokeWidth="1.2"
        />
        <path
          d="M12.2 9.5 C14 12, 15 14, 14.4 16.4 C13.9 18, 12.6 18.6, 11.6 18.4 C10.3 18.1, 9.6 16.6, 10 14.6 C10.3 12.6, 11.3 11, 12.2 9.5 Z"
          fill="#ffd97d"
        />
      </svg>
    );
  }
  if (id === 'frost') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path
          d="M12 3 L12 21 M3 12 L21 12 M5.6 5.6 L18.4 18.4 M18.4 5.6 L5.6 18.4"
          stroke="#a2e4ff"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="2.4" fill="#102536" stroke="#e6f9ff" strokeWidth="1.3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        d="M13.5 3 L6.5 12.8 L11.5 12.8 L9.5 21 L17.5 10.8 L12.5 10.8 Z"
        fill="#ffe985"
        stroke="#120e0b"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function App() {
  const [save, setSave] = useState<SaveData>(() => {
    const loaded = loadSave();
    audio.setMuted(loaded.muted);
    return loaded;
  });
  const [run, setRun] = useState<RunState | null>(null);
  const [openModal, setOpenModal] = useState<ModalKind>(null);
  const [toastAchievement, setToastAchievement] = useState<Achievement | null>(null);

  // Combat feel states (hitstop, pulse, combo banner, skill bursts)
  const [hitstopActive, setHitstopActive] = useState(false);
  const [combatPulse, setCombatPulse] = useState(0);
  const [comboBanner, setComboBanner] = useState<ComboBannerState | null>(null);
  const [skillBurstEvent, setSkillBurstEvent] = useState<SkillBurstEvent | null>(null);
  const hitstopTimerRef = useRef<number | null>(null);
  const comboTimerRef = useRef<number | null>(null);

  // Anchor refs & overlay canvas for choreographed projectiles
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const heroAnchorRef = useRef<HTMLDivElement | null>(null);
  const enemyAnchorRef = useRef<HTMLDivElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const projectilesRef = useRef<Projectile[]>([]);
  const impactsRef = useRef<ImpactFlash[]>([]);
  const fxRafRef = useRef<number | null>(null);

  // Gamepad cursor & linking state
  const [gamepadCursor, setGamepadCursor] = useState<GridPos | null>(null);
  const [gamepadPath, setGamepadPath] = useState<GridPos[]>([]);
  const gamepadStateRef = useRef({
    lastMoveAt: 0,
    prevA: false,
    prevLB: false,
    prevRB: false,
    prevY: false,
  });

  const dailyDateKey = useMemo(() => getTodayDateKey(), []);
  const dailyModifier = useMemo(() => getDailyModifier(dailyDateKey), [dailyDateKey]);
  const heroStats = useMemo(() => computeHeroStats(save), [save]);
  const hud = useMemo(() => (run ? toHudSnapshot(run) : null), [run]);

  const saveAndPersist = useCallback((nextSave: SaveData) => {
    setSave(nextSave);
    persistSave(nextSave);
  }, []);

  const showUnlockedToasts = useCallback(
    (ids: string[], currentSave: SaveData) => {
      if (ids.length === 0) return;
      const merged = Array.from(new Set([...currentSave.unlockedAchievements, ...ids]));
      if (merged.length !== currentSave.unlockedAchievements.length) {
        saveAndPersist({
          ...currentSave,
          unlockedAchievements: merged as SaveData['unlockedAchievements'],
        });
      }
      const first = ACHIEVEMENTS.find((a) => a.id === ids[0]);
      if (first) {
        setToastAchievement(first);
      }
    },
    [saveAndPersist]
  );

  useEffect(() => {
    if (!toastAchievement) return;
    const timer = window.setTimeout(() => setToastAchievement(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastAchievement]);

  // Sync full-viewport projectile canvas size
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const sync = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    sync();
    window.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      if (fxRafRef.current !== null) cancelAnimationFrame(fxRafRef.current);
      fxRafRef.current = null;
    };
  }, [run !== null]);

  const startFxLoop = useCallback(() => {
    if (fxRafRef.current !== null) return;
    const tick = () => {
      const cvs = fxCanvasRef.current;
      if (!cvs) {
        fxRafRef.current = null;
        return;
      }
      const ctx = cvs.getContext('2d');
      if (!ctx) {
        fxRafRef.current = null;
        return;
      }

      ctx.clearRect(0, 0, cvs.width, cvs.height);
      ctx.globalCompositeOperation = 'lighter';

      const nextProjectiles: Projectile[] = [];
      for (const p of projectilesRef.current) {
        if (p.delay > 0) {
          p.delay -= 1;
          nextProjectiles.push(p);
          continue;
        }
        p.progress += p.speed;
        const t = Math.min(1, p.progress);
        const inv = 1 - t;
        const x = inv * inv * p.sx + 2 * inv * t * p.cx + t * t * p.tx;
        const y = inv * inv * p.sy + 2 * inv * t * p.cy + t * t * p.ty;

        const pt = Math.max(0, t - 0.14);
        const pinv = 1 - pt;
        const px = pinv * pinv * p.sx + 2 * pinv * pt * p.cx + pt * pt * p.tx;
        const py = pinv * pinv * p.sy + 2 * pinv * pt * p.cy + pt * pt * p.ty;

        // Comet trail
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 1.3;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();

        // Bright core orb
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(x, y, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();

        if (t >= 1) {
          impactsRef.current.push({
            x: p.tx,
            y: p.ty,
            life: 0,
            maxLife: p.slashOnHit ? 14 : 11,
            color: p.color,
            slash: p.slashOnHit,
          });
        } else {
          nextProjectiles.push(p);
        }
      }
      projectilesRef.current = nextProjectiles;

      const nextImpacts: ImpactFlash[] = [];
      for (const imp of impactsRef.current) {
        imp.life += 1;
        const t = imp.life / imp.maxLife;
        if (t >= 1) continue;
        nextImpacts.push(imp);

        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.strokeStyle = imp.color;
        ctx.lineWidth = Math.max(1.5, 4 * (1 - t));
        ctx.beginPath();
        ctx.arc(imp.x, imp.y, 10 + t * 26, 0, Math.PI * 2);
        ctx.stroke();

        if (imp.slash) {
          ctx.strokeStyle = '#fff9dc';
          ctx.lineWidth = 3.2 * (1 - t);
          ctx.beginPath();
          ctx.moveTo(imp.x - 18, imp.y + 14);
          ctx.lineTo(imp.x + 20, imp.y - 16);
          ctx.stroke();
        }
      }
      impactsRef.current = nextImpacts;

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      if (projectilesRef.current.length > 0 || impactsRef.current.length > 0) {
        fxRafRef.current = requestAnimationFrame(tick);
      } else {
        fxRafRef.current = null;
      }
    };
    fxRafRef.current = requestAnimationFrame(tick);
  }, []);

  const launchProjectilesFromGrid = useCallback(
    (
      positions: GridPos[],
      target: 'enemy' | 'hero',
      color: string,
      slashOnHit: boolean,
      size = 4.2
    ) => {
      if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      const boardEl = boardContainerRef.current;
      const targetEl = target === 'enemy' ? enemyAnchorRef.current : heroAnchorRef.current;
      if (!boardEl || !targetEl) return;

      const bRect = boardEl.getBoundingClientRect();
      const tRect = targetEl.getBoundingClientRect();
      const tx = tRect.left + tRect.width * 0.5;
      const ty = tRect.top + tRect.height * 0.5;

      const capped = positions.slice(0, 10);
      capped.forEach((pos, idx) => {
        const sx = bRect.left + ((pos.col + 0.5) / GRID_SIZE) * bRect.width;
        const sy = bRect.top + ((pos.row + 0.5) / GRID_SIZE) * bRect.height;
        const arcOffset = (pos.col < 3 ? -1 : 1) * (28 + (idx % 3) * 14);
        projectilesRef.current.push({
          sx,
          sy,
          cx: (sx + tx) * 0.5 + arcOffset,
          cy: Math.min(sy, ty) - 36,
          tx,
          ty,
          progress: 0,
          speed: 0.068 + (idx % 2) * 0.012,
          delay: idx * 2,
          color,
          size,
          slashOnHit: slashOnHit && idx === capped.length - 1,
        });
      });

      startFxLoop();
    },
    [startFxLoop]
  );

  const triggerHitstopAndCombo = useCallback(
    (hitstopMs: number, banner?: Omit<ComboBannerState, 'seq'>) => {
      setCombatPulse((p) => p + 1);

      if (hitstopTimerRef.current !== null) {
        window.clearTimeout(hitstopTimerRef.current);
        hitstopTimerRef.current = null;
      }

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (hitstopMs > 0 && !reduced) {
        setHitstopActive(true);
        hitstopTimerRef.current = window.setTimeout(() => {
          setHitstopActive(false);
          hitstopTimerRef.current = null;
        }, hitstopMs);
      } else {
        setHitstopActive(false);
      }

      if (banner) {
        if (comboTimerRef.current !== null) {
          window.clearTimeout(comboTimerRef.current);
        }
        setComboBanner({ ...banner, seq: Date.now() });
        comboTimerRef.current = window.setTimeout(() => {
          setComboBanner(null);
          comboTimerRef.current = null;
        }, 950);
      }
    },
    []
  );

  // Clear transient hit/slash animations after brief delay (+ hitstop window)
  useEffect(() => {
    if (!run) return;
    if (run.heroAction === 'idle' && run.enemyAction === 'idle' && run.shakeLevel === 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setRun((prev) =>
        prev ? { ...prev, heroAction: 'idle', enemyAction: 'idle', shakeLevel: 0 } : prev
      );
    }, 380 + (run.hitstopMs || 0));
    return () => window.clearTimeout(timer);
  }, [run?.turn, run?.heroAction, run?.enemyAction, run?.shakeLevel, run?.hitstopMs]);

  const unlockAudio = useCallback(() => {
    audio.unlock();
  }, []);

  const toggleMute = useCallback(() => {
    audio.unlock();
    const nextMuted = !save.muted;
    audio.setMuted(nextMuted);
    saveAndPersist({ ...save, muted: nextMuted });
  }, [save, saveAndPersist]);

  const startRun = useCallback(
    (isDaily: boolean) => {
      audio.unlock();
      const nextRun = createNewRun(save, {
        isDaily,
        dateKey: isDaily ? dailyDateKey : undefined,
      });
      setRun(nextRun);
      setOpenModal(null);
      setGamepadPath([]);
      setComboBanner(null);
      setHitstopActive(false);
      audio.playVictoryFanfare();
    },
    [save, dailyDateKey]
  );

  const handleExecuteChain = useCallback(
    (path: GridPos[]) => {
      if (!run || run.phase !== 'playing') return;

      const hasCharged = path.some((p) => run.board[p.row]?.[p.col]?.charged);
      const firstTile = run.board[path[0].row]?.[path[0].col];
      const family = firstTile?.kind ?? 'sword';

      const nextRun = resolveChain(run, path, save);
      audio.playSfxList(nextRun.lastSfxEvents, nextRun.feverTurnsLeft > 0);

      // Choreographed projectiles
      if (family === 'shield' || family === 'potion') {
        launchProjectilesFromGrid(path, 'hero', TILE_META[family].accent, false, 4.0);
      } else if (family !== 'coin' && family !== 'chest') {
        const isCombat = family === 'sword' || family === 'skull' || path.some((p) => {
          const k = run.board[p.row]?.[p.col]?.kind;
          return k === 'sword' || k === 'skull';
        });
        const color =
          hasCharged || nextRun.feverTurnsLeft > 0 ? '#ffd97d' : TILE_META[family].accent;
        launchProjectilesFromGrid(path, 'enemy', color, isCombat, isCombat ? 4.8 : 4.0);
      }

      // Escalating combo banner
      let banner: Omit<ComboBannerState, 'seq'> | undefined;
      if (hasCharged || nextRun.feverTurnsLeft > 0) {
        banner = { text: 'RELIC FURY!', tone: 'fury' };
      } else if (path.length >= 6) {
        banner = { text: 'BRUTAL!', tone: 'brutal' };
      } else if (path.length >= 4) {
        banner = { text: 'NICE!', tone: 'nice' };
      }

      triggerHitstopAndCombo(nextRun.hitstopMs, banner);

      setRun(nextRun);
      showUnlockedToasts(nextRun.newlyUnlocked, save);

      if (nextRun.phase === 'loot' && nextRun.pendingLoot) {
        setOpenModal('loot');
      } else if (nextRun.phase === 'gameover') {
        const updatedSave = finalizeRunToSave(nextRun, save);
        saveAndPersist(updatedSave);
        setOpenModal('summary');
      }
    },
    [
      run,
      save,
      saveAndPersist,
      showUnlockedToasts,
      launchProjectilesFromGrid,
      triggerHitstopAndCombo,
    ]
  );

  const handleCastSkill = useCallback(
    (skillId: SkillId) => {
      if (!run || run.phase !== 'playing') return;
      if (!run.skills[skillId].ready) return;
      audio.unlock();

      // Capture skull target positions before castSkill mutates/clears them
      const skullPositions: GridPos[] = [];
      if (skillId === 'lightning') {
        const skulls = [];
        for (let r = 0; r < GRID_SIZE; r++) {
          for (let c = 0; c < GRID_SIZE; c++) {
            const t = run.board[r][c];
            if (t.kind === 'skull') skulls.push(t);
          }
        }
        skulls.sort((a, b) => (a.countdown ?? 9) - (b.countdown ?? 9));
        for (const t of skulls.slice(0, 4)) {
          skullPositions.push({ row: t.row, col: t.col });
        }
      }

      const nextRun = castSkill(run, skillId, save);
      audio.playSfxList(nextRun.lastSfxEvents, nextRun.feverTurnsLeft > 0);

      // Trigger board burst & choreographed skill projectile
      setSkillBurstEvent({
        seq: Date.now(),
        skillId,
        positions: skullPositions,
      });

      if (skillId === 'fireball') {
        launchProjectilesFromGrid([{ row: 2, col: 2 }], 'enemy', '#ff9f6e', true, 7.2);
      } else if (skillId === 'frost') {
        launchProjectilesFromGrid(
          [
            { row: 1, col: 1 },
            { row: 1, col: 4 },
            { row: 4, col: 2 },
          ],
          'enemy',
          '#a2e4ff',
          false,
          4.8
        );
      } else {
        const origins =
          skullPositions.length > 0 ? skullPositions : [{ row: 2, col: 2 }];
        launchProjectilesFromGrid(origins, 'enemy', '#ffe985', true, 5.4);
      }

      triggerHitstopAndCombo(nextRun.hitstopMs);

      setRun(nextRun);
      showUnlockedToasts(nextRun.newlyUnlocked, save);

      if (nextRun.phase === 'loot' && nextRun.pendingLoot) {
        setOpenModal('loot');
      }
    },
    [run, save, showUnlockedToasts, launchProjectilesFromGrid, triggerHitstopAndCombo]
  );

  const handleLootChoice = useCallback(
    (action: 'equip' | 'scrap') => {
      if (!run) return;
      audio.unlock();
      const res = applyLootChoice(run, save, action);
      audio.playSfxList(res.state.lastSfxEvents, res.state.feverTurnsLeft > 0);
      saveAndPersist(res.save);
      setRun(res.state);
      showUnlockedToasts(res.state.newlyUnlocked, res.save);
      setOpenModal(null);
    },
    [run, save, saveAndPersist, showUnlockedToasts]
  );

  const handleUpgrade = useCallback(
    (id: CampUpgradeId) => {
      audio.unlock();
      const res = purchaseCampUpgrade(save, id);
      if (res.purchased) {
        audio.playShieldClang();
        saveAndPersist(res.save);
        if (run) {
          const updatedStats = computeHeroStats(res.save);
          setRun((prev) => {
            if (!prev) return prev;
            const hpGain = Math.max(0, updatedStats.maxHp - prev.maxHp);
            return {
              ...prev,
              maxHp: updatedStats.maxHp,
              hp: Math.min(updatedStats.maxHp, prev.hp + hpGain),
              maxShield: updatedStats.maxShield,
              basePower: updatedStats.power,
              feverTargetStreak: updatedStats.feverTargetStreak,
              feverMinChain: updatedStats.feverMinChain,
            };
          });
        }
      }
    },
    [save, saveAndPersist, run]
  );

  // Keyboard shortcuts: 1/2/3 skills, M mute, Space start/continue
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        toggleMute();
        return;
      }
      if (openModal) return;

      if (key === ' ' && !run) {
        e.preventDefault();
        startRun(false);
      } else if (run && run.phase === 'playing') {
        if (key === '1') handleCastSkill('fireball');
        else if (key === '2') handleCastSkill('frost');
        else if (key === '3') handleCastSkill('lightning');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [run, openModal, toggleMute, startRun, handleCastSkill]);

  // Gamepad API support (Left Stick/D-pad cursor, hold A to link, release A to execute, LB/RB/Y skills)
  useEffect(() => {
    if (!run || run.phase !== 'playing' || openModal) return;
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;

    let rafId = 0;
    const poll = (now: number) => {
      const pads = navigator.getGamepads();
      const pad = pads.find((p) => p && p.connected);
      if (pad) {
        const gs = gamepadStateRef.current;
        const axX = pad.axes[0] ?? 0;
        const axY = pad.axes[1] ?? 0;
        const up = pad.buttons[12]?.pressed || axY < -0.55;
        const down = pad.buttons[13]?.pressed || axY > 0.55;
        const left = pad.buttons[14]?.pressed || axX < -0.55;
        const right = pad.buttons[15]?.pressed || axX > 0.55;

        if ((up || down || left || right) && now - gs.lastMoveAt > 155) {
          gs.lastMoveAt = now;
          setGamepadCursor((prev) => {
            const cur = prev ?? { row: 2, col: 2 };
            const next = {
              row: Math.max(0, Math.min(GRID_SIZE - 1, cur.row + (down ? 1 : up ? -1 : 0))),
              col: Math.max(0, Math.min(GRID_SIZE - 1, cur.col + (right ? 1 : left ? -1 : 0))),
            };
            if (pad.buttons[0]?.pressed) {
              setGamepadPath((gp) => {
                const res = extendPath(run.board, gp, next);
                if (res.action === 'add')
                  audio.playChainStep(res.path.length - 1, run.feverTurnsLeft > 0);
                if (res.action === 'backtrack') audio.playBacktrack();
                return res.path;
              });
            }
            return next;
          });
        }

        const btnA = Boolean(pad.buttons[0]?.pressed);
        if (btnA && !gs.prevA) {
          const startPos = gamepadCursor ?? { row: 2, col: 2 };
          if (!gamepadCursor) setGamepadCursor(startPos);
          const res = extendPath(run.board, [], startPos);
          if (res.action === 'start') {
            audio.playChainStep(0, run.feverTurnsLeft > 0);
            setGamepadPath(res.path);
          }
        } else if (!btnA && gs.prevA) {
          if (isChainExecutable(run.board, gamepadPath)) {
            handleExecuteChain(gamepadPath);
          }
          setGamepadPath([]);
        }
        gs.prevA = btnA;

        const lb = Boolean(pad.buttons[4]?.pressed);
        const rb = Boolean(pad.buttons[5]?.pressed);
        const yBtn = Boolean(pad.buttons[3]?.pressed);
        if (lb && !gs.prevLB) handleCastSkill('fireball');
        if (rb && !gs.prevRB) handleCastSkill('frost');
        if (yBtn && !gs.prevY) handleCastSkill('lightning');
        gs.prevLB = lb;
        gs.prevRB = rb;
        gs.prevY = yBtn;
      }
      rafId = requestAnimationFrame(poll);
    };

    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, [run, openModal, gamepadCursor, gamepadPath, handleExecuteChain, handleCastSkill]);

  const hpPct = hud ? Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100)) : 0;
  const shieldPct = hud
    ? Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.maxShield)) * 100))
    : 0;

  return (
    <div className="dungeon-backdrop safe-pad-top safe-pad-bottom safe-pad-x flex h-[100dvh] w-full flex-col items-center overflow-hidden">
      {/* Torchlit Dungeon Atmosphere Layer */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="torch-glow-left absolute -top-16 -left-16 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(239,108,59,0.22),transparent_70%)]" />
        <div className="torch-glow-right absolute -top-16 -right-16 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(244,184,65,0.2),transparent_70%)]" />
        <div className="dungeon-vignette absolute inset-0" />
        {EMBER_MOTES.map((m, i) => (
          <span
            key={i}
            className="ember-mote absolute rounded-full bg-[#ffd97d] shadow-[0_0_6px_#ef6c3b]"
            style={
              {
                left: m.left,
                bottom: m.bottom,
                width: m.size,
                height: m.size,
                '--ember-dx': m.dx,
                '--ember-dur': m.dur,
                '--ember-delay': m.delay,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Achievement Unlock Toast */}
      {toastAchievement && (
        <div
          role="status"
          aria-live="polite"
          className="stone-panel fixed top-3 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2.5 rounded-full border border-[#f4b841] bg-[#2a2012] px-4 py-2 shadow-xl"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f4b841] text-[10px] font-black text-[#120e0b]">
            {toastAchievement.badge}
          </span>
          <span className="text-xs font-bold text-[#ffd97d]">
            Badge Unlocked: {toastAchievement.name}
          </span>
        </div>
      )}

      {/* CAMP / START SCREEN */}
      {!run && (
        <main className="relative z-10 flex h-full w-full max-w-3xl flex-col justify-between gap-2.5 overflow-y-auto py-2">
          {/* Header & Crest */}
          <header className="stone-panel flex items-center justify-between gap-2 rounded-2xl border border-[#4a3728] bg-[#1d1611]/95 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0" aria-hidden="true">
                <rect width="40" height="40" rx="10" fill="#281f18" stroke="#f4b841" strokeWidth="1.8" />
                <path d="M20 7 L31 20 L20 33 L9 20 Z" fill="#f4b841" />
                <path d="M20 13 L25 20 L20 27 L15 20 Z" fill="#1d1611" />
              </svg>
              <div>
                <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#ffd97d]">
                  Relic Match Dungeon
                </h1>
                <p className="text-[11px] text-[#b8a58e]">
                  Link tiles, cleave skulls, forge relics
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="rounded-lg border border-[#4a3728] bg-[#120e0b] px-2.5 py-1.5 text-right">
                <div className="text-[10px] uppercase text-[#b8a58e]">Vault</div>
                <div className="tabular-nums text-xs font-extrabold text-[#ffd97d]">
                  {save.gold}g
                </div>
              </div>
              <div className="rounded-lg border border-[#4a3728] bg-[#120e0b] px-2.5 py-1.5 text-right">
                <div className="text-[10px] uppercase text-[#b8a58e]">Best</div>
                <div className="tabular-nums text-xs font-extrabold text-[#f7eedc]">
                  F{save.bestFloor}
                </div>
              </div>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={save.muted ? 'Unmute audio' : 'Mute audio'}
                className="tile-bevel flex h-11 w-11 items-center justify-center rounded-lg border border-[#4a3728] bg-[#281f18] text-xs font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
              >
                {save.muted ? 'OFF' : 'SFX'}
              </button>
            </div>
          </header>

          {/* Primary Play CTAs */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => startRun(false)}
              className="tile-bevel flex min-h-14 flex-col items-start justify-center rounded-2xl border border-[#fff2b2]/60 bg-gradient-to-b from-[#ffd97d] to-[#e09e24] px-4 py-3 text-left text-[#120e0b] shadow-lg transition-all hover:brightness-105 active:scale-[0.99]"
            >
              <span className="font-display text-lg font-black">Enter Dungeon</span>
              <span className="text-xs font-bold text-[#332208]">
                {heroStats.maxHp} Hearts • {heroStats.power} Power • {heroStats.maxShield} Shield
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setOpenModal('daily');
              }}
              className="tile-bevel flex min-h-14 flex-col items-start justify-center rounded-2xl border border-[#4fa8e8]/55 bg-gradient-to-b from-[#1b2d3e] to-[#13202d] px-4 py-3 text-left transition-colors hover:border-[#8ed0ff] active:scale-[0.99]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-display text-base font-bold text-[#8ed0ff]">
                  Daily Relic Run
                </span>
                <span className="rounded border border-[#f4b841]/35 bg-[#120e0b]/85 px-2 py-0.5 text-[10px] font-bold text-[#ffd97d]">
                  {dailyModifier.name}
                </span>
              </div>
              <span className="mt-0.5 text-xs text-[#b8a58e]">{dailyModifier.subtitle}</span>
            </button>
          </section>

          {/* Cozy Camp Upgrades (4 Stations with visual level pips right on Camp Screen) */}
          <section
            aria-label="Camp Upgrades"
            className="stone-panel rounded-2xl border border-[#4a3728] bg-[#1d1611]/95 p-3"
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#ffd97d]">Camp Upgrades</h2>
              <span className="text-[11px] text-[#b8a58e]">Spend Vault Gold</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CAMP_UPGRADE_DEFS.map((def) => {
                const lvl = save.upgrades[def.id];
                const maxed = lvl >= MAX_UPGRADE_LEVEL;
                const cost = maxed ? 0 : def.costs[lvl];
                const canAfford = !maxed && save.gold >= cost;

                return (
                  <button
                    key={def.id}
                    type="button"
                    disabled={maxed || !canAfford}
                    onClick={() => handleUpgrade(def.id)}
                    className={`tile-bevel flex min-h-14 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                      canAfford
                        ? 'border-[#f4b841]/55 bg-[#281f18] hover:border-[#ffd97d] hover:bg-[#32261d]'
                        : 'border-[#3d2e22] bg-[#17120e] opacity-85'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm font-bold text-[#f7eedc]">
                          {def.name}
                        </span>
                        <span className="rounded bg-[#120e0b] px-1.5 py-0.5 text-[10px] font-semibold text-[#ffd97d]">
                          {def.perkTag}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1">
                        {Array.from({ length: MAX_UPGRADE_LEVEL }).map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-2 w-4 rounded-sm ${
                              idx < lvl ? 'bg-[#f4b841]' : 'bg-[#120e0b] border border-[#3d2e22]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <span
                      className={`tabular-nums shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-extrabold ${
                        maxed
                          ? 'bg-[#120e0b] text-[#7c6a58]'
                          : canAfford
                            ? 'bg-[#f4b841] text-[#120e0b]'
                            : 'bg-[#1d1611] text-[#7c6a58]'
                      }`}
                    >
                      {maxed ? 'MAX' : `${cost}g`}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bottom Camp Actions */}
          <footer className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setOpenModal('camp');
              }}
              className="tile-bevel min-h-11 rounded-xl border border-[#4a3728] bg-[#281f18] px-3 py-2 text-sm font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
            >
              Equipped Gear (4)
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setOpenModal('badges');
              }}
              className="tile-bevel min-h-11 rounded-xl border border-[#4a3728] bg-[#281f18] px-3 py-2 text-sm font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
            >
              Badges ({save.unlockedAchievements.length}/{ACHIEVEMENTS.length})
            </button>
          </footer>
        </main>
      )}

      {/* ACTIVE DUNGEON PLAY VIEW (100dvh, zero overflow) */}
      {run && hud && (
        <main
          data-hitstop={hitstopActive ? 'true' : undefined}
          className="relative z-10 flex h-full w-full max-w-xl flex-col justify-between gap-1.5 py-1"
        >
          {/* Choreographed Projectiles & Slash Arcs Canvas */}
          <canvas
            ref={fxCanvasRef}
            className="pointer-events-none fixed inset-0 z-30 h-full w-full"
            aria-hidden="true"
          />

          {/* Top Cohesive 2-Tier Gilded-Stone HUD */}
          <header className="stone-panel flex flex-col gap-1.5 rounded-xl border border-[#4a3728] bg-[#1d1611]/95 px-2.5 py-1.5">
            {/* Row 1: Floor/Room, Fever Pips/Pill, Gold, Gear, SFX */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="shrink-0 rounded-lg border border-[#f4b841]/45 bg-[#281f18] px-2 py-1 text-center shadow-inner">
                  <div className="tabular-nums text-xs font-black tracking-tight text-[#ffd97d]">
                    F{hud.floor} · {hud.room}/{hud.roomsPerFloor}
                  </div>
                </div>

                {/* Always-visible Fever Streak Pips / Active FEVER Flame Pill */}
                <div
                  className={`flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 ${
                    hud.feverTurnsLeft > 0
                      ? 'anim-fever-pill border-[#ffd97d] bg-gradient-to-r from-[#52340b] to-[#754a10]'
                      : 'border-[#4a3728] bg-[#120e0b]'
                  }`}
                  title="Relic Fever Streak"
                  aria-label={
                    hud.feverTurnsLeft > 0
                      ? `Fever active ${hud.feverTurnsLeft} turns`
                      : `Fever streak ${hud.feverStreak} of ${hud.feverTargetStreak}`
                  }
                >
                  {hud.feverTurnsLeft > 0 ? (
                    <span className="flex items-center gap-1 text-[11px] font-black tracking-wide text-[#ffd97d]">
                      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
                        <path
                          d="M8 1.5 C10.5 4.5, 12.5 7, 12 10.2 C11.5 13, 9.8 14.5, 8 14.5 C5.6 14.5, 4 12.6, 4.2 10 C4.4 7.5, 6 5.5, 8 1.5 Z"
                          fill="#ffd97d"
                        />
                      </svg>
                      FEVER {hud.feverTurnsLeft}t
                    </span>
                  ) : (
                    <>
                      <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#b8a58e]">
                        FV
                      </span>
                      {Array.from({ length: hud.feverTargetStreak }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-2 w-2 rounded-full transition-colors ${
                            idx < hud.feverStreak
                              ? 'bg-[#ffd97d] shadow-[0_0_6px_#f4b841]'
                              : 'bg-[#3d2e22]'
                          }`}
                        />
                      ))}
                    </>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span className="tabular-nums flex items-center gap-1 rounded-lg border border-[#4a3728] bg-[#120e0b] px-2 py-1 text-xs font-extrabold text-[#ffd97d]">
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                    <circle cx="8" cy="8" r="6" fill="#f4b841" stroke="#fff2b2" strokeWidth="1.2" />
                    <path d="M8 4.5 L10.5 8 L8 11.5 L5.5 8 Z" fill="#8f5c0d" />
                  </svg>
                  {hud.gold}g
                </span>

                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    setOpenModal('camp');
                  }}
                  aria-label="Open Gear and Camp"
                  className="tile-bevel flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#4a3728] bg-[#281f18] px-2.5 text-xs font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
                >
                  Gear
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={save.muted ? 'Unmute audio' : 'Mute audio'}
                  className="tile-bevel flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#4a3728] bg-[#281f18] px-2.5 text-xs font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
                >
                  {save.muted ? 'OFF' : 'SFX'}
                </button>
              </div>
            </div>

            {/* Row 2: Visual HP Bar & Shield Bar */}
            <div className="grid grid-cols-2 gap-2">
              {/* HP Bar */}
              <div className="flex items-center gap-1.5 rounded-lg border border-[#3d2e22] bg-[#120e0b]/90 px-2 py-1">
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                  <path
                    d="M8 14 C8 14, 2 9.8, 2 5.8 C2 3.6, 3.8 2, 5.8 2 C7 2, 7.7 2.7, 8 3.4 C8.3 2.7, 9 2, 10.2 2 C12.2 2, 14 3.6, 14 5.8 C14 9.8, 8 14, 8 14 Z"
                    fill="#46c47e"
                  />
                </svg>
                <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-[#241a14]">
                  <div
                    className={`h-full transition-[width] duration-200 ${
                      hpPct <= 30
                        ? 'bg-gradient-to-r from-[#b82828] to-[#f06565]'
                        : 'bg-gradient-to-r from-[#28965c] to-[#68e39d]'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <span className="tabular-nums shrink-0 text-[11px] font-extrabold text-[#9af0be]">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>

              {/* Shield Bar */}
              <div className="flex items-center gap-1.5 rounded-lg border border-[#3d2e22] bg-[#120e0b]/90 px-2 py-1">
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                  <path
                    d="M3 2.5 L13 2.5 L13 8.5 C13 11.8, 8 14, 8 14 C8 14, 3 11.8, 3 8.5 Z"
                    fill="#4fa8e8"
                  />
                </svg>
                <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-[#18222e]">
                  <div
                    className="h-full bg-gradient-to-r from-[#2b6fa8] to-[#7ec8ff] transition-[width] duration-200"
                    style={{ width: `${shieldPct}%` }}
                  />
                </div>
                <span className="tabular-nums shrink-0 text-[11px] font-extrabold text-[#a2d8ff]">
                  {hud.shield}/{hud.maxShield}
                </span>
              </div>
            </div>
          </header>

          {/* Animated Top Battle Strip */}
          <ActionStrip
            enemy={run.enemy}
            heroAction={run.heroAction}
            enemyAction={run.enemyAction}
            freezeTurnsLeft={run.freezeTurnsLeft}
            feverTurnsLeft={run.feverTurnsLeft}
            pops={run.pops}
            combatPulse={combatPulse}
            heroAnchorRef={heroAnchorRef}
            enemyAnchorRef={enemyAnchorRef}
          />

          {/* 3 Zero-Turn Active Skills */}
          <section aria-label="Active Skills" className="grid grid-cols-3 gap-1.5">
            {(['fireball', 'frost', 'lightning'] as SkillId[]).map((id) => {
              const skill = run.skills[id];
              const def = SKILL_DEFS[id];
              const accent =
                id === 'fireball'
                  ? 'border-[#ef6c3b] text-[#ff9f6e]'
                  : id === 'frost'
                    ? 'border-[#56c2f0] text-[#a2e4ff]'
                    : 'border-[#f2c94c] text-[#ffe985]';

              return (
                <button
                  key={id}
                  type="button"
                  disabled={!skill.ready}
                  onClick={() => handleCastSkill(id)}
                  title={`${def.shortEffect} (Key ${def.keyHint})`}
                  className={`tile-bevel flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-1 transition-all ${
                    skill.ready
                      ? `${accent} anim-skill-ready bg-gradient-to-b from-[#332418] to-[#211710] hover:brightness-110 active:scale-[0.97]`
                      : 'border-[#3d2e22] bg-[#1a140f] text-[#8d7c68]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1 text-[11px] font-bold">
                    <span className="flex items-center gap-1 min-w-0">
                      <SkillIcon id={id} />
                      <span className="truncate">{def.name}</span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span className="hidden sm:inline-flex h-4 w-4 items-center justify-center rounded border border-[#4a3728] bg-[#120e0b] text-[9px] font-black text-[#b8a58e]">
                        {def.keyHint}
                      </span>
                      <span className="tabular-nums text-[10px]">
                        {skill.ready ? 'READY' : `${skill.mana}/${skill.maxMana}`}
                      </span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#120e0b]">
                    <div
                      className={`h-full transition-[width] duration-200 ${
                        id === 'fireball'
                          ? 'bg-gradient-to-r from-[#d94b1e] to-[#ff9f6e]'
                          : id === 'frost'
                            ? 'bg-gradient-to-r from-[#2c88b8] to-[#a2e4ff]'
                            : 'bg-gradient-to-r from-[#d4a017] to-[#ffe985]'
                      }`}
                      style={{ width: `${(skill.mana / skill.maxMana) * 100}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </section>

          {/* 6x6 Interactive Game Board */}
          <div className="flex flex-1 items-center justify-center min-h-0">
            <GameBoard
              run={run}
              gamepadCursor={gamepadCursor}
              gamepadLinkingPath={gamepadPath}
              hitstopActive={hitstopActive}
              combatPulse={combatPulse}
              skillBurstEvent={skillBurstEvent}
              comboBanner={comboBanner}
              boardContainerRef={boardContainerRef}
              onExecuteChain={handleExecuteChain}
              onUnlockAudio={unlockAudio}
            />
          </div>

          {/* Subtle Desktop Shortcut Hint */}
          <footer className="hidden sm:flex items-center justify-center gap-4 text-[11px] text-[#8d7c68]">
            <span>Keys 1 / 2 / 3: Cast Skills</span>
            <span>M: Mute</span>
            <span>Gamepad: Stick + Hold A</span>
          </footer>
        </main>
      )}

      {/* Native <dialog> Modals */}
      <Overlays
        openModal={openModal}
        onClose={() => setOpenModal(null)}
        save={save}
        run={run}
        pendingLoot={run?.pendingLoot ?? null}
        dailyDateKey={dailyDateKey}
        dailyModifier={dailyModifier}
        onLootChoice={handleLootChoice}
        onUpgrade={handleUpgrade}
        onStartDaily={() => startRun(true)}
        onPlayAgain={() => startRun(Boolean(run?.isDaily))}
        onReturnToCamp={() => {
          setOpenModal(null);
          setRun(null);
        }}
      />
    </div>
  );
}

export default App;
