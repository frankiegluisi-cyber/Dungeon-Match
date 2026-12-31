import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionStrip } from './components/ActionStrip';
import { GameBoard } from './components/GameBoard';
import { Overlays, type ModalKind } from './components/Overlays';
import { audio } from './game/audio';
import {
  ACHIEVEMENTS,
  CAMP_UPGRADE_DEFS,
  GRID_SIZE,
  MAX_UPGRADE_LEVEL,
  SKILL_DEFS,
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

export function App() {
  const [save, setSave] = useState<SaveData>(() => {
    const loaded = loadSave();
    audio.setMuted(loaded.muted);
    return loaded;
  });
  const [run, setRun] = useState<RunState | null>(null);
  const [openModal, setOpenModal] = useState<ModalKind>(null);
  const [toastAchievement, setToastAchievement] = useState<Achievement | null>(null);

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

  // Clear transient hit/slash animations after brief delay
  useEffect(() => {
    if (!run) return;
    if (run.heroAction === 'idle' && run.enemyAction === 'idle' && run.shakeLevel === 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setRun((prev) =>
        prev ? { ...prev, heroAction: 'idle', enemyAction: 'idle', shakeLevel: 0 } : prev
      );
    }, 340);
    return () => window.clearTimeout(timer);
  }, [run?.turn, run?.heroAction, run?.enemyAction, run?.shakeLevel]);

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
      audio.playVictoryFanfare();
    },
    [save, dailyDateKey]
  );

  const handleExecuteChain = useCallback(
    (path: GridPos[]) => {
      if (!run || run.phase !== 'playing') return;
      const nextRun = resolveChain(run, path, save);
      audio.playSfxList(nextRun.lastSfxEvents, nextRun.feverTurnsLeft > 0);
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
    [run, save, saveAndPersist, showUnlockedToasts]
  );

  const handleCastSkill = useCallback(
    (skillId: SkillId) => {
      if (!run || run.phase !== 'playing') return;
      if (!run.skills[skillId].ready) return;
      audio.unlock();
      const nextRun = castSkill(run, skillId, save);
      audio.playSfxList(nextRun.lastSfxEvents, nextRun.feverTurnsLeft > 0);
      setRun(nextRun);
      showUnlockedToasts(nextRun.newlyUnlocked, save);

      if (nextRun.phase === 'loot' && nextRun.pendingLoot) {
        setOpenModal('loot');
      }
    },
    [run, save, showUnlockedToasts]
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
          setRun((prev) =>
            prev
              ? {
                  ...prev,
                  maxHp: updatedStats.maxHp,
                  hp: Math.min(updatedStats.maxHp, prev.hp + 6),
                  maxShield: updatedStats.maxShield,
                  basePower: updatedStats.power,
                  feverTargetStreak: updatedStats.feverTargetStreak,
                  feverMinChain: updatedStats.feverMinChain,
                }
              : prev
          );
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
                if (res.action === 'add') audio.playChainStep(res.path.length - 1, run.feverTurnsLeft > 0);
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

  return (
    <div className="dungeon-backdrop safe-pad-top safe-pad-bottom safe-pad-x flex h-[100dvh] w-full flex-col items-center overflow-hidden">
      {/* Achievement Unlock Toast */}
      {toastAchievement && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2.5 rounded-full border border-[#f4b841] bg-[#2a2012] px-4 py-2 shadow-xl"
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
        <main className="flex h-full w-full max-w-3xl flex-col justify-between gap-2.5 overflow-y-auto py-2">
          {/* Header & Crest */}
          <header className="flex items-center justify-between gap-2 rounded-2xl border border-[#3d2e22] bg-[#1d1611]/90 px-3.5 py-2.5">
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
              <div className="rounded-lg border border-[#3d2e22] bg-[#120e0b] px-2.5 py-1.5 text-right">
                <div className="text-[10px] uppercase text-[#b8a58e]">Vault</div>
                <div className="tabular-nums text-xs font-extrabold text-[#ffd97d]">
                  {save.gold}g
                </div>
              </div>
              <div className="rounded-lg border border-[#3d2e22] bg-[#120e0b] px-2.5 py-1.5 text-right">
                <div className="text-[10px] uppercase text-[#b8a58e]">Best</div>
                <div className="tabular-nums text-xs font-extrabold text-[#f7eedc]">
                  F{save.bestFloor}
                </div>
              </div>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={save.muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#3d2e22] bg-[#281f18] text-xs font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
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
              className="flex min-h-14 flex-col items-start justify-center rounded-2xl border border-[#ffd97d]/60 bg-[#f4b841] px-4 py-3 text-left text-[#120e0b] shadow-lg transition-colors hover:bg-[#ffd97d] active:scale-[0.99]"
            >
              <span className="font-display text-lg font-black">Enter Dungeon</span>
              <span className="text-xs font-semibold text-[#332208]">
                {heroStats.maxHp} Hearts • {heroStats.power} Power • {heroStats.maxShield} Shield
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setOpenModal('daily');
              }}
              className="flex min-h-14 flex-col items-start justify-center rounded-2xl border border-[#4fa8e8]/50 bg-[#172533] px-4 py-3 text-left transition-colors hover:border-[#8ed0ff] active:scale-[0.99]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-display text-base font-bold text-[#8ed0ff]">
                  Daily Relic Run
                </span>
                <span className="rounded bg-[#120e0b]/80 px-2 py-0.5 text-[10px] font-bold text-[#ffd97d]">
                  {dailyModifier.name}
                </span>
              </div>
              <span className="mt-0.5 text-xs text-[#b8a58e]">{dailyModifier.subtitle}</span>
            </button>
          </section>

          {/* Cozy Camp Upgrades (4 Stations with visual level pips right on Camp Screen) */}
          <section
            aria-label="Camp Upgrades"
            className="rounded-2xl border border-[#3d2e22] bg-[#1d1611]/95 p-3"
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
                    className={`flex min-h-14 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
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
              className="min-h-11 rounded-xl border border-[#3d2e22] bg-[#281f18] px-3 py-2 text-sm font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
            >
              Equipped Gear (4)
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setOpenModal('badges');
              }}
              className="min-h-11 rounded-xl border border-[#3d2e22] bg-[#281f18] px-3 py-2 text-sm font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
            >
              Badges ({save.unlockedAchievements.length}/{ACHIEVEMENTS.length})
            </button>
          </footer>
        </main>
      )}

      {/* ACTIVE DUNGEON PLAY VIEW (100dvh, zero overflow) */}
      {run && hud && (
        <main className="flex h-full w-full max-w-xl flex-col justify-between gap-1.5 py-1">
          {/* Top Compact HUD */}
          <header className="flex items-center justify-between gap-1.5 rounded-xl border border-[#3d2e22] bg-[#1d1611]/95 px-2.5 py-1.5">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-[#281f18] border border-[#3d2e22] px-2 py-1 text-center">
                <div className="tabular-nums text-xs font-black text-[#ffd97d]">
                  F{hud.floor}-{hud.room}/{hud.roomsPerFloor}
                </div>
              </div>

              {/* Hearts & Shield */}
              <div className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                <span className="tabular-nums text-[#7ee6ac]">
                  HP {hud.hp}/{hud.maxHp}
                </span>
                <span className="tabular-nums text-[#8ed0ff]">
                  SH {hud.shield}/{hud.maxShield}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Fever Pips */}
              <div
                className="hidden xs:flex items-center gap-1 rounded-lg border border-[#3d2e22] bg-[#120e0b] px-2 py-1"
                title="Relic Fever Streak"
              >
                {hud.feverTurnsLeft > 0 ? (
                  <span className="text-[11px] font-black text-[#ffd97d]">
                    FEVER {hud.feverTurnsLeft}t
                  </span>
                ) : (
                  Array.from({ length: hud.feverTargetStreak }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-2 w-2 rounded-full ${
                        idx < hud.feverStreak ? 'bg-[#f4b841]' : 'bg-[#3d2e22]'
                      }`}
                    />
                  ))
                )}
              </div>

              <span className="tabular-nums rounded-lg border border-[#3d2e22] bg-[#120e0b] px-2 py-1 text-xs font-extrabold text-[#ffd97d]">
                {hud.gold}g
              </span>

              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  setOpenModal('camp');
                }}
                aria-label="Open Gear and Camp"
                className="min-h-11 rounded-lg border border-[#3d2e22] bg-[#281f18] px-2.5 text-xs font-bold text-[#f7eedc]"
              >
                Gear
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={save.muted ? 'Unmute audio' : 'Mute audio'}
                className="min-h-11 rounded-lg border border-[#3d2e22] bg-[#281f18] px-2.5 text-xs font-bold text-[#f7eedc]"
              >
                {save.muted ? 'OFF' : 'SFX'}
              </button>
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
                  className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-1 transition-all ${
                    skill.ready
                      ? `${accent} bg-[#2a1f16] shadow-[0_0_14px_rgba(244,184,65,0.22)] hover:brightness-110 active:scale-[0.97]`
                      : 'border-[#3d2e22] bg-[#1a140f] text-[#8d7c68]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1 text-[11px] font-bold">
                    <span className="truncate">{def.name}</span>
                    <span className="tabular-nums text-[10px]">
                      {skill.ready ? 'READY' : `${skill.mana}/${skill.maxMana}`}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#120e0b]">
                    <div
                      className={`h-full transition-[width] duration-150 ${
                        id === 'fireball'
                          ? 'bg-[#ef6c3b]'
                          : id === 'frost'
                            ? 'bg-[#56c2f0]'
                            : 'bg-[#f2c94c]'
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
