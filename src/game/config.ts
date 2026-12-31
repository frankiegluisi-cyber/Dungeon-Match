import type {
  Achievement,
  BossDefinition,
  CampUpgradeDef,
  EquippedGear,
  GearPerkTag,
  GearSlot,
  Rarity,
  SkillId,
  TileKind,
} from './types';

export const GRID_SIZE = 6;
export const SAVE_KEY = 'relic_match_dungeon_save_v1';
export const MIN_CHAIN_LENGTH = 3;
export const CHARGED_RELIC_THRESHOLD = 6;
export const ROOMS_PER_FLOOR = 3;
export const MAX_UPGRADE_LEVEL = 5;

export interface TileMeta {
  kind: TileKind;
  label: string;
  fill: string;
  fillTop: string;
  fillBottom: string;
  border: string;
  glow: string;
  accent: string;
}

export const TILE_META: Record<TileKind, TileMeta> = {
  sword: {
    kind: 'sword',
    label: 'Sword',
    fill: '#2c1e1b',
    fillTop: '#3e2924',
    fillBottom: '#1c120f',
    border: '#d96b43',
    glow: 'rgba(224, 108, 67, 0.55)',
    accent: '#ff9b6a',
  },
  skull: {
    kind: 'skull',
    label: 'Skull',
    fill: '#2a1619',
    fillTop: '#3e1e23',
    fillBottom: '#1a0c0e',
    border: '#e05252',
    glow: 'rgba(224, 82, 82, 0.55)',
    accent: '#ff8a8a',
  },
  shield: {
    kind: 'shield',
    label: 'Shield',
    fill: '#182432',
    fillTop: '#223449',
    fillBottom: '#0f1721',
    border: '#4fa8e8',
    glow: 'rgba(79, 168, 232, 0.5)',
    accent: '#8ed0ff',
  },
  potion: {
    kind: 'potion',
    label: 'Potion',
    fill: '#162920',
    fillTop: '#1f3b2e',
    fillBottom: '#0d1a14',
    border: '#46c47e',
    glow: 'rgba(70, 196, 126, 0.5)',
    accent: '#7ee6ac',
  },
  coin: {
    kind: 'coin',
    label: 'Gold',
    fill: '#2b2213',
    fillTop: '#3e3019',
    fillBottom: '#1b140a',
    border: '#f4b841',
    glow: 'rgba(244, 184, 65, 0.55)',
    accent: '#ffd97d',
  },
  chest: {
    kind: 'chest',
    label: 'Chest',
    fill: '#2d2014',
    fillTop: '#412e1b',
    fillBottom: '#1c130b',
    border: '#e89c31',
    glow: 'rgba(232, 156, 49, 0.6)',
    accent: '#ffd07b',
  },
  fire: {
    kind: 'fire',
    label: 'Fire',
    fill: '#301a14',
    fillTop: '#45241b',
    fillBottom: '#1d0f0b',
    border: '#ef6c3b',
    glow: 'rgba(239, 108, 59, 0.55)',
    accent: '#ff9f6e',
  },
  frost: {
    kind: 'frost',
    label: 'Frost',
    fill: '#152735',
    fillTop: '#1e394e',
    fillBottom: '#0d1822',
    border: '#56c2f0',
    glow: 'rgba(86, 194, 240, 0.55)',
    accent: '#a2e4ff',
  },
  shock: {
    kind: 'shock',
    label: 'Shock',
    fill: '#2a2413',
    fillTop: '#3d341a',
    fillBottom: '#1a150b',
    border: '#f2c94c',
    glow: 'rgba(242, 201, 76, 0.55)',
    accent: '#ffe985',
  },
};

export const MONSTER_POOL = [
  { name: 'Goblin Raider', sprite: 'goblin' as const, baseHp: 16, baseAtk: 4, countdown: 3, intent: 'Quick Slash' },
  { name: 'Bone Stalker', sprite: 'skeleton' as const, baseHp: 20, baseAtk: 5, countdown: 3, intent: 'Rusted Cleave' },
  { name: 'Cavern Ooze', sprite: 'slime' as const, baseHp: 22, baseAtk: 4, countdown: 4, intent: 'Acid Splash' },
  { name: 'Stone Gargoyle', sprite: 'gargoyle' as const, baseHp: 26, baseAtk: 6, countdown: 4, intent: 'Stone Slam' },
];

