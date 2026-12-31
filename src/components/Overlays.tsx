import React, { useEffect, useId, useRef } from 'react';
import {
  ACHIEVEMENTS,
  CAMP_UPGRADE_DEFS,
  MAX_UPGRADE_LEVEL,
  RARITY_STYLE,
} from '../game/config';
import { compareGear } from '../game/logic';
import type {
  CampUpgradeId,
  DailyModifier,
  GearItem,
  GearSlot,
  RunState,
  SaveData,
} from '../game/types';

export type ModalKind = 'loot' | 'camp' | 'daily' | 'badges' | 'summary' | null;

interface OverlaysProps {
  openModal: ModalKind;
  onClose: () => void;
  save: SaveData;
  run: RunState | null;
  pendingLoot: GearItem | null;
  dailyDateKey: string;
  dailyModifier: DailyModifier;
  onLootChoice: (action: 'equip' | 'scrap') => void;
  onUpgrade: (id: CampUpgradeId) => void;
  onStartDaily: () => void;
  onPlayAgain: () => void;
  onReturnToCamp: () => void;
}

const SLOT_LABELS: Record<GearSlot, string> = {
  weapon: 'Weapon',
  shield: 'Shield',
  ring: 'Ring',
  charm: 'Charm',
};

const SCRAP_VALUE: Record<GearItem['rarity'], number> = {
  Common: 12,
  Rare: 24,
  Epic: 42,
  Relic: 70,
};

