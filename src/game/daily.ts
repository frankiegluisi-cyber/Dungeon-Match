import type { DailyModifier } from './types';

export const DAILY_MODIFIERS: readonly DailyModifier[] = [
  {
    id: 'frost_cavern',
    name: 'Frost Cavern',
    subtitle: 'Frozen Tiles & Extra Frost Mana',
    description: 'Boards start with ice-locked tiles, while Frost mana spawns more often.',
  },
  {
    id: 'treasure_rush',
    name: 'Treasure Rush',
    subtitle: 'Double Gold & Extra Chests',
    description: 'Gold coins and treasure chests appear more frequently with richer payouts.',
  },
  {
    id: 'bomb_gauntlet',
    name: 'Bomb Gauntlet',
    subtitle: 'Ticking Bombs & Bonus Disarm Gold',
    description: 'Ticking bombs spawn on the board; disarming them in a chain awards bonus gold.',
  },
  {
    id: 'twin_bosses',
    name: 'Twin Bosses',
    subtitle: 'Double Bosses Every 5th Floor',
    description: 'Two dungeon bosses guard every 5th floor with extra loot rewards.',
  },
  {
    id: 'relic_surge',
    name: 'Relic Surge',
    subtitle: 'Frequent Charged Relic Tiles',
    description: 'Every new floor begins with a glowing Charged Relic already on the board.',
  },
];

export function getTodayDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyModifier(dateKey: string): DailyModifier {
  const seed = hashDateKey(`modifier:${dateKey}`);
  return DAILY_MODIFIERS[seed % DAILY_MODIFIERS.length];
}

export function createDailyRng(dateKey: string, salt = 'board'): () => number {
  return createSeededRng(hashDateKey(`${dateKey}:${salt}`));
}