export const BOSS_DEFINITIONS: readonly BossDefinition[] = [
  {
    id: 'crypt_warden',
    name: 'Crypt Warden',
    title: 'Keeper of Iron Vaults',
    baseHp: 56,
    baseAtk: 7,
    countdown: 3,
    hazard: 'bomb',
    intent: 'Plants Ticking Bomb',
  },
  {
    id: 'frost_wyrm',
    name: 'Frost Wyrm',
    title: 'Rime of the Deep',
    baseHp: 74,
    baseAtk: 8,
    countdown: 3,
    hazard: 'ice',
    intent: 'Freezes Board Tiles',
  },
  {
    id: 'ember_golem',
    name: 'Ember Golem',
    title: 'Forgeborn Colossus',
    baseHp: 94,
    baseAtk: 10,
    countdown: 3,
    hazard: 'bomb',
    intent: 'Drops Blazing Bombs',
  },
  {
    id: 'lich_king',
    name: 'Lich King',
    title: 'Sovereign of Ash',
    baseHp: 118,
    baseAtk: 11,
    countdown: 3,
    hazard: 'venom',
    intent: 'Curses with Venom & Ice',
  },
];

export const CAMP_UPGRADE_DEFS: readonly CampUpgradeDef[] = [
  {
    id: 'blacksmith',
    name: 'Blacksmith',
    perkTag: 'Stronger Hit',
    description: 'Sharpens blades for +2 Power per level.',
    costs: [40, 90, 170, 290, 460],
  },
  {
    id: 'apothecary',
    name: 'Apothecary',
    perkTag: 'Extra Heart',
    description: 'Brews tonics for +6 Max Hearts per level.',
    costs: [40, 90, 170, 290, 460],
  },
  {
    id: 'cartographer',
    name: 'Cartographer',
    perkTag: 'Better Loot',
    description: 'Charts treasure vaults for higher rarity gear.',
    costs: [50, 110, 200, 340, 520],
  },
  {
    id: 'lantern',
    name: 'Lantern',
    perkTag: 'Easier Fever',
    description: 'Ignites Relic Fever sooner and extends its glow.',
    costs: [50, 110, 200, 340, 520],
  },
];

export const SKILL_DEFS: Record<
  SkillId,
  { id: SkillId; name: string; manaTile: TileKind; maxMana: number; shortEffect: string; keyHint: string }
> = {
  fireball: {
    id: 'fireball',
    name: 'Fireball',
    manaTile: 'fire',
    maxMana: 6,
    shortEffect: 'Blasts a 3x3 area and clears hazards',
    keyHint: '1',
  },
  frost: {
    id: 'frost',
    name: 'Frost Freeze',
    manaTile: 'frost',
    maxMana: 6,
    shortEffect: 'Pauses all countdowns 2 turns and shatters ice',
    keyHint: '2',
  },
  lightning: {
    id: 'lightning',
    name: 'Chain Bolt',
    manaTile: 'shock',
    maxMana: 6,
    shortEffect: 'Zaps up to 4 skulls and shocks the foe',
    keyHint: '3',
  },
};

export const STARTER_GEAR: EquippedGear = {
  weapon: {
    id: 'starter_weapon',
    name: 'Iron Shortsword',
    slot: 'weapon',
    rarity: 'Common',
    power: 2,
    armor: 0,
    hearts: 0,
    perks: ['Stronger Hit'],
  },
  shield: {
    id: 'starter_shield',
    name: 'Oak Buckler',
    slot: 'shield',
    rarity: 'Common',
    power: 0,
    armor: 3,
    hearts: 0,
    perks: ['Bigger Shield'],
  },
  ring: {
    id: 'starter_ring',
    name: 'Copper Band',
    slot: 'ring',
    rarity: 'Common',
    power: 1,
    armor: 0,
    hearts: 2,
    perks: ['More Gold'],
  },
  charm: {
    id: 'starter_charm',
    name: 'Ember Pebble',
    slot: 'charm',
    rarity: 'Common',
    power: 0,
    armor: 1,
    hearts: 2,
    perks: ['Fever Boost'],
  },
};