export const Overlays: React.FC<OverlaysProps> = ({
  openModal,
  onClose,
  save,
  run,
  pendingLoot,
  dailyDateKey,
  dailyModifier,
  onLootChoice,
  onUpgrade,
  onStartDaily,
  onPlayAgain,
  onReturnToCamp,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const isMandatory = openModal === 'loot' || openModal === 'summary';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (openModal) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [openModal]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (!isMandatory && openModal !== null) {
        onClose();
      }
    };

    const handleCancel = (e: Event) => {
      if (isMandatory) {
        e.preventDefault();
      }
    };

    // Light-dismiss fallback for browsers without native closedby="any"
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = !isMandatory && dialog.open && isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!isMandatory && pressedOutside && dialog.open && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [isMandatory, onClose, openModal]);

  if (!openModal) {
    return <dialog ref={dialogRef} aria-labelledby={titleId} />;
  }

  const closedByProp = isMandatory ? 'none' : 'any';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: closedByProp } as Record<string, string>)}
      className="stone-panel w-full overflow-hidden border-[#4a3728]"
    >
      {/* Gilded top accent trim */}
      <div
        className="h-1 w-full shrink-0 bg-gradient-to-r from-[#8f5c0d] via-[#ffd97d] to-[#8f5c0d]"
        aria-hidden="true"
      />

      {/* LOOT DROP COMPARISON MODAL */}
      {openModal === 'loot' && pendingLoot && (
        <div className="flex flex-col gap-4 p-4 sm:p-5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#f4b841]">
                Treasure Found
              </span>
              <h1 id={titleId} className="font-display text-xl font-bold text-[#f7eedc]">
                {pendingLoot.name}
              </h1>
            </div>
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-bold shadow-sm ${RARITY_STYLE[pendingLoot.rarity].border} ${RARITY_STYLE[pendingLoot.rarity].bg} ${RARITY_STYLE[pendingLoot.rarity].text}`}
            >
              {pendingLoot.rarity} {SLOT_LABELS[pendingLoot.slot]}
            </span>
          </div>

          {/* Stat Deltas vs Equipped */}
          <div
            className={`tile-bevel rounded-xl border-2 p-3.5 ${RARITY_STYLE[pendingLoot.rarity].border} ${RARITY_STYLE[pendingLoot.rarity].bg}`}
          >
            <div className="mb-2 text-xs font-semibold text-[#c7b59e]">
              Compared to equipped {save.equipped[pendingLoot.slot].name}:
            </div>
            <div className="grid grid-cols-3 gap-2">
              {compareGear(pendingLoot, save.equipped[pendingLoot.slot]).map((delta) => {
                const up = delta.diff > 0;
                const down = delta.diff < 0;
                return (
                  <div
                    key={delta.stat}
                    className="flex flex-col items-center rounded-lg border border-[#4a3728] bg-[#120e0b]/85 px-2 py-2 shadow-inner"
                  >
                    <span className="text-[11px] text-[#b8a58e]">{delta.stat}</span>
                    <span
                      className={`tabular-nums text-sm font-extrabold ${
                        up
                          ? 'text-[#46c47e]'
                          : down
                            ? 'text-[#e05252]'
                            : 'text-[#b8a58e]'
                      }`}
                    >
                      {up ? `▲ +${delta.diff}` : down ? `▼ ${delta.diff}` : '— 0'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Plain-English Perk Tags */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {pendingLoot.perks.map((perk) => (
                <span
                  key={perk}
                  className="rounded-md border border-[#f4b841]/45 bg-[#120e0b]/90 px-2.5 py-1 text-xs font-semibold text-[#ffd97d]"
                >
                  {perk}
                </span>
              ))}
            </div>
          </div>

          {/* 1-Tap Choice Buttons (>= 48px height) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => onLootChoice('equip')}
              className="tile-bevel min-h-12 rounded-xl border border-[#fff2b2]/50 bg-gradient-to-b from-[#ffd97d] to-[#e09e24] px-4 py-3 font-extrabold text-[#120e0b] shadow-md transition-all hover:brightness-105 active:scale-[0.98]"
            >
              Equip
            </button>
            <button
              type="button"
              onClick={() => onLootChoice('scrap')}
              className="tile-bevel min-h-12 rounded-xl border border-[#4a3728] bg-[#281f18] px-4 py-3 font-bold text-[#ffd97d] transition-colors hover:border-[#f4b841]/60 hover:bg-[#33271e] active:scale-[0.98]"
            >
              Scrap for {SCRAP_VALUE[pendingLoot.rarity]} Gold
            </button>
          </div>
        </div>
      )}

      {/* CAMP & GEAR DRAWER MODAL */}
      {openModal === 'camp' && (
        <div className="flex flex-col gap-4 p-4 sm:p-5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 border-b border-[#4a3728] pb-3">
            <div>
              <h1 id={titleId} className="font-display text-xl font-bold text-[#ffd97d]">
                Camp &amp; Gear
              </h1>
              <p className="text-xs text-[#b8a58e]">
                Vault Gold: <strong className="tabular-nums text-[#ffd97d]">{save.gold}</strong>
              </p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="tile-bevel min-h-11 rounded-lg border border-[#4a3728] bg-[#281f18] px-3.5 py-2 text-sm font-semibold text-[#f7eedc] hover:border-[#f4b841]/60"
            >
              Close
            </button>
          </div>

          {/* 4 Equipped Gear Slots */}
          <div>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#b8a58e]">
              Equipped Gear
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(['weapon', 'shield', 'ring', 'charm'] as GearSlot[]).map((slot) => {
                const item = save.equipped[slot];
                const style = RARITY_STYLE[item.rarity];
                return (
                  <div
                    key={slot}
                    className={`rounded-xl border p-2.5 ${style.border} ${style.bg}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold uppercase text-[#b8a58e]">
                        {SLOT_LABELS[slot]}
                      </span>
                      <span className={`text-[11px] font-bold ${style.text}`}>{item.rarity}</span>
                    </div>
                    <div className="mt-0.5 font-display text-sm font-bold text-[#f7eedc]">
                      {item.name}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-[#d8c7b0]">
                      {item.power > 0 && <span>+{item.power} Power</span>}
                      {item.armor > 0 && <span>+{item.armor} Armor</span>}
                      {item.hearts > 0 && <span>+{item.hearts} Hearts</span>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {item.perks.map((p) => (
                        <span
                          key={p}
                          className="rounded bg-[#120e0b]/80 px-1.5 py-0.5 text-[10px] font-semibold text-[#ffd97d]"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4 Camp Upgrade Stations */}
          <div>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#b8a58e]">
              Camp Stations
            </h2>
            <div className="flex flex-col gap-2">
              {CAMP_UPGRADE_DEFS.map((def) => {
                const lvl = save.upgrades[def.id];
                const maxed = lvl >= MAX_UPGRADE_LEVEL;
                const cost = maxed ? 0 : def.costs[lvl];
                const canAfford = !maxed && save.gold >= cost;

                return (
                  <div
                    key={def.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#3d2e22] bg-[#281f18] p-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-[#f7eedc]">
                          {def.name}
                        </span>
                        <span className="rounded bg-[#120e0b] px-1.5 py-0.5 text-[10px] font-semibold text-[#ffd97d]">
                          {def.perkTag}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1" aria-label={`Level ${lvl} of ${MAX_UPGRADE_LEVEL}`}>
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

                    <button
                      type="button"
                      disabled={maxed || !canAfford}
                      onClick={() => onUpgrade(def.id)}
                      className={`min-h-11 shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                        maxed
                          ? 'bg-[#120e0b] text-[#7c6a58] border border-[#3d2e22]'
                          : canAfford
                            ? 'bg-[#f4b841] text-[#120e0b] hover:bg-[#ffd97d]'
                            : 'bg-[#1d1611] text-[#7c6a58] border border-[#3d2e22]'
                      }`}
                    >
                      {maxed ? 'Maxed' : `Upgrade (${cost}g)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* DAILY RELIC RUN MODAL */}
      {openModal === 'daily' && (
        <div className="flex flex-col gap-4 p-4 sm:p-5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 border-b border-[#4a3728] pb-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#f4b841]">
                Daily Seed • {dailyDateKey}
              </span>
              <h1 id={titleId} className="font-display text-xl font-bold text-[#f7eedc]">
                {dailyModifier.name}
              </h1>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="tile-bevel min-h-11 rounded-lg border border-[#4a3728] bg-[#281f18] px-3.5 py-2 text-sm font-semibold text-[#f7eedc] hover:border-[#f4b841]/60"
            >
              Close
            </button>
          </div>

          <div className="tile-bevel rounded-xl border border-[#f4b841]/45 bg-[#281f18] p-3.5">
            <div className="text-sm font-bold text-[#ffd97d]">{dailyModifier.subtitle}</div>
            <p className="mt-1 text-sm text-[#d8c7b0]">{dailyModifier.description}</p>
          </div>

          {save.dailyBestByDate[dailyDateKey] && (
            <div className="flex items-center justify-between rounded-xl border border-[#4a3728] bg-[#120e0b]/75 px-3.5 py-2.5 text-xs">
              <span className="text-[#b8a58e]">Today&apos;s Best</span>
              <span className="tabular-nums font-bold text-[#ffd97d]">
                Floor {save.dailyBestByDate[dailyDateKey].bestFloor} •{' '}
                {save.dailyBestByDate[dailyDateKey].bestScore} pts
              </span>
            </div>
          )}

          <button
            type="button"
            autoFocus
            onClick={onStartDaily}
            className="tile-bevel min-h-12 rounded-xl border border-[#fff2b2]/50 bg-gradient-to-b from-[#ffd97d] to-[#e09e24] px-4 py-3 font-extrabold text-[#120e0b] hover:brightness-105 active:scale-[0.98]"
          >
            Start Daily Relic Run
          </button>
        </div>
      )}

      {/* ACHIEVEMENT BADGES MODAL */}
      {openModal === 'badges' && (
        <div className="flex flex-col gap-4 p-4 sm:p-5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 border-b border-[#4a3728] pb-3">
            <div>
              <h1 id={titleId} className="font-display text-xl font-bold text-[#ffd97d]">
                Relic Badges
              </h1>
              <p className="text-xs text-[#b8a58e]">
                Unlocked {save.unlockedAchievements.length} of {ACHIEVEMENTS.length}
              </p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="tile-bevel min-h-11 rounded-lg border border-[#4a3728] bg-[#281f18] px-3.5 py-2 text-sm font-semibold text-[#f7eedc] hover:border-[#f4b841]/60"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ACHIEVEMENTS.map((ach) => {
              const unlocked = save.unlockedAchievements.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`tile-bevel flex items-start gap-2.5 rounded-xl border p-2.5 ${
                    unlocked
                      ? 'border-[#f4b841]/60 bg-[#2a2012]'
                      : 'border-[#3d2e22] bg-[#16110d] opacity-70'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-xs font-black ${
                      unlocked
                        ? 'border-[#ffd97d] bg-[#f4b841] text-[#120e0b]'
                        : 'border-[#3d2e22] bg-[#1d1611] text-[#7c6a58]'
                    }`}
                  >
                    {ach.badge}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#f7eedc]">{ach.name}</div>
                    <div className="text-xs text-[#b8a58e]">{ach.description}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* RUN SUMMARY MODAL */}
      {openModal === 'summary' && run && (
        <div className="flex flex-col gap-4 p-4 sm:p-5 overflow-y-auto">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#e05252]">
              Expedition Ended
            </span>
            <h1 id={titleId} className="font-display text-2xl font-bold text-[#ffd97d]">
              {run.isDaily ? `Daily Run • Floor ${run.floor}` : `Reached Floor ${run.floor}`}
            </h1>
            <p className="text-xs text-[#b8a58e]">
              Your gold and unlocked badges have been stored in the Camp Vault.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="tile-bevel rounded-xl border border-[#4a3728] bg-[#281f18] p-3">
              <div className="text-[11px] text-[#b8a58e]">Score</div>
              <div className="tabular-nums text-lg font-extrabold text-[#f7eedc]">{run.score}</div>
            </div>
            <div className="tile-bevel rounded-xl border border-[#4a3728] bg-[#281f18] p-3">
              <div className="text-[11px] text-[#b8a58e]">Gold Banked</div>
              <div className="tabular-nums text-lg font-extrabold text-[#ffd97d]">+{run.gold}g</div>
            </div>
            <div className="tile-bevel rounded-xl border border-[#4a3728] bg-[#281f18] p-3">
              <div className="text-[11px] text-[#b8a58e]">Bosses Slain</div>
              <div className="tabular-nums text-lg font-extrabold text-[#f7eedc]">
                {run.stats.bossesSlain}
              </div>
            </div>
            <div className="tile-bevel rounded-xl border border-[#4a3728] bg-[#281f18] p-3">
              <div className="text-[11px] text-[#b8a58e]">Longest Chain</div>
              <div className="tabular-nums text-lg font-extrabold text-[#f7eedc]">
                {run.stats.longestChain} tiles
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={onPlayAgain}
              className="tile-bevel min-h-12 rounded-xl border border-[#fff2b2]/50 bg-gradient-to-b from-[#ffd97d] to-[#e09e24] px-4 py-3 font-extrabold text-[#120e0b] hover:brightness-105 active:scale-[0.98]"
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={onReturnToCamp}
              className="tile-bevel min-h-12 rounded-xl border border-[#4a3728] bg-[#281f18] px-4 py-3 font-bold text-[#f7eedc] hover:border-[#f4b841]/60"
            >
              Return to Camp
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};
