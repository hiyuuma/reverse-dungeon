'use strict';

const assert = require('assert');
const game = require('../game.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('PASS ' + name);
  } catch (error) {
    console.error('FAIL ' + name);
    console.error(error && error.stack ? error.stack : error);
    process.exitCode = 1;
  }
}

test('到達可能性: 空の盤面では入口から魔王の間へ到達できる', function () {
  const grid = game.createEmptyGrid();
  assert.strictEqual(game.isReachable(grid, game.ENTRANCE, game.BOSS_ROOM), true);
});

test('到達可能性: 壁で塞ぐと到達不可になる', function () {
  const grid = game.createEmptyGrid();
  for (let y = 0; y < game.HEIGHT; y += 1) {
    grid[y][3] = game.makeCell('wall');
  }
  assert.strictEqual(game.isReachable(grid, game.ENTRANCE, game.BOSS_ROOM), false);
});

test('経済: 勇者を倒すと金+25、魔力+10される', function () {
  const state = game.createInitialState();
  const hero = game.createHero('warrior', 0, 1);
  const beforeGold = state.gold;
  const beforeMana = state.mana;
  game.killHero(state, hero, 'trap');
  assert.strictEqual(state.gold, beforeGold + 25);
  assert.strictEqual(state.mana, beforeMana + 10);
});

test('経済: 宝箱を開けると金-15、口コミ+1される', function () {
  const state = game.createInitialState();
  const hero = game.createHero('rogue', 0, 1);
  const cell = game.makeCell('chest');
  const beforeGold = state.gold;
  const beforeBuzz = state.buzz;
  assert.strictEqual(game.openChest(state, hero, cell), true);
  assert.strictEqual(state.gold, beforeGold - 15);
  assert.strictEqual(state.buzz, beforeBuzz + 1);
});

test('撤退判定: 平均HP35%未満で撤退状態になる', function () {
  const state = game.createInitialState();
  state.phase = 'invasion';
  state.heroes = [
    game.createHero('warrior', 0, 1),
    game.createHero('priest', 1, 1),
    game.createHero('rogue', 2, 1)
  ];
  state.heroes[0].hp = Math.floor(state.heroes[0].maxHp * 0.2);
  state.heroes[1].hp = Math.floor(state.heroes[1].maxHp * 0.2);
  state.heroes[2].hp = Math.floor(state.heroes[2].maxHp * 0.2);
  assert.strictEqual(game.evaluateRetreat(state), true);
  assert.strictEqual(state.partyRetreating, true);
});

test('ウェーブ進行: 3ウェーブ完了でクリア判定になる', function () {
  const state = game.createInitialState();
  game.finishWave(state, 'wipe');
  assert.strictEqual(state.wave, 2);
  game.finishWave(state, 'retreat');
  assert.strictEqual(state.wave, 3);
  const result = game.finishWave(state, 'wipe');
  assert.strictEqual(result, 'clear');
  assert.strictEqual(state.phase, 'ended');
  assert.strictEqual(state.result, 'clear');
});

test('配置拒否: 通路を完全に塞ぐ配置は拒否される', function () {
  const state = game.createInitialState();
  state.gold = 1000;
  for (let y = 0; y < game.HEIGHT - 1; y += 1) {
    const result = game.placeTile(state, 3, y, 'goblin');
    assert.strictEqual(result.ok, true, 'y=' + y + ' は配置できる');
  }
  const last = game.placeTile(state, 3, game.HEIGHT - 1, 'goblin');
  assert.strictEqual(last.ok, false);
  assert.match(last.reason, /通路/);
  assert.strictEqual(state.grid[game.HEIGHT - 1][3], null);
});


function createStorageStub() {
  const data = new Map();
  return {
    getItem: function (key) { return data.has(key) ? data.get(key) : null; },
    setItem: function (key, value) { data.set(key, String(value)); },
    removeItem: function (key) { data.delete(key); }
  };
}

test('セーブ/ロード: 金・ウェーブ・盤面配置が復元される', function () {
  const storage = createStorageStub();
  const state = game.createInitialState();
  state.gold = 222;
  state.wave = 2;
  state.mana = 30;
  state.danger = 4;
  state.buzz = 2;
  state.demonHp = 2;
  state.kills = 5;
  state.grid[1][2] = game.makeCell('poison');
  state.grid[3][4] = game.makeCell('chest');
  state.grid[3][4].used = true;
  assert.strictEqual(game.saveGame(state, storage), true);

  const restored = game.loadGame(storage);
  assert.ok(restored, 'ロードできる');
  assert.strictEqual(restored.gold, 222);
  assert.strictEqual(restored.wave, 2);
  assert.strictEqual(restored.mana, 30);
  assert.strictEqual(restored.grid[1][2].type, 'poison');
  assert.strictEqual(restored.grid[3][4].type, 'chest');
  assert.strictEqual(restored.grid[3][4].used, true);
  assert.strictEqual(restored.phase, 'placement');
});

test('セーブ/ロード: 壊れたデータや形式違いは例外なく新規開始扱いになる', function () {
  const storage = createStorageStub();
  storage.setItem(game.SAVE_KEY, '{broken json');
  assert.doesNotThrow(function () { game.loadGame(storage); });
  assert.strictEqual(game.loadGame(storage), null);

  storage.setItem(game.SAVE_KEY, JSON.stringify({ version: 999, state: {} }));
  assert.strictEqual(game.loadGame(storage), null);

  storage.setItem(game.SAVE_KEY, JSON.stringify({ version: game.SAVE_VERSION, state: null }));
  assert.strictEqual(game.loadGame(storage), null);
});

if (process.exitCode) {
  console.error('\n' + passed + '件 PASS、失敗あり');
} else {
  console.log('\n' + passed + '件 PASS、すべて成功');
}
