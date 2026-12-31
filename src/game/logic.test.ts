import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACHIEVEMENTS,
  CAMP_UPGRADE_DEFS,
  GEAR_NAMES,
  GEAR_PERK_POOL,
  GRID_SIZE,
  SKILL_DEFS,
  STARTER_GEAR,
} from './config.ts';
import { createDailyRng, DAILY_MODIFIERS, getDailyModifier } from './daily.ts';
import {
  applyLootChoice,
  areAdjacent,
  canLinkTile,
  castSkill,
  compareGear,
  createInitialBoard,
  createNewRun,
  extendPath,
  isChainExecutable,
  resolveChain,
  rollLootItem,
} from './logic.ts';
import { createDefaultSave, sanitizeSave } from './storage.ts';
import type { Board, GearItem, Tile, TileKind } from './types.ts';

function makeTile(row: number, col: number, kind: TileKind, extra?: Partial<Tile>): Tile {
  return {
    id: `test_${row}_${col}`,
    row,
    col,
    kind,
    charged: false,
    ...(kind === 'skull' ? { hp: 8, maxHp: 8, atk: 4, countdown: 3 } : {}),
    ...extra,
  };
}

function makeUniformBoard(kind: TileKind = 'coin'): Board {
  const board: Board = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    const row: Tile[] = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      row.push(makeTile(r, c, kind));
    }
    board.push(row);
  }
  return board;
}

test('8-directional adjacency and ice-lock blocking', () => {
  const board = makeUniformBoard('sword');
  board[1][1] = makeTile(1, 1, 'sword', { hazard: { kind: 'ice' } });

  assert.equal(areAdjacent({ row: 0, col: 0 }, { row: 1, col: 1 }), true);
  assert.equal(areAdjacent({ row: 0, col: 0 }, { row: 0, col: 2 }), false);
  assert.equal(areAdjacent({ row: 2, col: 2 }, { row: 2, col: 2 }), false);

  // Ice-locked tile cannot be linked
  assert.equal(canLinkTile(board, [{ row: 0, col: 0 }], { row: 1, col: 1 }), false);
  // Diagonal non-ice tile can be linked
  board[1][1] = makeTile(1, 1, 'skull');
  assert.equal(canLinkTile(board, [{ row: 0, col: 0 }], { row: 1, col: 1 }), true);
});

test('backtrack-to-undo pops previous tile cleanly', () => {
  const board = makeUniformBoard('shield');
  let path = [{ row: 0, col: 0 }];
  path = extendPath(board, path, { row: 0, col: 1 }).path;
  path = extendPath(board, path, { row: 1, col: 2 }).path;
  assert.equal(path.length, 3);

  const back = extendPath(board, path, { row: 0, col: 1 });
  assert.equal(back.action, 'backtrack');
  assert.deepEqual(back.path, [
    { row: 0, col: 0 },
    { row: 0, col: 1 },
  ]);
});

test('sword -> skull -> skull linking, 2-tile combat rule, and damage math', () => {
  const save = createDefaultSave();
  const state = createNewRun(save, { rng: () => 0.42 });
  const board = makeUniformBoard('potion');
  board[0][0] = makeTile(0, 0, 'sword');
  board[0][1] = makeTile(0, 1, 'skull', { hp: 8, maxHp: 8, atk: 3, countdown: 3 });
  board[1][1] = makeTile(1, 1, 'skull', { hp: 8, maxHp: 8, atk: 3, countdown: 3 });
  state.board = board;
  state.enemy.hp = 40;
  state.enemy.maxHp = 40;

  // 2-tile sword->skull is executable, 2-tile potion->potion is not
  assert.equal(isChainExecutable(board, [{ row: 0, col: 0 }, { row: 0, col: 1 }]), true);
  assert.equal(isChainExecutable(board, [{ row: 2, col: 0 }, { row: 2, col: 1 }]), false);

  const next = resolveChain(
    state,
    [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 1, col: 1 },
    ],
    save,
    () => 0.5
  );

  // basePower (4 + 2 starter weapon + 1 Stronger Hit perk + 1 starter ring = 8) + 1*3 + 2*2 + 3 = 18
  assert.equal(next.stats.damageDealt, 18);
  assert.equal(next.enemy.hp, 22);
  assert.equal(next.stats.skullsCleaved, 2);
});

