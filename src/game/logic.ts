import {
  BOSS_DEFINITIONS,
  CAMP_UPGRADE_DEFS,
  CHARGED_RELIC_THRESHOLD,
  GEAR_NAMES,
  GEAR_PERK_POOL,
  GRID_SIZE,
  MAX_UPGRADE_LEVEL,
  MIN_CHAIN_LENGTH,
  MONSTER_POOL,
  ROOMS_PER_FLOOR,
  SKILL_DEFS,
} from './config';
import { createDailyRng, getDailyModifier } from './daily';
import type {
  AchievementId,
  Board,
  CampUpgradeId,
  ChainPreview,
  DailyModifier,
  Enemy,
  FloatingPop,
  GearDeltaItem,
  GearItem,
  GearPerkTag,
  GearSlot,
  GridPos,
  HazardKind,
  HudSnapshot,
  Rarity,
  RunState,
  SaveData,
  SkillId,
  SkillState,
  Tile,
  TileKind,
} from './types';

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter}`;
}

export interface HeroStats {
  maxHp: number;
  maxShield: number;
  power: number;
  goldBonus: number;
  manaBonus: number;
  feverDuration: number;
  feverTargetStreak: number;
  feverMinChain: number;
  cartographerLevel: number;
  luckyChestCount: number;
  feverBoostCount: number;
}

export function computeHeroStats(save: SaveData): HeroStats {
  const gearList = Object.values(save.equipped);
  let gearPower = 0;
  let gearArmor = 0;
  let gearHearts = 0;
  let goldBonus = 0;
  let manaBonus = 0;
  let luckyChestCount = 0;
  let feverBoostCount = 0;

  for (const item of gearList) {
    gearPower += item.power;
    gearArmor += item.armor;
    gearHearts += item.hearts;
    for (const perk of item.perks) {
      if (perk === 'Stronger Hit') gearPower += 1;
      if (perk === 'Bigger Shield') gearArmor += 2;
      if (perk === 'Extra Heart') gearHearts += 3;
      if (perk === 'More Gold') goldBonus += 2;
      if (perk === 'Faster Skills') manaBonus += 1;
      if (perk === 'Lucky Chest') luckyChestCount += 1;
      if (perk === 'Fever Boost') feverBoostCount += 1;
    }
  }

  const lantern = save.upgrades.lantern;
  const feverTargetStreak = lantern >= 2 ? 2 : 3;
  const feverMinChain = lantern >= 4 ? 4 : 5;
  const feverDuration = lantern >= 5 ? 4 : 3;

  return {
    maxHp: 30 + gearHearts + save.upgrades.apothecary * 6,
    maxShield: 12 + gearArmor,
    power: 4 + gearPower + save.upgrades.blacksmith * 2,
    goldBonus,
    manaBonus,
    feverDuration,
    feverTargetStreak,
    feverMinChain,
    cartographerLevel: save.upgrades.cartographer,
    luckyChestCount,
    feverBoostCount,
  };
}

function pickWeightedKind(
  floor: number,
  modifier: DailyModifier | null,
  rng: () => number
): TileKind {
  const weights: Array<[TileKind, number]> = [
    ['sword', 19],
    ['skull', 16 + Math.min(8, Math.floor(floor / 2))],
    ['shield', 14],
    ['potion', 11],
    ['coin', modifier?.id === 'treasure_rush' ? 22 : 14],
    ['chest', modifier?.id === 'treasure_rush' ? 6 : 3],
    ['fire', 8],
    ['frost', modifier?.id === 'frost_cavern' ? 14 : 8],
    ['shock', 8],
  ];

  const total = weights.reduce((acc, [, w]) => acc + w, 0);
  let roll = rng() * total;
  for (const [kind, weight] of weights) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return 'sword';
}

export function spawnTile(
  row: number,
  col: number,
  floor: number,
  modifier: DailyModifier | null,
  rng: () => number = Math.random,
  forcedKind?: TileKind
): Tile {
  const kind = forcedKind ?? pickWeightedKind(floor, modifier, rng);
  const tile: Tile = {
    id: nextId('t'),
    row,
    col,
    kind,
    charged: false,
  };

  if (kind === 'skull') {
    const hp = 6 + floor * 2;
    tile.hp = hp;
    tile.maxHp = hp;
    tile.atk = 3 + Math.floor(floor * 0.75);
    tile.countdown = floor >= 6 ? 3 : 4;
  }

  if (
    modifier?.id === 'bomb_gauntlet' &&
    kind !== 'skull' &&
    kind !== 'chest' &&
    rng() < 0.08
  ) {
    tile.hazard = { kind: 'bomb', turnsLeft: 3 };
  }

  return tile;
}

export function areAdjacent(a: GridPos, b: GridPos): boolean {
  if (a.row === b.row && a.col === b.col) return false;
  return Math.abs(a.row - b.row) <= 1 && Math.abs(a.col - b.col) <= 1;
}

function isCombatKind(kind: TileKind): boolean {
  return kind === 'sword' || kind === 'skull';
}

export function getChainFamily(board: Board, path: GridPos[]): TileKind | null {
  for (const pos of path) {
    const tile = board[pos.row]?.[pos.col];
    if (!tile) continue;
    if (!tile.charged) {
      return tile.kind;
    }
  }
  const first = path[0] ? board[path[0].row]?.[path[0].col] : undefined;
  return first ? first.kind : null;
}

export function canLinkTile(board: Board, path: GridPos[], nextPos: GridPos): boolean {
  const nextTile = board[nextPos.row]?.[nextPos.col];
  if (!nextTile) return false;
  if (nextTile.hazard?.kind === 'ice') return false;

  if (path.length === 0) return true;
  const last = path[path.length - 1];
  if (!areAdjacent(last, nextPos)) return false;

  if (path.some((p) => p.row === nextPos.row && p.col === nextPos.col)) {
    return false;
  }

  const lastTile = board[last.row]?.[last.col];
  if (!lastTile) return false;

  // Charged Relic acts as a wildcard bridge and amplifies the chain
  if (nextTile.charged || lastTile.charged) return true;

  const family = getChainFamily(board, path);
  if (!family) return true;

  if (nextTile.kind === family) return true;
  if (isCombatKind(family) && isCombatKind(nextTile.kind)) return true;

  return false;
}

export function extendPath(
  board: Board,
  path: GridPos[],
  nextPos: GridPos
): { path: GridPos[]; action: 'start' | 'add' | 'backtrack' | 'noop' } {
  if (path.length === 0) {
    const tile = board[nextPos.row]?.[nextPos.col];
    if (!tile || tile.hazard?.kind === 'ice') {
      return { path, action: 'noop' };
    }
    return { path: [nextPos], action: 'start' };
  }

  // Backtrack-to-undo if pointer returns onto the previous tile
  if (path.length >= 2) {
    const prev = path[path.length - 2];
    if (prev.row === nextPos.row && prev.col === nextPos.col) {
      return { path: path.slice(0, -1), action: 'backtrack' };
    }
  }

  if (canLinkTile(board, path, nextPos)) {
    return { path: [...path, nextPos], action: 'add' };
  }

  return { path, action: 'noop' };
}

export function isChainExecutable(board: Board, path: GridPos[]): boolean {
  if (path.length >= MIN_CHAIN_LENGTH) return true;
  if (path.length === 2) {
    const a = board[path[0].row]?.[path[0].col];
    const b = board[path[1].row]?.[path[1].col];
    if (a && b && ((a.kind === 'sword' && b.kind === 'skull') || (a.kind === 'skull' && b.kind === 'sword'))) {
      return true;
    }
  }
  return false;
}

export function hasPlayableMove(board: Board): boolean {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const start = board[r][c];
      if (start.hazard?.kind === 'ice') continue;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const r2 = r + dr;
          const c2 = c + dc;
          if (r2 < 0 || r2 >= GRID_SIZE || c2 < 0 || c2 >= GRID_SIZE) continue;
          const path2 = [
            { row: r, col: c },
            { row: r2, col: c2 },
          ];
          if (!canLinkTile(board, [{ row: r, col: c }], { row: r2, col: c2 })) continue;
          if (isChainExecutable(board, path2)) return true;

          for (let dr2 = -1; dr2 <= 1; dr2++) {
            for (let dc2 = -1; dc2 <= 1; dc2++) {
              if (dr2 === 0 && dc2 === 0) continue;
              const r3 = r2 + dr2;
              const c3 = c2 + dc2;
              if (r3 < 0 || r3 >= GRID_SIZE || c3 < 0 || c3 >= GRID_SIZE) continue;
              if (canLinkTile(board, path2, { row: r3, col: c3 })) {
                return true;
              }
            }
          }
        }
      }
    }
  }
  return false;
}

export function ensurePlayableBoard(
  board: Board,
  floor: number,
  modifier: DailyModifier | null,
  rng: () => number = Math.random
): Board {
  if (hasPlayableMove(board)) return board;

  // Replace top row swords/coins to guarantee a playable 3-chain without losing hazards
  const next = board.map((row) => row.map((t) => ({ ...t })));
  for (let c = 0; c < 3; c++) {
    next[0][c] = spawnTile(0, c, floor, modifier, rng, 'sword');
  }
  return next;
}

export function createInitialBoard(
  floor: number,
  modifier: DailyModifier | null,
  rng: () => number = Math.random
): Board {
  const board: Board = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    const row: Tile[] = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      row.push(spawnTile(r, c, floor, modifier, rng));
    }
    board.push(row);
  }

  if (modifier?.id === 'frost_cavern') {
    const spots = [
      { r: 1, c: 1 },
      { r: 4, c: 4 },
    ];
    for (const spot of spots) {
      board[spot.r][spot.c].hazard = { kind: 'ice' };
    }
  }

  if (modifier?.id === 'relic_surge') {
    const rr = Math.floor(rng() * GRID_SIZE);
    const cc = Math.floor(rng() * GRID_SIZE);
    board[rr][cc].charged = true;
  }

  return ensurePlayableBoard(board, floor, modifier, rng);
}

export function spawnEnemyForRoom(
  floor: number,
  room: number,
  rng: () => number = Math.random,
  forceBoss = false
): Enemy {
  const isBossRoom = forceBoss || (floor % 5 === 0 && room === ROOMS_PER_FLOOR);
  if (isBossRoom) {
    const bossIndex = Math.max(0, Math.floor(floor / 5) - 1) % BOSS_DEFINITIONS.length;
    const boss = BOSS_DEFINITIONS[bossIndex];
    const cycle = Math.floor((Math.max(1, floor / 5) - 1) / BOSS_DEFINITIONS.length);
    const hp = boss.baseHp + cycle * 35;
    const atk = boss.baseAtk + cycle * 3;
    return {
      id: nextId('boss'),
      name: boss.name,
      kind: 'boss',
      sprite: boss.id,
      hp,
      maxHp: hp,
      atk,
      countdown: boss.countdown,
      maxCountdown: boss.countdown,
      intent: boss.intent,
      isBoss: true,
      bossId: boss.id,
      bossHitHero: false,
    };
  }

  // Room 2 occasionally spawns a Treasure Chest encounter
  if (room === 2 && rng() < 0.25) {
    const hp = 12 + floor * 3;
    return {
      id: nextId('chest_foe'),
      name: 'Locked Vault Chest',
      kind: 'chest',
      sprite: 'chest',
      hp,
      maxHp: hp,
      atk: 0,
      countdown: 4,
      maxCountdown: 4,
      intent: 'Locks Down Soon',
      isBoss: false,
    };
  }

  const pick = MONSTER_POOL[Math.floor(rng() * MONSTER_POOL.length) % MONSTER_POOL.length];
  const hp = pick.baseHp + (floor - 1) * 5;
  const atk = pick.baseAtk + Math.floor((floor - 1) * 1.1);
  return {
    id: nextId('foe'),
    name: pick.name,
    kind: 'monster',
    sprite: pick.sprite,
    hp,
    maxHp: hp,
    atk,
    countdown: pick.countdown,
    maxCountdown: pick.countdown,
    intent: pick.intent,
    isBoss: false,
  };
}

export function createNewRun(
  save: SaveData,
  options?: { isDaily?: boolean; dateKey?: string; rng?: () => number }
): RunState {
  const isDaily = Boolean(options?.isDaily);
  const dailyDateKey = isDaily ? options?.dateKey ?? null : null;
  const dailyModifier = isDaily && dailyDateKey ? getDailyModifier(dailyDateKey) : null;
  const rng = options?.rng ?? (dailyDateKey ? createDailyRng(dailyDateKey, 'run') : Math.random);
  const hero = computeHeroStats(save);

  const skills: Record<SkillId, SkillState> = {
    fireball: { id: 'fireball', name: SKILL_DEFS.fireball.name, mana: 0, maxMana: SKILL_DEFS.fireball.maxMana, ready: false },
    frost: { id: 'frost', name: SKILL_DEFS.frost.name, mana: 0, maxMana: SKILL_DEFS.frost.maxMana, ready: false },
    lightning: { id: 'lightning', name: SKILL_DEFS.lightning.name, mana: 0, maxMana: SKILL_DEFS.lightning.maxMana, ready: false },
  };

  return {
    phase: 'playing',
    isDaily,
    dailyDateKey,
    dailyModifier,
    floor: 1,
    room: 1,
    roomsPerFloor: ROOMS_PER_FLOOR,
    turn: 1,
    score: 0,
    gold: 0,
    hp: hero.maxHp,
    maxHp: hero.maxHp,
    shield: Math.min(hero.maxShield, 4),
    maxShield: hero.maxShield,
    basePower: hero.power,
    feverStreak: 0,
    feverTargetStreak: hero.feverTargetStreak,
    feverMinChain: hero.feverMinChain,
    feverTurnsLeft: 0,
    freezeTurnsLeft: 0,
    board: createInitialBoard(1, dailyModifier, rng),
    enemy: spawnEnemyForRoom(1, 1, rng),
    pendingTwinBoss: false,
    skills,
    pendingLoot: null,
    pops: [],
    hitstopMs: 0,
    shakeLevel: 0,
    heroAction: 'idle',
    enemyAction: 'idle',
    lastSfxEvents: [],
    stats: {
      damageDealt: 0,
      skullsCleaved: 0,
      bossesSlain: 0,
      chestsOpened: 0,
      skillsCast: 0,
      longestChain: 0,
      goldEarned: 0,
      feverIgnitions: 0,
      zeroHitBosses: 0,
    },
    newlyUnlocked: [],
  };
}

export function previewChainEffect(state: RunState, path: GridPos[]): ChainPreview {
  const valid = isChainExecutable(state.board, path);
  const length = path.length;
  const family = getChainFamily(state.board, path);
  const hasCharged = path.some((p) => state.board[p.row]?.[p.col]?.charged);
  const willCreateRelic = length >= CHARGED_RELIC_THRESHOLD;

  if (!valid || !family) {
    return {
      valid: false,
      length,
      family,
      hasCharged,
      summary: length > 0 ? `Link ${length} tiles` : '',
      willCreateRelic: false,
    };
  }

  const mult = (hasCharged ? 2 : 1) * (state.feverTurnsLeft > 0 ? 1.5 : 1);
  const tiles = path.map((p) => state.board[p.row][p.col]);
  const swordCount = tiles.filter((t) => t.kind === 'sword').length;
  const skullCount = tiles.filter((t) => t.kind === 'skull').length;

  let summary = '';
  if (family === 'sword' || family === 'skull' || swordCount > 0 || skullCount > 0) {
    const dmg = Math.round((state.basePower + swordCount * 3 + skullCount * 2 + length) * mult);
    summary = skullCount > 0 ? `Cleave ${dmg}` : `Strike ${dmg}`;
  } else if (family === 'shield') {
    summary = `Shield +${Math.round(length * 3 * mult)}`;
  } else if (family === 'potion') {
    summary = `Heal +${Math.round(length * 3 * mult)}`;
  } else if (family === 'coin') {
    const goldMult = (hasCharged ? 2 : 1) * (state.feverTurnsLeft > 0 ? 2 : 1);
    summary = `Gold +${length * 3 * goldMult}`;
  } else if (family === 'chest') {
    summary = 'Open Loot Chest';
  } else {
    summary = `${SKILL_DEFS[family === 'fire' ? 'fireball' : family === 'frost' ? 'frost' : 'lightning'].name} +${Math.round(length * (hasCharged ? 2 : 1))}`;
  }

  if (hasCharged) summary += ' (Relic x2)';
  else if (willCreateRelic) summary += ' + Relic!';

  return {
    valid: true,
    length,
    family,
    hasCharged,
    summary,
    willCreateRelic,
  };
}

function applyDamageToHero(state: RunState, rawDamage: number): { hpLost: number; blocked: number } {
  if (rawDamage <= 0) return { hpLost: 0, blocked: 0 };
  const blocked = Math.min(state.shield, rawDamage);
  state.shield -= blocked;
  const overflow = rawDamage - blocked;
  if (overflow > 0) {
    state.hp = Math.max(0, state.hp - overflow);
    if (state.enemy.isBoss) {
      state.enemy.bossHitHero = true;
    }
  }
  return { hpLost: overflow, blocked };
}

function applyGravityAndRefill(
  board: Board,
  clearedMask: boolean[][],
  floor: number,
  modifier: DailyModifier | null,
  rng: () => number,
  chargedSpawn?: GridPos
): Board {
  const next: Board = Array.from({ length: GRID_SIZE }, () => []);

  for (let c = 0; c < GRID_SIZE; c++) {
    const survivors: Tile[] = [];
    for (let r = GRID_SIZE - 1; r >= 0; r--) {
      if (chargedSpawn && chargedSpawn.row === r && chargedSpawn.col === c) {
        const prev = board[r][c];
        const relicTile = spawnTile(r, c, floor, modifier, rng, prev.kind === 'skull' ? 'sword' : prev.kind);
        relicTile.charged = true;
        survivors.push(relicTile);
      } else if (!clearedMask[r][c]) {
        survivors.push({ ...board[r][c] });
      }
    }

    let writeRow = GRID_SIZE - 1;
    for (const tile of survivors) {
      tile.row = writeRow;
      tile.col = c;
      next[writeRow][c] = tile;
      writeRow -= 1;
    }

    while (writeRow >= 0) {
      next[writeRow][c] = spawnTile(writeRow, c, floor, modifier, rng);
      writeRow -= 1;
    }
  }

  return ensurePlayableBoard(next, floor, modifier, rng);
}

function crackAdjacentIce(board: Board, clearedMask: boolean[][]): number {
  let cracked = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!clearedMask[r][c]) continue;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        const neighbor = board[nr]?.[nc];
        if (neighbor?.hazard?.kind === 'ice') {
          neighbor.hazard = undefined;
          cracked += 1;
        }
      }
    }
  }
  return cracked;
}

function placeRandomHazard(board: Board, kind: HazardKind, rng: () => number): void {
  const candidates: Tile[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const tile = board[r][c];
      if (!tile.hazard && !tile.charged && tile.kind !== 'chest') {
        candidates.push(tile);
      }
    }
  }
  if (candidates.length === 0) return;
  const pick = candidates[Math.floor(rng() * candidates.length) % candidates.length];
  pick.hazard = kind === 'bomb' ? { kind: 'bomb', turnsLeft: 3 } : { kind };
}

function addMana(state: RunState, tileKind: TileKind, amount: number): void {
  const map: Partial<Record<TileKind, SkillId>> = {
    fire: 'fireball',
    frost: 'frost',
    shock: 'lightning',
  };
  const skillId = map[tileKind];
  if (!skillId) return;
  const skill = state.skills[skillId];
  skill.mana = Math.min(skill.maxMana, skill.mana + amount);
  skill.ready = skill.mana >= skill.maxMana;
}

export function rollLootItem(
  floor: number,
  save: SaveData,
  rng: () => number = Math.random,
  forcedSlot?: GearSlot
): GearItem {
  const slots: GearSlot[] = ['weapon', 'shield', 'ring', 'charm'];
  const slot = forcedSlot ?? slots[Math.floor(rng() * slots.length) % slots.length];
  const hero = computeHeroStats(save);
  const luckRoll = rng() + hero.cartographerLevel * 0.06 + hero.luckyChestCount * 0.05 + floor * 0.025;

  let rarity: Rarity = 'Common';
  if (luckRoll > 1.05) rarity = 'Relic';
  else if (luckRoll > 0.82) rarity = 'Epic';
  else if (luckRoll > 0.52) rarity = 'Rare';

  const tier = rarity === 'Relic' ? 4 : rarity === 'Epic' ? 3 : rarity === 'Rare' ? 2 : 1;
  const scale = tier + Math.floor(floor / 3);

  let power = 0;
  let armor = 0;
  let hearts = 0;

  if (slot === 'weapon') {
    power = 2 + scale * 2;
    if (tier >= 3) hearts = tier;
  } else if (slot === 'shield') {
    armor = 3 + scale * 2;
    hearts = tier;
  } else if (slot === 'ring') {
    power = 1 + scale;
    hearts = 2 + scale;
  } else {
    armor = 1 + scale;
    hearts = 3 + scale;
  }

  const prefixes = GEAR_NAMES[slot].prefixes[rarity];
  const nouns = GEAR_NAMES[slot].nouns;
  const prefix = prefixes[Math.floor(rng() * prefixes.length) % prefixes.length];
  const noun = nouns[Math.floor(rng() * nouns.length) % nouns.length];

  const pool = [...GEAR_PERK_POOL[slot]];
  const perks: GearPerkTag[] = [];
  const perkCount = rarity === 'Common' ? 1 : 2;
  for (let i = 0; i < perkCount && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length) % pool.length;
    perks.push(pool.splice(idx, 1)[0]);
  }

  return {
    id: nextId('gear'),
    name: `${prefix} ${noun}`,
    slot,
    rarity,
    power,
    armor,
    hearts,
    perks,
  };
}

export function compareGear(candidate: GearItem, equipped: GearItem): GearDeltaItem[] {
  return [
    { stat: 'Power', diff: candidate.power - equipped.power },
    { stat: 'Armor', diff: candidate.armor - equipped.armor },
    { stat: 'Hearts', diff: candidate.hearts - equipped.hearts },
  ];
}

export function evaluateAchievements(state: RunState, save: SaveData): AchievementId[] {
  const unlocked = new Set<AchievementId>(save.unlockedAchievements);
  const newly: AchievementId[] = [];

  const grant = (id: AchievementId, condition: boolean) => {
    if (condition && !unlocked.has(id)) {
      unlocked.add(id);
      newly.push(id);
    }
  };

  grant('first_chain_6', state.stats.longestChain >= 6);
  grant('boss_slayer', save.totalBossesSlain + state.stats.bossesSlain >= 1);
  grant('relic_fever', state.stats.feverIgnitions >= 1);
  grant('daily_hero', state.isDaily && state.floor >= 5);
  grant('chest_hunter', save.totalChestsOpened + state.stats.chestsOpened >= 5);
  grant('floor_10', Math.max(save.bestFloor, state.floor) >= 10);
  grant('gold_hoarder', save.gold + state.gold >= 300);
  grant('zero_hit_boss', state.stats.zeroHitBosses >= 1);
  grant('skull_cleaver', state.stats.skullsCleaved >= 25);
  grant('relic_gear', Object.values(save.equipped).some((g) => g.rarity === 'Relic'));
  grant('skill_master', state.stats.skillsCast >= 6);
  grant('camp_builder', Object.values(save.upgrades).some((lvl) => lvl >= 3));

  return newly;
}

function handleEnemyDefeat(
  state: RunState,
  save: SaveData,
  rng: () => number,
  sfx: string[],
  pops: FloatingPop[]
): void {
  const defeated = state.enemy;
  if (defeated.kind === 'chest') {
    state.stats.chestsOpened += 1;
    if (!state.pendingLoot) {
      state.pendingLoot = rollLootItem(state.floor, save, rng);
    }
    state.phase = 'loot';
    sfx.push('chest');
  } else if (defeated.isBoss) {
    state.stats.bossesSlain += 1;
    if (!defeated.bossHitHero) {
      state.stats.zeroHitBosses += 1;
    }
    state.gold += 30 + state.floor * 3;
    state.stats.goldEarned += 30 + state.floor * 3;
    state.score += 250 + state.floor * 40;
    if (!state.pendingLoot) {
      state.pendingLoot = rollLootItem(state.floor + 2, save, rng);
    }
    state.phase = 'loot';
    sfx.push('victory');
    pops.push({ id: nextId('pop'), text: 'BOSS SLAIN!', tone: 'fever', area: 'strip' });

    if (state.dailyModifier?.id === 'twin_bosses' && !state.pendingTwinBoss) {
      state.pendingTwinBoss = true;
      state.enemy = spawnEnemyForRoom(state.floor, state.room, rng, true);
      return;
    }
    state.pendingTwinBoss = false;
  } else {
    state.gold += 8 + state.floor;
    state.stats.goldEarned += 8 + state.floor;
    state.score += 65 + state.floor * 15;
  }

  // Advance room/floor
  if (state.room < state.roomsPerFloor) {
    state.room += 1;
  } else {
    state.floor += 1;
    state.room = 1;
    const floorHeal = 4;
    state.hp = Math.min(state.maxHp, state.hp + floorHeal);
    pops.push({ id: nextId('pop'), text: `Floor ${state.floor}`, tone: 'heal', area: 'strip' });
    if (state.dailyModifier?.id === 'relic_surge') {
      const rr = Math.floor(rng() * GRID_SIZE);
      const cc = Math.floor(rng() * GRID_SIZE);
      state.board[rr][cc].charged = true;
    }
  }

  state.enemy = spawnEnemyForRoom(state.floor, state.room, rng);
}

function runEndOfTurnTicks(
  state: RunState,
  rng: () => number,
  sfx: string[],
  pops: FloatingPop[]
): void {
  const frozen = state.freezeTurnsLeft > 0;
  let totalDamage = 0;

  // Board skull & hazard ticks
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const tile = state.board[r][c];
      if (!frozen && tile.kind === 'skull' && typeof tile.countdown === 'number') {
        tile.countdown -= 1;
        if (tile.countdown <= 0) {
          const atk = tile.atk ?? 3;
          totalDamage += atk;
          tile.countdown = 3;
          pops.push({
            id: nextId('pop'),
            text: `-${atk}`,
            tone: 'hazard',
            row: r,
            col: c,
            area: 'board',
          });
        }
      }

      if (tile.hazard?.kind === 'bomb' && typeof tile.hazard.turnsLeft === 'number') {
        tile.hazard.turnsLeft -= 1;
        if (tile.hazard.turnsLeft <= 0) {
          const bombDmg = 5 + Math.floor(state.floor * 0.5);
          totalDamage += bombDmg;
          tile.hazard = undefined;
          sfx.push('hazard');
          pops.push({
            id: nextId('pop'),
            text: `BOOM -${bombDmg}`,
            tone: 'hazard',
            row: r,
            col: c,
            area: 'board',
          });
        }
      } else if (tile.hazard?.kind === 'venom') {
        totalDamage += 1;
      }
    }
  }

  // Top enemy tick
  if (!frozen) {
    state.enemy.countdown -= 1;
    if (state.enemy.countdown <= 0) {
      if (state.enemy.kind === 'chest') {
        // Chest escapes if not opened in time
        pops.push({ id: nextId('pop'), text: 'ESCAPED!', tone: 'hazard', area: 'strip' });
        if (state.room < state.roomsPerFloor) {
          state.room += 1;
        } else {
          state.floor += 1;
          state.room = 1;
        }
        state.enemy = spawnEnemyForRoom(state.floor, state.room, rng);
      } else {
        totalDamage += state.enemy.atk;
        state.enemy.countdown = state.enemy.maxCountdown;
        if (state.enemy.isBoss && state.enemy.bossId) {
          const def = BOSS_DEFINITIONS.find((b) => b.id === state.enemy.bossId);
          if (def) {
            placeRandomHazard(state.board, def.hazard, rng);
            if (def.id === 'lich_king') {
              placeRandomHazard(state.board, 'ice', rng);
            }
          }
          sfx.push('boss_slam');
          state.shakeLevel = 2;
        }
      }
    }
  } else {
    state.freezeTurnsLeft -= 1;
  }

  if (totalDamage > 0) {
    const res = applyDamageToHero(state, totalDamage);
    state.heroAction = 'hurt';
    if (res.hpLost > 0) {
      pops.push({ id: nextId('pop'), text: `-${res.hpLost} HP`, tone: 'hazard', area: 'strip' });
    } else if (res.blocked > 0) {
      pops.push({ id: nextId('pop'), text: 'BLOCKED', tone: 'shield', area: 'strip' });
      sfx.push('shield');
    }
  }

  if (state.hp <= 0) {
    state.hp = 0;
    state.phase = 'gameover';
    sfx.push('defeat');
  }
}

export function resolveChain(
  prevState: RunState,
  path: GridPos[],
  save: SaveData,
  rng: () => number = Math.random
): RunState {
  if (prevState.phase !== 'playing' || !isChainExecutable(prevState.board, path)) {
    return prevState;
  }

  const state: RunState = structuredClone(prevState);
  const hero = computeHeroStats(save);
  const sfx: string[] = [];
  const pops: FloatingPop[] = [];

  const tiles = path.map((p) => state.board[p.row][p.col]);
  const hasCharged = tiles.some((t) => t.charged);
  const inFever = state.feverTurnsLeft > 0;
  const relicMult = hasCharged ? 2 : 1;
  const feverDmgMult = inFever ? 1.5 + hero.feverBoostCount * 0.25 : 1;
  const goldMult = (inFever ? 2 : 1) * (state.dailyModifier?.id === 'treasure_rush' ? 2 : 1) * relicMult;

  state.stats.longestChain = Math.max(state.stats.longestChain, path.length);
  state.hitstopMs = hasCharged ? 95 : path.length >= CHARGED_RELIC_THRESHOLD ? 75 : 0;
  state.shakeLevel = hasCharged ? 2 : path.length >= 5 ? 1 : 0;
  state.heroAction = 'idle';
  state.enemyAction = 'idle';

  const clearedMask = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
  let swordCount = 0;
  let skullCount = 0;
  let shieldCount = 0;
  let potionCount = 0;
  let coinCount = 0;
  let chestCount = 0;
  let disarmedHazards = 0;

  for (const pos of path) {
    const tile = state.board[pos.row][pos.col];
    if (tile.hazard?.kind === 'bomb' || tile.hazard?.kind === 'venom') {
      disarmedHazards += 1;
      tile.hazard = undefined;
    }

    if (tile.kind === 'sword') swordCount += 1;
    else if (tile.kind === 'skull') skullCount += 1;
    else if (tile.kind === 'shield') shieldCount += 1;
    else if (tile.kind === 'potion') potionCount += 1;
    else if (tile.kind === 'coin') coinCount += 1;
    else if (tile.kind === 'chest') chestCount += 1;
    else if (tile.kind === 'fire' || tile.kind === 'frost' || tile.kind === 'shock') {
      addMana(state, tile.kind, relicMult + hero.manaBonus);
    }

    clearedMask[pos.row][pos.col] = true;
  }

  // Combat resolution (Sword & Skull linking)
  if (swordCount > 0 || skullCount > 0) {
    const rawAttack = Math.round(
      (state.basePower + swordCount * 3 + skullCount * 2 + path.length) * relicMult * feverDmgMult
    );
    let cleaved = 0;
    let remainingCleave = rawAttack;

    for (const pos of path) {
      const tile = state.board[pos.row][pos.col];
      if (tile.kind === 'skull') {
        const hp = tile.hp ?? 6;
        if (remainingCleave >= hp || swordCount > 0) {
          remainingCleave = Math.max(0, remainingCleave - Math.floor(hp * 0.4));
          cleaved += 1;
        } else {
          tile.hp = hp - Math.max(3, Math.floor(rawAttack / Math.max(1, skullCount)));
          if (tile.hp > 0) {
            clearedMask[pos.row][pos.col] = false;
          } else {
            cleaved += 1;
          }
        }
      }
    }

    state.stats.skullsCleaved += cleaved;
    const foeDmg = Math.max(2, rawAttack);
    state.enemy.hp = Math.max(0, state.enemy.hp - foeDmg);
    state.stats.damageDealt += foeDmg;
    state.score += foeDmg * 4;
    state.heroAction = 'slash';
    state.enemyAction = 'hit';

    sfx.push(hasCharged || path.length >= 5 ? 'slash_heavy' : 'slash');
    if (cleaved > 0) sfx.push('skull');

    pops.push({
      id: nextId('pop'),
      text: `-${foeDmg}`,
      tone: 'damage',
      area: 'strip',
    });
  }

  if (shieldCount > 0) {
    const gain = Math.round(shieldCount * 3 * relicMult);
    state.shield = Math.min(state.maxShield, state.shield + gain);
    sfx.push('shield');
    pops.push({ id: nextId('pop'), text: `+${gain} Shield`, tone: 'shield', area: 'strip' });
  }

  if (potionCount > 0) {
    const heal = Math.round(potionCount * 3 * relicMult);
    state.hp = Math.min(state.maxHp, state.hp + heal);
    sfx.push('potion');
    pops.push({ id: nextId('pop'), text: `+${heal} HP`, tone: 'heal', area: 'strip' });
  }

  if (coinCount > 0 || disarmedHazards > 0) {
    const disarmBonus =
      disarmedHazards * (state.dailyModifier?.id === 'bomb_gauntlet' ? 8 : 3);
    const goldGain = (coinCount * 3 + (coinCount > 0 ? hero.goldBonus : 0)) * goldMult + disarmBonus;
    state.gold += goldGain;
    state.stats.goldEarned += goldGain;
    state.score += goldGain * 3;
    sfx.push('coin');
    const last = path[path.length - 1];
    pops.push({
      id: nextId('pop'),
      text: `+${goldGain}g`,
      tone: 'gold',
      row: last.row,
      col: last.col,
      area: 'board',
    });
  }

  if (chestCount > 0) {
    state.stats.chestsOpened += 1;
    state.pendingLoot = rollLootItem(state.floor, save, rng);
    state.phase = 'loot';
    sfx.push('chest');
  }

  if (hasCharged) {
    sfx.push('relic');
  }

  // Crack ice adjacent to cleared tiles
  crackAdjacentIce(state.board, clearedMask);

  // Create Charged Relic on 6+ chain
  const lastPos = path[path.length - 1];
  const chargedSpawn = path.length >= CHARGED_RELIC_THRESHOLD ? lastPos : undefined;
  if (chargedSpawn) {
    pops.push({
      id: nextId('pop'),
      text: 'RELIC!',
      tone: 'fever',
      row: chargedSpawn.row,
      col: chargedSpawn.col,
      area: 'board',
    });
  }

  state.board = applyGravityAndRefill(
    state.board,
    clearedMask,
    state.floor,
    state.dailyModifier,
    rng,
    chargedSpawn
  );

  // Update Fever Mode
  if (state.feverTurnsLeft > 0) {
    state.feverTurnsLeft -= 1;
  } else if (path.length >= state.feverMinChain) {
    state.feverStreak += 1;
    if (state.feverStreak >= state.feverTargetStreak) {
      state.feverStreak = 0;
      state.feverTurnsLeft = hero.feverDuration;
      state.stats.feverIgnitions += 1;
      sfx.push('fever');
      pops.push({ id: nextId('pop'), text: 'FEVER MODE!', tone: 'fever', area: 'strip' });
    }
  } else {
    state.feverStreak = 0;
  }

  // Check enemy defeat before enemy ticks
  if (state.enemy.hp <= 0) {
    handleEnemyDefeat(state, save, rng, sfx, pops);
  } else if (state.phase !== 'loot') {
    runEndOfTurnTicks(state, rng, sfx, pops);
  }

  state.turn += 1;
  state.pops = pops.slice(0, 6);
  state.lastSfxEvents = sfx;
  state.newlyUnlocked = evaluateAchievements(state, save);
  return state;
}

export function castSkill(
  prevState: RunState,
  skillId: SkillId,
  save: SaveData,
  rng: () => number = Math.random
): RunState {
  if (prevState.phase !== 'playing') return prevState;
  const skill = prevState.skills[skillId];
  if (!skill || !skill.ready) return prevState;

  // Zero-turn cost: does NOT tick enemy, skull, boss, or bomb countdowns
  const state: RunState = structuredClone(prevState);
  state.skills[skillId].mana = 0;
  state.skills[skillId].ready = false;
  state.stats.skillsCast += 1;

  const sfx: string[] = [`skill_${skillId}`];
  const pops: FloatingPop[] = [];
  state.heroAction = 'slash';
  state.enemyAction = 'hit';

  if (skillId === 'fireball') {
    // Find best 3x3 center with most skulls/hazards
    let bestR = 2;
    let bestC = 2;
    let bestScore = -1;
    for (let r = 1; r <= GRID_SIZE - 2; r++) {
      for (let c = 1; c <= GRID_SIZE - 2; c++) {
        let local = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const t = state.board[r + dr][c + dc];
            if (t.kind === 'skull') local += 3;
            if (t.hazard) local += 4;
          }
        }
        if (local > bestScore) {
          bestScore = local;
          bestR = r;
          bestC = c;
        }
      }
    }

    const clearedMask = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
    let skullsHit = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = bestR + dr;
        const cc = bestC + dc;
        const t = state.board[rr][cc];
        if (t.kind === 'skull') skullsHit += 1;
        t.hazard = undefined;
        clearedMask[rr][cc] = true;
      }
    }

    const dmg = state.basePower * 2 + 8 + skullsHit * 3;
    state.enemy.hp = Math.max(0, state.enemy.hp - dmg);
    state.stats.skullsCleaved += skullsHit;
    state.stats.damageDealt += dmg;
    state.score += dmg * 4;
    state.shakeLevel = 2;
    state.hitstopMs = 85;
    state.board = applyGravityAndRefill(state.board, clearedMask, state.floor, state.dailyModifier, rng);
    pops.push({ id: nextId('pop'), text: `FIREBALL -${dmg}`, tone: 'damage', area: 'strip' });
  } else if (skillId === 'frost') {
    state.freezeTurnsLeft = Math.max(state.freezeTurnsLeft, 2);
    let shattered = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (state.board[r][c].hazard?.kind === 'ice') {
          state.board[r][c].hazard = undefined;
          shattered += 1;
        }
      }
    }
    const dmg = state.basePower + 4 + shattered * 2;
    state.enemy.hp = Math.max(0, state.enemy.hp - dmg);
    state.stats.damageDealt += dmg;
    state.score += dmg * 3;
    state.shakeLevel = 1;
    state.hitstopMs = 0;
    pops.push({ id: nextId('pop'), text: 'FROZEN 2 TURNS', tone: 'shield', area: 'strip' });
  } else {
    // Chain Lightning: zap up to 4 skulls + damage top enemy
    const skulls: Tile[] = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (state.board[r][c].kind === 'skull') skulls.push(state.board[r][c]);
      }
    }
    skulls.sort((a, b) => (a.countdown ?? 9) - (b.countdown ?? 9));
    const targets = skulls.slice(0, 4);
    const clearedMask = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
    for (const t of targets) {
      t.hazard = undefined;
      clearedMask[t.row][t.col] = true;
    }
    if (targets.length > 0) {
      crackAdjacentIce(state.board, clearedMask);
      state.board = applyGravityAndRefill(state.board, clearedMask, state.floor, state.dailyModifier, rng);
    }
    const dmg = state.basePower * 2 + 6 + targets.length * 4;
    state.enemy.hp = Math.max(0, state.enemy.hp - dmg);
    state.stats.skullsCleaved += targets.length;
    state.stats.damageDealt += dmg;
    state.score += dmg * 4;
    state.shakeLevel = 2;
    state.hitstopMs = 75;
    pops.push({ id: nextId('pop'), text: `BOLT -${dmg}`, tone: 'fever', area: 'strip' });
  }

  if (state.enemy.hp <= 0) {
    handleEnemyDefeat(state, save, rng, sfx, pops);
  }

  state.pops = pops.slice(0, 6);
  state.lastSfxEvents = sfx;
  state.newlyUnlocked = evaluateAchievements(state, save);
  return state;
}

export function applyLootChoice(
  prevState: RunState,
  prevSave: SaveData,
  action: 'equip' | 'scrap'
): { state: RunState; save: SaveData } {
  const loot = prevState.pendingLoot;
  if (!loot) return { state: prevState, save: prevSave };

  const state: RunState = structuredClone(prevState);
  const save: SaveData = structuredClone(prevSave);

  state.hitstopMs = 0;
  state.shakeLevel = 0;
  state.heroAction = 'idle';
  state.enemyAction = 'idle';

  if (action === 'equip') {
    save.equipped[loot.slot] = loot;
    const hero = computeHeroStats(save);
    const hpDiff = Math.max(0, hero.maxHp - state.maxHp);
    state.maxHp = hero.maxHp;
    state.hp = Math.min(state.maxHp, state.hp + hpDiff);
    state.maxShield = hero.maxShield;
    state.basePower = hero.power;
    state.feverTargetStreak = hero.feverTargetStreak;
    state.feverMinChain = hero.feverMinChain;
    state.pops = [{ id: nextId('pop'), text: `Equipped ${loot.name}`, tone: 'fever', area: 'strip' }];
    state.lastSfxEvents = ['shield'];
  } else {
    const scrapMap: Record<Rarity, number> = {
      Common: 12,
      Rare: 24,
      Epic: 42,
      Relic: 70,
    };
    const gain = scrapMap[loot.rarity];
    state.gold += gain;
    state.stats.goldEarned += gain;
    state.pops = [{ id: nextId('pop'), text: `+${gain}g Scrap`, tone: 'gold', area: 'strip' }];
    state.lastSfxEvents = ['coin'];
  }

  state.pendingLoot = null;
  state.phase = state.hp <= 0 ? 'gameover' : 'playing';
  state.newlyUnlocked = evaluateAchievements(state, save);
  return { state, save };
}

export function purchaseCampUpgrade(
  prevSave: SaveData,
  upgradeId: CampUpgradeId
): { save: SaveData; purchased: boolean } {
  const def = CAMP_UPGRADE_DEFS.find((d) => d.id === upgradeId);
  if (!def) return { save: prevSave, purchased: false };
  const currentLevel = prevSave.upgrades[upgradeId];
  if (currentLevel >= MAX_UPGRADE_LEVEL) return { save: prevSave, purchased: false };

  const cost = def.costs[currentLevel];
  if (prevSave.gold < cost) return { save: prevSave, purchased: false };

  const save: SaveData = structuredClone(prevSave);
  save.gold -= cost;
  save.upgrades[upgradeId] = currentLevel + 1;
  if (save.upgrades[upgradeId] >= 3 && !save.unlockedAchievements.includes('camp_builder')) {
    save.unlockedAchievements.push('camp_builder');
  }
  return { save, purchased: true };
}

export function finalizeRunToSave(state: RunState, prevSave: SaveData): SaveData {
  const save: SaveData = structuredClone(prevSave);
  save.gold += state.gold;
  save.bestFloor = Math.max(save.bestFloor, state.floor);
  save.bestScore = Math.max(save.bestScore, state.score);
  save.totalRuns += 1;
  save.totalBossesSlain += state.stats.bossesSlain;
  save.totalChestsOpened += state.stats.chestsOpened;

  if (state.isDaily && state.dailyDateKey) {
    const prevDaily = save.dailyBestByDate[state.dailyDateKey];
    save.dailyBestByDate[state.dailyDateKey] = {
      bestFloor: Math.max(prevDaily?.bestFloor ?? 1, state.floor),
      bestScore: Math.max(prevDaily?.bestScore ?? 0, state.score),
      clearedBoss: Boolean(prevDaily?.clearedBoss || state.stats.bossesSlain > 0),
    };
  }

  const unlocked = new Set<AchievementId>(save.unlockedAchievements);
  for (const id of evaluateAchievements(state, save)) {
    unlocked.add(id);
  }
  save.unlockedAchievements = Array.from(unlocked);
  return save;
}

export function toHudSnapshot(state: RunState): HudSnapshot {
  return {
    floor: state.floor,
    room: state.room,
    roomsPerFloor: state.roomsPerFloor,
    hp: state.hp,
    maxHp: state.maxHp,
    shield: state.shield,
    maxShield: state.maxShield,
    power: state.basePower,
    gold: state.gold,
    score: state.score,
    feverStreak: state.feverStreak,
    feverTargetStreak: state.feverTargetStreak,
    feverTurnsLeft: state.feverTurnsLeft,
    freezeTurnsLeft: state.freezeTurnsLeft,
    isDaily: state.isDaily,
    dailyModifierName: state.dailyModifier?.name ?? null,
    enemyName: state.enemy.name,
    enemyHp: state.enemy.hp,
    enemyMaxHp: state.enemy.maxHp,
    enemyCountdown: state.enemy.countdown,
    enemyIsBoss: state.enemy.isBoss,
  };
}