export const RARITY_STYLE: Record<Rarity, { label: string; border: string; bg: string; text: string }> = {
  Common: {
    label: 'Common',
    border: 'border-[#7c6a58]',
    bg: 'bg-[#2a2119]',
    text: 'text-[#d8c7b0]',
  },
  Rare: {
    label: 'Rare',
    border: 'border-[#4fa8e8]',
    bg: 'bg-[#172838]',
    text: 'text-[#8fd2ff]',
  },
  Epic: {
    label: 'Epic',
    border: 'border-[#e07a3f]',
    bg: 'bg-[#331f14]',
    text: 'text-[#ffb482]',
  },
  Relic: {
    label: 'Relic',
    border: 'border-[#f4b841]',
    bg: 'bg-[#332710]',
    text: 'text-[#ffd97d]',
  },
};

export const GEAR_NAMES: Record<GearSlot, { prefixes: Record<Rarity, string[]>; nouns: string[] }> = {
  weapon: {
    prefixes: {
      Common: ['Iron', 'Bronze', 'Worn'],
      Rare: ['Tempered', 'Runed', 'Gilded'],
      Epic: ['Sunforged', 'Crimson', 'Storm'],
      Relic: ['Relic', 'Sovereign', 'Astral'],
    },
    nouns: ['Blade', 'Cleaver', 'Sabre', 'Edge'],
  },
  shield: {
    prefixes: {
      Common: ['Oak', 'Riveted', 'Sturdy'],
      Rare: ['Bastion', 'Cobalt', 'Ward'],
      Epic: ['Aegis', 'Titan', 'Vanguard'],
      Relic: ['Relic', 'Immortal', 'Crown'],
    },
    nouns: ['Shield', 'Bulwark', 'Guard', 'Pavise'],
  },
  ring: {
    prefixes: {
      Common: ['Copper', 'Stone', 'Traveler'],
      Rare: ['Silver', 'Merchant', 'Spark'],
      Epic: ['Dragon', 'Vault', 'Ember'],
      Relic: ['Relic', 'Kingmaker', 'Solar'],
    },
    nouns: ['Ring', 'Signet', 'Band', 'Loop'],
  },
  charm: {
    prefixes: {
      Common: ['Flint', 'Torch', 'Lucky'],
      Rare: ['Amber', 'Frost', 'Guiding'],
      Epic: ['Phoenix', 'Thunder', 'Mythic'],
      Relic: ['Relic', 'Eternal', 'Radiant'],
    },
    nouns: ['Charm', 'Talisman', 'Idol', 'Lantern'],
  },
};

export const GEAR_PERK_POOL: Record<GearSlot, GearPerkTag[]> = {
  weapon: ['Stronger Hit', 'Fever Boost', 'Faster Skills'],
  shield: ['Bigger Shield', 'Extra Heart', 'Stronger Hit'],
  ring: ['More Gold', 'Lucky Chest', 'Faster Skills'],
  charm: ['Fever Boost', 'Extra Heart', 'More Gold', 'Lucky Chest'],
};

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first_chain_6', name: 'Relic Crafter', description: 'Link a chain of 6 or more tiles.', badge: 'R6' },
  { id: 'boss_slayer', name: 'Boss Slayer', description: 'Defeat any dungeon boss.', badge: 'BS' },
  { id: 'relic_fever', name: 'Relic Fever', description: 'Ignite Relic Fever mode.', badge: 'FV' },
  { id: 'daily_hero', name: 'Daily Hero', description: 'Clear Floor 5 in a Daily Relic Run.', badge: 'DH' },
  { id: 'chest_hunter', name: 'Chest Hunter', description: 'Open 5 treasure chests across runs.', badge: 'CH' },
  { id: 'floor_10', name: 'Deep Delver', description: 'Reach Floor 10 in any run.', badge: 'F10' },
  { id: 'gold_hoarder', name: 'Gold Hoarder', description: 'Hold 300 gold in your vault.', badge: 'GH' },
  { id: 'zero_hit_boss', name: 'Untouched', description: 'Slay a boss without taking HP damage.', badge: '0H' },
  { id: 'skull_cleaver', name: 'Skull Cleaver', description: 'Cleave 25 board skulls in one run.', badge: 'SC' },
  { id: 'relic_gear', name: 'Golden Heirloom', description: 'Equip a Relic rarity piece of gear.', badge: 'RG' },
  { id: 'skill_master', name: 'Arcane Tactician', description: 'Cast 6 active skills in a single run.', badge: 'SM' },
  { id: 'camp_builder', name: 'Camp Architect', description: 'Upgrade any camp station to level 3.', badge: 'CB' },
];
