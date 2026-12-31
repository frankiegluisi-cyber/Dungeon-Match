export type TileKind =
  | 'sword'
  | 'skull'
  | 'shield'
  | 'potion'
  | 'coin'
  | 'chest'
  | 'fire'
  | 'frost'
  | 'shock';

export type HazardKind = 'ice' | 'bomb' | 'venom';

export interface TileHazard {
  kind: HazardKind;
  turnsLeft?: number;
}

export interface Tile {
  id: string;
  row: number;
  col: number;
  kind: TileKind;
  charged: boolean;
  hp?: number;
  maxHp?: number;
  atk?: number;
  countdown?: number;
  hazard?: TileHazard;
}

export type Board = Tile[][];

export interface GridPos {
  row: number;
  col: number;
}

export type SkillId = 'fireball' | 'frost' | 'lightning';

export interface SkillState {
  id: SkillId;
  name: string;
  mana: number;
  maxMana: number;
  ready: boolean;
}

export type GearSlot = 'weapon' | 'shield' | 'ring' | 'charm';

export type Rarity = 'Common' | 'Rare' | 'Epic' | 'Relic';

export type GearPerkTag =
  | 'Stronger Hit'
  | 'Extra Heart'
  | 'Bigger Shield'
  | 'More Gold'
  | 'Faster Skills'
  | 'Fever Boost'
  | 'Lucky Chest';

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  power: number;
  armor: number;
  hearts: number;
  perks: GearPerkTag[];
}

export interface GearDeltaItem {
  stat: 'Power' | 'Armor' | 'Hearts';
  diff: number;
}

export type EquippedGear = Record<GearSlot, GearItem>;

export type CampUpgradeId = 'blacksmith' | 'apothecary' | 'cartographer' | 'lantern';

export type CampUpgrades = Record<CampUpgradeId, number>;

export interface CampUpgradeDef {
  id: CampUpgradeId;
  name: string;
  perkTag: string;
  description: string;
  costs: readonly number[];
}

export type BossId = 'crypt_warden' | 'frost_wyrm' | 'ember_golem' | 'lich_king';

export type EnemySprite =
  | 'goblin'
  | 'skeleton'
  | 'slime'
  | 'gargoyle'
  | 'chest'
  | BossId;

export interface BossDefinition {
  id: BossId;
  name: string;
  title: string;
  baseHp: number;
  baseAtk: number;
  countdown: number;
  hazard: HazardKind;
  intent: string;
}

export interface Enemy {
  id: string;
  name: string;
  kind: 'monster' | 'boss' | 'chest';
  sprite: EnemySprite;
  hp: number;
  maxHp: number;
  atk: number;
  countdown: number;
  maxCountdown: number;
  intent: string;
  isBoss: boolean;
  bossId?: BossId;
  bossHitHero?: boolean;
}

export type DailyModifierId =
  | 'frost_cavern'
  | 'treasure_rush'
  | 'bomb_gauntlet'
  | 'twin_bosses'
  | 'relic_surge';

export interface DailyModifier {
  id: DailyModifierId;
  name: string;
  subtitle: string;
  description: string;
}

export type AchievementId =
  | 'first_chain_6'
  | 'boss_slayer'
  | 'relic_fever'
  | 'daily_hero'
  | 'chest_hunter'
  | 'floor_10'
  | 'gold_hoarder'
  | 'zero_hit_boss'
  | 'skull_cleaver'
  | 'relic_gear'
  | 'skill_master'
  | 'camp_builder';

export interface Achievement {
  id: AchievementId;
  name: string;
  description: string;
  badge: string;
}

export interface DailyRecord {
  bestFloor: number;
  bestScore: number;
  clearedBoss: boolean;
}

export interface SaveData {
  version: 1;
  gold: number;
  bestFloor: number;
  bestScore: number;
  totalRuns: number;
  totalBossesSlain: number;
  totalChestsOpened: number;
  muted: boolean;
  upgrades: CampUpgrades;
  equipped: EquippedGear;
  unlockedAchievements: AchievementId[];
  dailyBestByDate: Record<string, DailyRecord>;
}

export interface FloatingPop {
  id: string;
  text: string;
  tone: 'damage' | 'gold' | 'heal' | 'shield' | 'fever' | 'hazard';
  row?: number;
  col?: number;
  area?: 'strip' | 'board';
}

export interface RunStats {
  damageDealt: number;
  skullsCleaved: number;
  bossesSlain: number;
  chestsOpened: number;
  skillsCast: number;
  longestChain: number;
  goldEarned: number;
  feverIgnitions: number;
  zeroHitBosses: number;
}

export interface ChainPreview {
  valid: boolean;
  length: number;
  family: TileKind | null;
  hasCharged: boolean;
  summary: string;
  willCreateRelic: boolean;
}

export type RunPhase = 'playing' | 'loot' | 'gameover';

export interface RunState {
  phase: RunPhase;
  isDaily: boolean;
  dailyDateKey: string | null;
  dailyModifier: DailyModifier | null;
  floor: number;
  room: number;
  roomsPerFloor: number;
  turn: number;
  score: number;
  gold: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  basePower: number;
  feverStreak: number;
  feverTargetStreak: number;
  feverMinChain: number;
  feverTurnsLeft: number;
  freezeTurnsLeft: number;
  board: Board;
  enemy: Enemy;
  pendingTwinBoss: boolean;
  skills: Record<SkillId, SkillState>;
  pendingLoot: GearItem | null;
  pops: FloatingPop[];
  hitstopMs: number;
  shakeLevel: 0 | 1 | 2;
  heroAction: 'idle' | 'slash' | 'hurt';
  enemyAction: 'idle' | 'hit';
  lastSfxEvents: string[];
  stats: RunStats;
  newlyUnlocked: AchievementId[];
}

export interface HudSnapshot {
  floor: number;
  room: number;
  roomsPerFloor: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  power: number;
  gold: number;
  score: number;
  feverStreak: number;
  feverTargetStreak: number;
  feverTurnsLeft: number;
  freezeTurnsLeft: number;
  isDaily: boolean;
  dailyModifierName: string | null;
  enemyName: string;
  enemyHp: number;
  enemyMaxHp: number;
  enemyCountdown: number;
  enemyIsBoss: boolean;
}