test('6+ chain creates Charged Relic and Charged Relic doubles next chain', () => {
  const save = createDefaultSave();
  const state = createNewRun(save, { rng: () => 0.3 });
  state.board = makeUniformBoard('coin');

  const path6 = [
    { row: 0, col: 0 },
    { row: 0, col: 1 },
    { row: 0, col: 2 },
    { row: 1, col: 2 },
    { row: 1, col: 1 },
    { row: 1, col: 0 },
  ];
  const afterRelic = resolveChain(state, path6, save, () => 0.3);
  assert.equal(afterRelic.board[1][0].charged, true);
  assert.equal(afterRelic.stats.longestChain, 6);

  // Now link 3 tiles including the charged relic at (1,0)
  afterRelic.board[2][0] = makeTile(2, 0, 'coin');
  afterRelic.board[2][1] = makeTile(2, 1, 'coin');
  const goldBefore = afterRelic.gold;
  const afterBoost = resolveChain(
    afterRelic,
    [
      { row: 1, col: 0 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
    ],
    save,
    () => 0.3
  );
  assert.ok(afterBoost.gold - goldBefore >= 20);
  assert.equal(afterBoost.hitstopMs > 0, true);
});

test('active skills have zero turn cost and Fever ignites on consecutive 5+ chains', () => {
  const save = createDefaultSave();
  let state = createNewRun(save, { rng: () => 0.25 });
  state.board = makeUniformBoard('coin');
  state.board[2][2] = makeTile(2, 2, 'skull', { hazard: { kind: 'ice' } });
  state.skills.frost.mana = state.skills.frost.maxMana;
  state.skills.frost.ready = true;
  const countdownBefore = state.enemy.countdown;

  state = castSkill(state, 'frost', save, () => 0.25);
  assert.equal(state.enemy.countdown, countdownBefore);
  assert.equal(state.freezeTurnsLeft, 2);
  assert.equal(state.board[2][2].hazard, undefined);

  // 3 consecutive 5-tile chains ignite Fever Mode
  const chain5 = [
    { row: 0, col: 0 },
    { row: 0, col: 1 },
    { row: 0, col: 2 },
    { row: 0, col: 3 },
    { row: 0, col: 4 },
  ];
  for (let i = 0; i < 3; i++) {
    state.board = makeUniformBoard('coin');
    state = resolveChain(state, chain5, save, () => 0.25);
  }
  assert.ok(state.feverTurnsLeft > 0);
  assert.equal(state.stats.feverIgnitions, 1);
});

test('save sanitization handles corrupt and out-of-range values safely', () => {
  const sanitized = sanitizeSave({
    version: 99,
    gold: -500,
    bestFloor: 'invalid',
    upgrades: { blacksmith: 99, apothecary: -2 },
    equipped: { weapon: { name: '', rarity: 'Mythic', power: 999 } },
    unlockedAchievements: ['first_chain_6', 'fake_badge', 'first_chain_6'],
    dailyBestByDate: { '2026-12-31': { bestFloor: 6, bestScore: 1200, clearedBoss: true }, bad: {} },
  });

  assert.equal(sanitized.version, 1);
  assert.equal(sanitized.gold, 0);
  assert.equal(sanitized.bestFloor, 1);
  assert.equal(sanitized.upgrades.blacksmith, 5);
  assert.equal(sanitized.upgrades.apothecary, 0);
  assert.equal(sanitized.equipped.weapon.name, STARTER_GEAR.weapon.name);
  assert.deepEqual(sanitized.unlockedAchievements, ['first_chain_6']);
  assert.equal(sanitized.dailyBestByDate['2026-12-31']?.bestFloor, 6);
  assert.equal(sanitized.dailyBestByDate['bad'], undefined);
});

test('compareGear computes accurate stat deltas', () => {
  const candidate: GearItem = {
    id: 'c1',
    name: 'Sunforged Blade',
    slot: 'weapon',
    rarity: 'Epic',
    power: 9,
    armor: 1,
    hearts: 3,
    perks: ['Stronger Hit'],
  };
  const deltas = compareGear(candidate, STARTER_GEAR.weapon);
  assert.deepEqual(deltas, [
    { stat: 'Power', diff: 7 },
    { stat: 'Armor', diff: 1 },
    { stat: 'Hearts', diff: 3 },
  ]);
});

test('deterministic daily seeds produce identical modifiers and boards for same date', () => {
  const dateA = '2026-12-31';
  const mod1 = getDailyModifier(dateA);
  const mod2 = getDailyModifier(dateA);
  assert.equal(mod1.id, mod2.id);

  const board1 = createInitialBoard(1, mod1, createDailyRng(dateA, 'board'));
  const board2 = createInitialBoard(1, mod2, createDailyRng(dateA, 'board'));
  assert.deepEqual(
    board1.map((r) => r.map((t) => `${t.kind}:${t.charged}`)),
    board2.map((r) => r.map((t) => `${t.kind}:${t.charged}`))
  );
});

test('zero percent signs in all user-facing config and generated loot', () => {
  const texts: string[] = [];
  for (const u of CAMP_UPGRADE_DEFS) {
    texts.push(u.name, u.perkTag, u.description);
  }
  for (const a of ACHIEVEMENTS) {
    texts.push(a.name, a.description);
  }
  for (const m of DAILY_MODIFIERS) {
    texts.push(m.name, m.subtitle, m.description);
  }
  for (const s of Object.values(SKILL_DEFS)) {
    texts.push(s.name, s.shortEffect);
  }
  for (const perks of Object.values(GEAR_PERK_POOL)) {
    texts.push(...perks);
  }
  const save = createDefaultSave();
  for (let i = 0; i < 20; i++) {
    const item = rollLootItem(i + 1, save, () => (i * 0.13) % 1);
    texts.push(item.name, ...item.perks);
  }

  for (const text of texts) {
    assert.equal(text.includes('%'), false, `Unexpected % in UI copy: ${text}`);
  }
});

test('Ember prefix is capitalized and applyLootChoice equip resets lastSfxEvents', () => {
  assert.equal(GEAR_NAMES.ring.prefixes.Epic.includes('Ember'), true);
  assert.equal(GEAR_NAMES.ring.prefixes.Epic.includes('ember'), false);

  const save = createDefaultSave();
  const state = createNewRun(save, { rng: () => 0.4 });
  state.phase = 'loot';
  state.lastSfxEvents = ['slash_heavy', 'chest'];
  state.pendingLoot = {
    id: 'test_ring',
    name: 'Ember Ring',
    slot: 'ring',
    rarity: 'Epic',
    power: 4,
    armor: 1,
    hearts: 5,
    perks: ['More Gold'],
  };

  const res = applyLootChoice(state, save, 'equip');
  assert.deepEqual(res.state.lastSfxEvents, ['shield']);
  assert.equal(res.state.phase, 'playing');
  assert.equal(res.state.pendingLoot, null);
});

test('chest chain skips end-of-turn ticks and preserves pendingLoot on same-turn enemy defeat', () => {
  const save = createDefaultSave();
  const state = createNewRun(save, { rng: () => 0.5 });
  state.board = makeUniformBoard('chest');
  state.enemy.hp = 10;
  state.enemy.countdown = 1;
  const hpBefore = state.hp;

  const afterChest = resolveChain(
    state,
    [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
    ],
    save,
    () => 0.5
  );
  assert.equal(afterChest.phase, 'loot');
  assert.ok(afterChest.pendingLoot);
  // Enemy countdown should not tick down and deal damage when loot phase triggers
  assert.equal(afterChest.enemy.countdown, 1);
  assert.equal(afterChest.hp, hpBefore);
});

test('castSkill sets heroAction/enemyAction and lightning clears hazards and cracks adjacent ice', () => {
  const save = createDefaultSave();
  let state = createNewRun(save, { rng: () => 0.3 });
  state.board = makeUniformBoard('coin');
  state.board[1][1] = makeTile(1, 1, 'skull', { hazard: { kind: 'bomb', turnsLeft: 1 } });
  state.board[1][2] = makeTile(1, 2, 'coin', { hazard: { kind: 'ice' } });
  state.skills.lightning.mana = state.skills.lightning.maxMana;
  state.skills.lightning.ready = true;
  state.enemy.hp = 100;

  state = castSkill(state, 'lightning', save, () => 0.3);
  assert.equal(state.heroAction, 'slash');
  assert.equal(state.enemyAction, 'hit');
  assert.equal(state.hitstopMs, 75);
  // Adjacent ice at (1,2) should be cracked
  assert.equal(state.board[1][2].hazard, undefined);
});

