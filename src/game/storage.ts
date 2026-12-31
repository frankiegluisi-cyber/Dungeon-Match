import { ACHIEVEMENTS, MAX_UPGRADE_LEVEL, SAVE_KEY, STARTER_GEAR } from './config';
import type {
  AchievementId,
  CampUpgrades,
  DailyRecord,
  EquippedGear,
  GearItem,
  GearPerkTag,
  GearSlot,
  Rarity,
  SaveData,
} from './types';

const VALID_RARITIES = new Set<Rarity>(['Common', 'Rare', 'Epic', 'Relic']);
const VALID_PERKS = new Set<GearPerkTag>([
  'Stronger Hit',
  'Extra Heart',
  'Bigger Shield',
  'More Gold',
  'Faster Skills',
  'Fever Boost',
  'Lucky Chest',
]);
const VALID_ACHIEVEMENTS = new Set<AchievementId>(ACHIEVEMENTS.map((a) => a.id));

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function sanitizeGearItem(raw: unknown, slot: GearSlot): GearItem {
  const fallback = { ...STARTER_GEAR[slot], perks: [...STARTER_GEAR[slot].perks] };
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const rarity: Rarity =
    typeof obj.rarity === 'string' && VALID_RARITIES.has(obj.rarity as Rarity)
      ? (obj.rarity as Rarity)
      : fallback.rarity;
  const name =
    typeof obj.name === 'string' && obj.name.trim().length > 0
      ? obj.name.trim().slice(0, 42)
      : fallback.name;
  const id = typeof obj.id === 'string' && obj.id.trim().length > 0 ? obj.id : fallback.id;
  const perksRaw = Array.isArray(obj.perks) ? obj.perks : fallback.perks;
  const perks = perksRaw
    .filter((p): p is GearPerkTag => typeof p === 'string' && VALID_PERKS.has(p as GearPerkTag))
    .slice(0, 2);

  return {
    id,
    name,
    slot,
    rarity,
    power: clampInt(obj.power, 0, 99, fallback.power),
    armor: clampInt(obj.armor, 0, 99, fallback.armor),
    hearts: clampInt(obj.hearts, 0, 99, fallback.hearts),
    perks: perks.length > 0 ? perks : fallback.perks,
  };
}

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    gold: 60,
    bestFloor: 1,
    bestScore: 0,
    totalRuns: 0,
    totalBossesSlain: 0,
    totalChestsOpened: 0,
    muted: false,
    upgrades: {
      blacksmith: 0,
      apothecary: 0,
      cartographer: 0,
      lantern: 0,
    },
    equipped: {
      weapon: { ...STARTER_GEAR.weapon, perks: [...STARTER_GEAR.weapon.perks] },
      shield: { ...STARTER_GEAR.shield, perks: [...STARTER_GEAR.shield.perks] },
      ring: { ...STARTER_GEAR.ring, perks: [...STARTER_GEAR.ring.perks] },
      charm: { ...STARTER_GEAR.charm, perks: [...STARTER_GEAR.charm.perks] },
    },
    unlockedAchievements: [],
    dailyBestByDate: {},
  };
}

export function sanitizeSave(raw: unknown): SaveData {
  const defaults = createDefaultSave();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const rawUpgrades = (obj.upgrades && typeof obj.upgrades === 'object'
    ? obj.upgrades
    : {}) as Record<string, unknown>;
  const upgrades: CampUpgrades = {
    blacksmith: clampInt(rawUpgrades.blacksmith, 0, MAX_UPGRADE_LEVEL, 0),
    apothecary: clampInt(rawUpgrades.apothecary, 0, MAX_UPGRADE_LEVEL, 0),
    cartographer: clampInt(rawUpgrades.cartographer, 0, MAX_UPGRADE_LEVEL, 0),
    lantern: clampInt(rawUpgrades.lantern, 0, MAX_UPGRADE_LEVEL, 0),
  };

  const rawEquipped = (obj.equipped && typeof obj.equipped === 'object'
    ? obj.equipped
    : {}) as Record<string, unknown>;
  const equipped: EquippedGear = {
    weapon: sanitizeGearItem(rawEquipped.weapon, 'weapon'),
    shield: sanitizeGearItem(rawEquipped.shield, 'shield'),
    ring: sanitizeGearItem(rawEquipped.ring, 'ring'),
    charm: sanitizeGearItem(rawEquipped.charm, 'charm'),
  };

  const unlockedSet = new Set<AchievementId>();
  if (Array.isArray(obj.unlockedAchievements)) {
    for (const id of obj.unlockedAchievements) {
      if (typeof id === 'string' && VALID_ACHIEVEMENTS.has(id as AchievementId)) {
        unlockedSet.add(id as AchievementId);
      }
    }
  }

  const dailyBestByDate: Record<string, DailyRecord> = {};
  if (obj.dailyBestByDate && typeof obj.dailyBestByDate === 'object') {
    const entries = Object.entries(obj.dailyBestByDate as Record<string, unknown>).slice(0, 30);
    for (const [dateKey, rec] of entries) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !rec || typeof rec !== 'object') continue;
      const r = rec as Record<string, unknown>;
      dailyBestByDate[dateKey] = {
        bestFloor: clampInt(r.bestFloor, 1, 999, 1),
        bestScore: clampInt(r.bestScore, 0, 9_999_999, 0),
        clearedBoss: Boolean(r.clearedBoss),
      };
    }
  }

  return {
    version: 1,
    gold: clampInt(obj.gold, 0, 9_999_999, defaults.gold),
    bestFloor: clampInt(obj.bestFloor, 1, 999, defaults.bestFloor),
    bestScore: clampInt(obj.bestScore, 0, 9_999_999, defaults.bestScore),
    totalRuns: clampInt(obj.totalRuns, 0, 999_999, defaults.totalRuns),
    totalBossesSlain: clampInt(obj.totalBossesSlain, 0, 999_999, defaults.totalBossesSlain),
    totalChestsOpened: clampInt(obj.totalChestsOpened, 0, 999_999, defaults.totalChestsOpened),
    muted: Boolean(obj.muted),
    upgrades,
    equipped,
    unlockedAchievements: Array.from(unlockedSet),
    dailyBestByDate,
  };
}

export function loadSave(storage?: Pick<Storage, 'getItem'>): SaveData {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!target) return createDefaultSave();
    const rawText = target.getItem(SAVE_KEY);
    if (!rawText) return createDefaultSave();
    return sanitizeSave(JSON.parse(rawText));
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!target) return false;
    const clean = sanitizeSave(save);
    target.setItem(SAVE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}
