(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.ReverseDungeon = api;
    window.addEventListener('DOMContentLoaded', function () {
      if (api.mount) api.mount(window.document);
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WIDTH = 8;
  const HEIGHT = 6;
  const ENTRANCE = { x: 0, y: 2 };
  const BOSS_ROOM = { x: WIDTH - 1, y: 2 };
  const MAX_LOG = 100;
  const SAVE_VERSION = 1;
  const SAVE_KEY = 'reverse-dungeon-save-v1';
  const rewardFxQueue = [];

  const TILE_TYPES = {
    pit: {
      name: '落とし穴', cost: 30, passable: true, symbol: '穴',
      short: '大ダメージ。1回限り', palette: true
    },
    poison: {
      name: '毒霧の部屋', cost: 50, passable: true, symbol: '毒',
      short: '入った勇者に継続ダメージ', palette: true
    },
    chest: {
      name: '宝箱部屋', cost: 40, passable: true, symbol: '箱',
      short: '足止め。金は減るが口コミが増える', palette: true
    },
    goblin: {
      name: 'ゴブリン詰所', cost: 60, passable: false, symbol: 'ゴ', hp: 35,
      short: '隣接する勇者を攻撃。通り抜け不可', palette: true
    },
    spring: {
      name: '回復の泉', cost: 0, passable: true, symbol: '泉',
      short: '勇者を回復する代わりに口コミが増える', palette: true
    },
    wall: {
      name: '岩盤', cost: 0, passable: false, symbol: '壁', palette: false
    }
  };

  const ICONS = {
    pit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l2.5-2M20 7l-2.5-2M5.5 17.5L4 19M18.5 17.5L20 19" stroke="#8B6547" stroke-width="1.3" fill="none" stroke-linecap="round"/><ellipse cx="12" cy="12.5" rx="8.5" ry="6" fill="#6B4A33"/><ellipse cx="12" cy="11.8" rx="6.4" ry="4.4" fill="#38241A"/></svg>',
    poison: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="1.5" fill="#D9C1EC"/><circle cx="17.5" cy="6.5" r="1.2" fill="#D9C1EC"/><circle cx="9" cy="13" r="4" fill="#B78FD4"/><circle cx="14" cy="11" r="5" fill="#C9A6E2"/><circle cx="17.5" cy="14.5" r="3.4" fill="#B78FD4"/><circle cx="10.5" cy="11.5" r="1" fill="#EAD9F6"/><circle cx="15" cy="13.5" r="1.2" fill="#EAD9F6"/></svg>',
    chest: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5C4 7.5 7.5 5.5 12 5.5s8 2 8 6v1H4z" fill="#C08351"/><rect x="4" y="12.5" width="16" height="7" rx="1.4" fill="#A0673B"/><rect x="4" y="11.4" width="16" height="2.2" fill="#E8B93D"/><rect x="10.6" y="11.4" width="2.8" height="4.6" rx="0.9" fill="#F5D876"/><circle cx="12" cy="13.8" r="0.8" fill="#8A5F3D"/></svg>',
    goblin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 11L2.6 8.3 5.4 13z" fill="#6AAF56"/><path d="M17.5 11l3.9-2.7L18.6 13z" fill="#6AAF56"/><circle cx="12" cy="13.2" r="6" fill="#7FBF6A"/><circle cx="9.8" cy="12.4" r="1" fill="#2E4A26"/><circle cx="14.2" cy="12.4" r="1" fill="#2E4A26"/><path d="M9.6 15.6q2.4 1.7 4.8 0" stroke="#2E4A26" fill="none" stroke-width="1.1" stroke-linecap="round"/><path d="M10.2 19.4l1.8-1.3 1.8 1.3-1.8 1.3z" fill="#E2634F"/></svg>',
    spring: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5c1.6 2.6 2.6 4.1 2.6 5.6a2.6 2.6 0 1 1-5.2 0c0-1.5 1-3 2.6-5.6z" fill="#5FBFD3"/><path d="M6.5 9.5q1-1.6 2.2-2.2M17.5 9.5q-1-1.6-2.2-2.2" stroke="#5FBFD3" stroke-width="1.2" fill="none" stroke-linecap="round"/><ellipse cx="12" cy="16.4" rx="7.2" ry="3.6" fill="#8FD8E6"/><ellipse cx="12" cy="15.8" rx="4.6" ry="2" fill="#CFF2F8"/></svg>',
    entrance: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="12" height="16" rx="1.6" fill="#B98A5F"/><rect x="8" y="6" width="8" height="14" rx="1" fill="#8A5F3D"/><circle cx="14.4" cy="13" r="1" fill="#F5D876"/><path d="M4 20.4h16" stroke="#8A5F3D" stroke-width="1.6" stroke-linecap="round"/></svg>',
    boss: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 11.6a2.8 2.8 0 0 1 5.6 0z" fill="#F5D876"/><rect x="11.6" y="7.8" width="0.9" height="1.6" fill="#B98A2F"/><circle cx="12.05" cy="7.4" r="1" fill="#B98A2F"/><rect x="8.2" y="11.6" width="7.6" height="0.9" rx="0.4" fill="#B98A2F"/><rect x="4" y="13" width="16" height="7" rx="1.2" fill="#C97F5F"/><rect x="4" y="13" width="16" height="2" rx="1" fill="#E8A183"/></svg>',
    warrior: '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(45 12 12)"><rect x="10.8" y="2.5" width="2.4" height="12" rx="1.2" fill="#8A97A5"/><path d="M12 2l-1.4 1.8h2.8z" fill="#8A97A5"/><rect x="8" y="14" width="8" height="2.2" rx="1" fill="#B8423A"/><rect x="10.9" y="16" width="2.2" height="5" rx="1" fill="#5A3A28"/></g></svg>',
    priest: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="11" y="8.5" width="2.2" height="12.5" rx="1.1" fill="#5A3A28"/><circle cx="12.1" cy="6.8" r="3.4" fill="none" stroke="#C78A2E" stroke-width="1.8"/><circle cx="12.1" cy="6.8" r="1.3" fill="#315F8C"/></svg>',
    rogue: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c-4 0-6.6 3.6-6.6 8.2V20h13.2v-8.8c0-4.6-2.6-8.2-6.6-8.2z" fill="#A88432"/><ellipse cx="12" cy="11.6" rx="4" ry="3.6" fill="#3A2A1E"/><circle cx="10.3" cy="11.2" r="0.9" fill="#F5D876"/><circle cx="13.7" cy="11.2" r="0.9" fill="#F5D876"/></svg>',
    mage: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l5 10.5H7z" fill="#6E4A9E"/><ellipse cx="12" cy="14.6" rx="8" ry="2.7" fill="#5A3886"/><rect x="8.4" y="10.4" width="7.2" height="2.1" fill="#C78A2E"/></svg>',
    novice: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 2.6v5c0 5-3 8.5-7 10.4-4-1.9-7-5.4-7-10.4v-5z" fill="#3E9670"/><path d="M12 5.6l4.5 1.7v3.5c0 3.4-2 5.9-4.5 7.3-2.5-1.4-4.5-3.9-4.5-7.3V7.3z" fill="#DFF2E9"/></svg>'
  };

  const TILE_IMAGES = {
    pit: { src: 'assets/img/fac-pitfall.jpg', alt: '落とし穴のイラスト' },
    poison: { src: 'assets/img/fac-poison.jpg', alt: '毒霧の部屋のイラスト' },
    chest: { src: 'assets/img/fac-chest.jpg', alt: '宝箱部屋のイラスト' },
    goblin: { src: 'assets/img/fac-goblin.jpg', alt: 'ゴブリン詰所のイラスト' },
    spring: { src: 'assets/img/fac-fountain.jpg', alt: '回復の泉のイラスト' },
    entrance: { src: 'assets/img/fac-entrance.jpg', alt: '入口のイラスト' },
    boss: { src: 'assets/img/fac-boss.jpg', alt: '魔王の間のイラスト' }
  };

  const HERO_IMAGES = {
    warrior: { src: 'assets/img/hero-warrior.jpg', alt: '戦士の勇者イラスト' },
    priest: { src: 'assets/img/hero-priest.jpg', alt: '僧侶の勇者イラスト' },
    rogue: { src: 'assets/img/hero-thief.jpg', alt: '盗賊の勇者イラスト' },
    mage: { src: 'assets/img/hero-mage.jpg', alt: '魔法使いの勇者イラスト' },
    novice: { src: 'assets/img/hero-apprentice.jpg', alt: '見習い勇者のイラスト' }
  };

  const HERO_CLASSES = {
    warrior: {
      name: '戦士', personality: '突撃', symbol: '戦', baseHp: 72, attack: 12,
      trapFactor: 0.65, color: '#8f2f2f'
    },
    priest: {
      name: '僧侶', personality: '慎重', symbol: '僧', baseHp: 56, attack: 7,
      trapFactor: 1, color: '#315f8c'
    },
    rogue: {
      name: '盗賊', personality: '強欲', symbol: '盗', baseHp: 50, attack: 9,
      trapFactor: 1, color: '#6d5420'
    },
    mage: {
      name: '魔法使い', personality: '臆病', symbol: '魔', baseHp: 44, attack: 14,
      trapFactor: 1, color: '#633a86'
    },
    novice: {
      name: '見習い勇者', personality: '金払い良好', symbol: '見', baseHp: 38, attack: 5,
      trapFactor: 1, color: '#287058'
    }
  };

  function createEmptyGrid() {
    return Array.from({ length: HEIGHT }, function () {
      return Array.from({ length: WIDTH }, function () { return null; });
    });
  }

  function makeCell(type) {
    const def = TILE_TYPES[type];
    if (!def) throw new Error('unknown tile type: ' + type);
    return {
      type,
      used: false,
      hp: def.hp || 0
    };
  }

  function createInitialState() {
    const state = {
      width: WIDTH,
      height: HEIGHT,
      grid: createEmptyGrid(),
      gold: 300,
      mana: 0,
      demonHp: 3,
      danger: 1,
      buzz: 0,
      wave: 1,
      turn: 0,
      phase: 'placement',
      result: null,
      score: 0,
      heroes: [],
      partyRetreating: false,
      roarUsed: false,
      kills: 0,
      openedChests: 0,
      escapedCount: 0,
      log: []
    };
    addLog(state, '本日もおもてなしダンジョン開店準備を始めます。初期資金は300G。');
    return state;
  }

  function addLog(state, text) {
    state.log.push({ wave: state.wave, turn: state.turn, text });
    if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
  }

  function inBounds(x, y) {
    return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
  }

  function samePos(a, b) {
    return a.x === b.x && a.y === b.y;
  }

  function keyOf(x, y) {
    return x + ',' + y;
  }

  function posOfKey(key) {
    const parts = key.split(',');
    return { x: Number(parts[0]), y: Number(parts[1]) };
  }

  function isFixedCell(x, y) {
    return samePos({ x, y }, ENTRANCE) || samePos({ x, y }, BOSS_ROOM);
  }

  function isPassable(grid, x, y) {
    if (!inBounds(x, y)) return false;
    const cell = grid[y][x];
    return !cell || TILE_TYPES[cell.type].passable;
  }

  function neighborPositions(pos) {
    const deltas = [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
      { x: -1, y: 0 }
    ];
    const out = [];
    for (const d of deltas) {
      const x = pos.x + d.x;
      const y = pos.y + d.y;
      if (inBounds(x, y)) out.push({ x, y });
    }
    return out;
  }

  function findPath(grid, start, goal) {
    if (!inBounds(start.x, start.y) || !inBounds(goal.x, goal.y)) return null;
    if (!isPassable(grid, start.x, start.y) || !isPassable(grid, goal.x, goal.y)) return null;
    const startKey = keyOf(start.x, start.y);
    const goalKey = keyOf(goal.x, goal.y);
    const queue = [start];
    const visited = new Set([startKey]);
    const previous = new Map();

    while (queue.length) {
      const current = queue.shift();
      const currentKey = keyOf(current.x, current.y);
      if (currentKey === goalKey) {
        const path = [{ x: goal.x, y: goal.y }];
        let cursor = currentKey;
        while (cursor !== startKey) {
          cursor = previous.get(cursor);
          if (!cursor) return null;
          path.unshift(posOfKey(cursor));
        }
        return path;
      }
      for (const next of neighborPositions(current)) {
        const nextKey = keyOf(next.x, next.y);
        if (visited.has(nextKey) || !isPassable(grid, next.x, next.y)) continue;
        visited.add(nextKey);
        previous.set(nextKey, currentKey);
        queue.push(next);
      }
    }
    return null;
  }

  function isReachable(grid, start, goal) {
    return findPath(grid, start || ENTRANCE, goal || BOSS_ROOM) !== null;
  }

  function canPlaceAt(state, x, y, type) {
    const def = TILE_TYPES[type];
    if (!def || !def.palette) return { ok: false, reason: '配置できない種類です' };
    if (state.phase !== 'placement') return { ok: false, reason: '配置フェイズではありません' };
    if (!inBounds(x, y)) return { ok: false, reason: '盤面の外です' };
    if (isFixedCell(x, y)) return { ok: false, reason: '入口と魔王の間には置けません' };
    if (state.grid[y][x]) return { ok: false, reason: 'すでに施設があります' };
    if (state.gold < def.cost) return { ok: false, reason: '金が足りません' };

    if (!def.passable) {
      state.grid[y][x] = makeCell(type);
      const reachable = isReachable(state.grid, ENTRANCE, BOSS_ROOM);
      state.grid[y][x] = null;
      if (!reachable) return { ok: false, reason: '魔王の間への通路を塞げません' };
    }
    return { ok: true, reason: '' };
  }

  function placeTile(state, x, y, type) {
    const verdict = canPlaceAt(state, x, y, type);
    if (!verdict.ok) return verdict;
    const def = TILE_TYPES[type];
    state.grid[y][x] = makeCell(type);
    state.gold -= def.cost;
    addLog(state, def.name + 'をご用意いたしました（-' + def.cost + 'G）。');
    return { ok: true, reason: '' };
  }

  function canRemoveAt(state, x, y) {
    if (state.phase !== 'placement') return { ok: false, reason: '配置フェイズではありません' };
    if (!inBounds(x, y)) return { ok: false, reason: '盤面の外です' };
    if (isFixedCell(x, y)) return { ok: false, reason: '入口と魔王の間は撤去できません' };
    const cell = state.grid[y][x];
    if (!cell) return { ok: false, reason: '撤去できる施設がありません' };
    if (cell.used) return { ok: false, reason: '使用済みの施設は撤去できません' };
    return { ok: true, reason: '' };
  }

  function removeTile(state, x, y) {
    const verdict = canRemoveAt(state, x, y);
    if (!verdict.ok) return verdict;
    const cell = state.grid[y][x];
    const def = TILE_TYPES[cell.type];
    const refund = Math.floor(def.cost / 2);
    state.grid[y][x] = null;
    state.gold += refund;
    addLog(state, def.name + 'を片付けました（+' + refund + 'G返金）。');
    return { ok: true, reason: '', refund };
  }

  function serializeState(state) {
    const grid = [];
    for (let y = 0; y < HEIGHT; y += 1) {
      const row = [];
      for (let x = 0; x < WIDTH; x += 1) {
        const cell = state.grid[y][x];
        row.push(cell ? { type: cell.type, used: !!cell.used, hp: cell.hp } : null);
      }
      grid.push(row);
    }
    return {
      version: SAVE_VERSION,
      state: {
        gold: state.gold,
        mana: state.mana,
        demonHp: state.demonHp,
        danger: state.danger,
        buzz: state.buzz,
        wave: state.wave,
        score: state.score,
        kills: state.kills,
        openedChests: state.openedChests,
        escapedCount: state.escapedCount,
        grid,
        log: state.log.slice(-MAX_LOG).map(function (entry) {
          return { wave: entry.wave, turn: entry.turn, text: entry.text };
        })
      }
    };
  }

  function finiteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function nonNegativeNumber(value) {
    return finiteNumber(value) && value >= 0;
  }

  function deserializeState(raw) {
    let payload = raw;
    if (typeof raw === 'string') {
      try {
        payload = JSON.parse(raw);
      } catch (error) {
        return null;
      }
    }
    if (!payload || typeof payload !== 'object' || payload.version !== SAVE_VERSION) return null;
    const saved = payload.state;
    if (!saved || typeof saved !== 'object') return null;

    const numericFields = ['gold', 'mana', 'danger', 'buzz', 'score', 'kills', 'openedChests', 'escapedCount'];
    for (const field of numericFields) {
      if (!nonNegativeNumber(saved[field])) return null;
    }
    if (!Number.isInteger(saved.wave) || saved.wave < 1 || saved.wave > 3) return null;
    if (!Number.isInteger(saved.demonHp) || saved.demonHp < 1 || saved.demonHp > 3) return null;
    if (!Array.isArray(saved.grid) || saved.grid.length !== HEIGHT) return null;
    if (!Array.isArray(saved.log)) return null;

    const grid = createEmptyGrid();
    for (let y = 0; y < HEIGHT; y += 1) {
      const row = saved.grid[y];
      if (!Array.isArray(row) || row.length !== WIDTH) return null;
      for (let x = 0; x < WIDTH; x += 1) {
        const savedCell = row[x];
        if (savedCell === null) continue;
        if (!savedCell || typeof savedCell !== 'object') return null;
        const def = TILE_TYPES[savedCell.type];
        if (!def || !def.palette || isFixedCell(x, y)) return null;
        if (typeof savedCell.used !== 'boolean' || !nonNegativeNumber(savedCell.hp)) return null;
        grid[y][x] = { type: savedCell.type, used: savedCell.used, hp: savedCell.hp };
      }
    }
    if (!isReachable(grid, ENTRANCE, BOSS_ROOM)) return null;

    const log = [];
    for (const entry of saved.log) {
      if (!entry || typeof entry !== 'object' || typeof entry.text !== 'string') return null;
      if (!finiteNumber(entry.wave) || !finiteNumber(entry.turn)) return null;
      log.push({ wave: entry.wave, turn: entry.turn, text: entry.text });
    }

    const restored = createInitialState();
    restored.gold = saved.gold;
    restored.mana = saved.mana;
    restored.demonHp = saved.demonHp;
    restored.danger = saved.danger;
    restored.buzz = saved.buzz;
    restored.wave = saved.wave;
    restored.score = saved.score;
    restored.kills = saved.kills;
    restored.openedChests = saved.openedChests;
    restored.escapedCount = saved.escapedCount;
    restored.grid = grid;
    restored.log = log.slice(-MAX_LOG);
    restored.phase = 'placement';
    restored.turn = 0;
    restored.heroes = [];
    restored.partyRetreating = false;
    restored.roarUsed = false;
    restored.result = null;
    return restored;
  }

  function saveGame(state, storage) {
    if (!storage) return false;
    try {
      storage.setItem(SAVE_KEY, JSON.stringify(serializeState(state)));
      return true;
    } catch (error) {
      return false;
    }
  }

  function loadGame(storage) {
    if (!storage) return null;
    try {
      const raw = storage.getItem(SAVE_KEY);
      if (!raw) return null;
      return deserializeState(raw);
    } catch (error) {
      return null;
    }
  }

  function clearSave(storage) {
    if (!storage) return false;
    try {
      storage.removeItem(SAVE_KEY);
      return true;
    } catch (error) {
      return false;
    }
  }

  function manhattan(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  function createHero(className, index, level) {
    const def = HERO_CLASSES[className];
    const maxHp = def.baseHp + Math.max(0, level - 1) * 10;
    return {
      id: className + '-' + index + '-' + level,
      className,
      name: def.name,
      personality: def.personality,
      symbol: def.symbol,
      x: ENTRANCE.x,
      y: ENTRANCE.y,
      hp: maxHp,
      maxHp,
      attack: def.attack + Math.max(0, level - 1) * 2,
      alive: true,
      escaped: false,
      reached: false,
      retreating: false,
      stopped: 0,
      poisoned: 0,
      satisfied: 0,
      usedSprings: []
    };
  }

  function createParty(state) {
    const level = Math.max(1, state.danger + state.wave - 1);
    const classes = ['warrior', 'priest', 'rogue'];
    if (state.buzz >= 3 && classes.length < 4) classes.push('novice');
    if (state.danger >= 2 && classes.length < 4) classes.push('mage');
    if (state.danger >= 4 && !classes.includes('mage')) classes[2] = 'mage';
    return classes.map(function (className, index) {
      return createHero(className, index, level);
    });
  }

  function startInvasion(state) {
    if (state.phase !== 'placement') return false;
    if (!isReachable(state.grid, ENTRANCE, BOSS_ROOM)) {
      addLog(state, '通路が塞がれており、お客様をご案内できません。');
      return false;
    }
    state.heroes = createParty(state);
    state.phase = 'invasion';
    state.turn = 0;
    state.partyRetreating = false;
    state.roarUsed = false;
    const members = state.heroes.map(function (h) { return h.name; }).join('、');
    addLog(state, '第' + state.wave + 'ウェーブ：' + members + 'のお客様がご来店されました。');
    return true;
  }

  function activeHeroes(state) {
    return state.heroes.filter(function (hero) {
      return hero.alive && !hero.escaped && !hero.reached;
    });
  }

  function damageHero(state, hero, amount, source) {
    if (!hero.alive || hero.escaped || hero.reached) return 0;
    const classDef = HERO_CLASSES[hero.className];
    let finalAmount = amount;
    if (source === 'trap') finalAmount = Math.max(1, Math.round(amount * classDef.trapFactor));
    hero.hp = Math.max(0, hero.hp - finalAmount);
    if (hero.hp <= 0) killHero(state, hero, source);
    return finalAmount;
  }

  function healHero(hero, amount) {
    if (!hero.alive || hero.escaped) return 0;
    const before = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + amount);
    return hero.hp - before;
  }

  function killHero(state, hero, source) {
    if (!hero.alive) return;
    hero.alive = false;
    hero.hp = 0;
    state.gold += 30;
    state.mana += 10;
    state.kills += 1;
    rewardFxQueue.push({ x: hero.x, y: hero.y });
    const cause = source === 'roar' ? '魔王のご挨拶' : source === 'goblin' ? 'ゴブリン従業員' : '罠';
    addLog(state, hero.name + 'のお客様は力尽きました。' + cause + 'によるおもてなしの成果として金+30、魔力+10。');
  }

  function openChest(state, hero, cell) {
    if (!cell || cell.type !== 'chest' || cell.used) return false;
    cell.used = true;
    state.gold = Math.max(0, state.gold - 15);
    state.buzz += 1;
    state.openedChests += 1;
    hero.satisfied += 1;
    hero.stopped = Math.max(hero.stopped, 1);
    addLog(state, hero.name + 'のお客様、宝箱に夢中です。金-15、口コミ+1。');
    if (hero.className === 'rogue' || hero.className === 'novice') {
      hero.retreating = true;
      addLog(state, hero.name + 'のお客様はご満足のご様子。お帰りの気配です。');
    }
    return true;
  }

  function evaluateRetreat(state) {
    const active = activeHeroes(state);
    if (!active.length || state.partyRetreating) return state.partyRetreating;
    const ratioSum = active.reduce(function (sum, hero) {
      return sum + hero.hp / hero.maxHp;
    }, 0);
    const averageRatio = ratioSum / active.length;
    const votes = active.filter(function (hero) {
      const lowHp = hero.hp / hero.maxHp < 0.5;
      if ((hero.className === 'mage' || hero.className === 'rogue' || hero.className === 'novice') && lowHp) return true;
      return hero.satisfied >= 2;
    }).length;
    if (averageRatio < 0.35 || votes >= Math.ceil(active.length / 2)) {
      state.partyRetreating = true;
      for (const hero of active) hero.retreating = true;
      addLog(state, 'お客様方がお帰りになり始めました（撤退開始）。');
    }
    return state.partyRetreating;
  }

  function calcScore(state) {
    return state.gold + state.mana + state.kills;
  }

  function finishWave(state, outcome) {
    if (state.phase === 'ended') return state.result;
    state.phase = 'placement';
    state.turn = 0;
    state.partyRetreating = false;
    state.roarUsed = false;

    if (outcome === 'wipe') {
      state.danger += 2;
      addLog(state, 'お客様全員をもてなし尽くしました（全滅）。危険度+2。');
    } else if (outcome === 'retreat') {
      state.danger = Math.max(1, state.danger - 1);
      state.buzz += 1;
      addLog(state, 'お客様は土産話をお持ち帰りになりました（撤退）。口コミが広がりました ★+1、危険度-1。');
    } else if (outcome === 'reached') {
      state.demonHp -= 1;
      addLog(state, 'お客様がコンシェルジュカウンターへ到達されました。魔王HP-1。');
    }

    state.heroes = [];

    if (state.demonHp <= 0) {
      state.phase = 'ended';
      state.result = 'gameover';
      state.score = calcScore(state);
      addLog(state, '魔王は倒れました。店じまいです（ゲームオーバー）。');
      return state.result;
    }
    if (state.wave >= 3) {
      state.phase = 'ended';
      state.result = 'clear';
      state.score = calcScore(state);
      addLog(state, '3ウェーブの営業をやり遂げました。ダンジョン経営は大成功です。');
      return state.result;
    }
    state.gold += 40;
    addLog(state, '本日の営業ボーナス +40G を頂戴しました。');
    state.wave += 1;
    return null;
  }

  function checkWaveEnd(state) {
    if (state.phase !== 'invasion') return null;
    if (activeHeroes(state).length > 0) return null;
    const anyEscaped = state.heroes.some(function (hero) { return hero.escaped; });
    return finishWave(state, anyEscaped ? 'retreat' : 'wipe');
  }

  function escapeHero(state, hero) {
    if (hero.escaped || !hero.alive) return;
    hero.escaped = true;
    state.escapedCount += 1;
    if (hero.className === 'novice') {
      state.gold += 30;
      addLog(state, '見習い勇者のお客様、土産代を置いてお帰りになりました。金+30。');
    } else {
      addLog(state, hero.name + 'のお客様がお帰りになりました（撤退）。');
    }
  }

  function findNearestChest(state, hero) {
    let best = null;
    let bestDistance = Infinity;
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const cell = state.grid[y][x];
        if (!cell || cell.type !== 'chest' || cell.used) continue;
        if (!findPath(state.grid, hero, { x, y })) continue;
        const distance = manhattan(hero, { x, y });
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { x, y };
        }
      }
    }
    return bestDistance <= 5 ? best : null;
  }

  function chooseTarget(state, hero) {
    if (hero.retreating || state.partyRetreating) return ENTRANCE;
    if (hero.className === 'rogue' || hero.className === 'novice') {
      const chest = findNearestChest(state, hero);
      if (chest) return chest;
    }
    return BOSS_ROOM;
  }

  function pathLength(grid, start, goal) {
    const path = findPath(grid, start, goal);
    return path ? path.length : Infinity;
  }

  function chooseNextStep(state, hero, target) {
    const path = findPath(state.grid, hero, target);
    if (!path || path.length < 2) return null;
    let next = path[1];
    if (hero.className !== 'priest') return next;

    const nextCell = state.grid[next.y] && state.grid[next.y][next.x];
    if (!nextCell || nextCell.type !== 'poison') return next;

    let best = null;
    let bestLength = Infinity;
    for (const candidate of neighborPositions(hero)) {
      if (!isPassable(state.grid, candidate.x, candidate.y)) continue;
      const cell = state.grid[candidate.y][candidate.x];
      if (cell && cell.type === 'poison') continue;
      const length = pathLength(state.grid, candidate, target);
      if (length < bestLength) {
        bestLength = length;
        best = candidate;
      }
    }
    return best || next;
  }

  function weakestAlly(state, hero) {
    const allies = activeHeroes(state).filter(function (candidate) {
      return manhattan(hero, candidate) <= 1 && candidate.hp < candidate.maxHp * 0.55;
    });
    allies.sort(function (a, b) { return a.hp / a.maxHp - b.hp / b.maxHp; });
    return allies[0] || null;
  }

  function tryPriestAction(state, hero) {
    if (hero.className !== 'priest' || state.partyRetreating || hero.retreating) return false;
    const ally = weakestAlly(state, hero);
    if (!ally) return false;
    const retreatPath = findPath(state.grid, hero, ENTRANCE);
    if (retreatPath && retreatPath.length > 1) {
      const step = retreatPath[1];
      hero.x = step.x;
      hero.y = step.y;
    }
    const healed = healHero(ally, 10);
    if (healed > 0) addLog(state, '僧侶のお客様、後ずさりしながら' + ally.name + 'を' + healed + '回復されました。');
    return true;
  }

  function tryMageAction(state, hero) {
    if (hero.className !== 'mage') return false;
    let target = null;
    let targetDistance = Infinity;
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const cell = state.grid[y][x];
        if (!cell || cell.type !== 'goblin') continue;
        const distance = manhattan(hero, { x, y });
        if (distance <= 2 && distance < targetDistance) {
          target = { x, y, cell };
          targetDistance = distance;
        }
      }
    }
    if (!target) return false;
    target.cell.hp -= hero.attack + 6;
    if (target.cell.hp <= 0) {
      state.grid[target.y][target.x] = null;
      addLog(state, '魔法使いのお客様が2マス先のゴブリン詰所を焼き払いました。');
    } else {
      addLog(state, '魔法使いのお客様がゴブリン詰所を遠距離攻撃されました。');
    }
    return true;
  }

  function triggerTile(state, hero) {
    if (!hero.alive || hero.escaped) return;
    if (samePos(hero, BOSS_ROOM)) {
      hero.reached = true;
      addLog(state, hero.name + 'のお客様がコンシェルジュカウンターに踏み込まれました。');
      finishWave(state, 'reached');
      return;
    }

    const cell = state.grid[hero.y] && state.grid[hero.y][hero.x];
    if (!cell) return;
    if (cell.type === 'pit' && !cell.used) {
      cell.used = true;
      const damage = damageHero(state, hero, 38, 'trap');
      if (damage > 0) addLog(state, hero.name + 'のお客様、落とし穴へご案内いたしました（' + damage + 'ダメージ）。');
    } else if (cell.type === 'poison') {
      if (hero.poisoned <= 0) addLog(state, hero.name + 'のお客様、毒霧の香りをお吸みになりました。');
      hero.poisoned = Math.max(hero.poisoned, 3);
    } else if (cell.type === 'chest') {
      openChest(state, hero, cell);
    } else if (cell.type === 'spring') {
      const healed = healHero(hero, 18);
      const key = keyOf(hero.x, hero.y);
      if (!hero.usedSprings.includes(key)) {
        hero.usedSprings.push(key);
        state.buzz += 1;
        addLog(state, hero.name + 'のお客様、回復の泉で' + healed + '回復されました。口コミが広がりました ★+1。');
      } else if (healed > 0) {
        addLog(state, hero.name + 'のお客様、回復の泉で' + healed + '回復されました。');
      }
    }
  }

  function moveHero(state, hero) {
    if (hero.retreating && samePos(hero, ENTRANCE)) {
      escapeHero(state, hero);
      return;
    }

    if ((hero.className === 'rogue' || hero.className === 'novice') && hero.satisfied > 0) {
      hero.retreating = true;
    }

    if (tryMageAction(state, hero)) return;
    if (tryPriestAction(state, hero)) return;

    if (hero.stopped > 0) {
      hero.stopped -= 1;
      addLog(state, hero.name + 'のお客様は足止めの真っ最中です。');
      return;
    }

    const target = chooseTarget(state, hero);
    if (samePos(hero, target)) {
      if (hero.retreating) escapeHero(state, hero);
      return;
    }
    const step = chooseNextStep(state, hero, target);
    if (!step) {
      addLog(state, hero.name + 'のお客様、館内で道に迷われています。');
      return;
    }
    hero.x = step.x;
    hero.y = step.y;
    triggerTile(state, hero);
  }

  function applyGoblinAttacks(state) {
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const cell = state.grid[y][x];
        if (!cell || cell.type !== 'goblin') continue;
        for (const hero of activeHeroes(state)) {
          if (manhattan({ x, y }, hero) === 1) {
            const damage = damageHero(state, hero, 8, 'goblin');
            if (damage > 0 && hero.alive) addLog(state, 'ゴブリン従業員が' + hero.name + 'のお客様にご挨拶（' + damage + 'ダメージ）。');
          }
        }
      }
    }
  }

  function applyPoison(state) {
    for (const hero of activeHeroes(state)) {
      if (hero.poisoned <= 0) continue;
      hero.poisoned -= 1;
      const damage = damageHero(state, hero, 7, 'poison');
      if (damage > 0 && hero.alive) addLog(state, hero.name + 'のお客様、毒が回っております（' + damage + 'ダメージ）。');
    }
  }

  function tickInvasion(state) {
    if (state.phase !== 'invasion') return state;
    state.turn += 1;
    for (const hero of state.heroes) {
      if (state.phase !== 'invasion') break;
      if (!hero.alive || hero.escaped || hero.reached) continue;
      moveHero(state, hero);
    }
    if (state.phase !== 'invasion') return state;
    applyGoblinAttacks(state);
    applyPoison(state);
    evaluateRetreat(state);
    checkWaveEnd(state);
    return state;
  }

  function useRoar(state) {
    if (state.phase !== 'invasion' || state.roarUsed || state.mana < 20) return false;
    state.mana -= 20;
    state.roarUsed = true;
    for (const hero of activeHeroes(state)) {
      hero.stopped = Math.max(hero.stopped, 1);
      damageHero(state, hero, 12, 'roar');
    }
    addLog(state, '魔王がご挨拶いたしました（咆哮）。全員に12ダメージ、足止め1ターン。');
    evaluateRetreat(state);
    checkWaveEnd(state);
    return true;
  }


  function mount(document) {
    let state = createInitialState();
    let selectedType = 'pit';
    let timer = null;

    const topbar = document.querySelector('.topbar');
    const gridElement = document.getElementById('dungeon-grid');
    const paletteElement = document.getElementById('palette');
    const phaseButton = document.getElementById('phase-button');
    const roarButton = document.getElementById('roar-button');
    const logList = document.getElementById('log-list');
    const resultDialog = document.getElementById('result-dialog');
    const resultTitle = document.getElementById('result-title');
    const resultDetail = document.getElementById('result-detail');
    const restartButton = document.getElementById('restart-button');
    const appShell = document.getElementById('app');
    const titleScreen = document.getElementById('title-screen');
    const titleStart = document.getElementById('title-start');
    const titleContinue = document.getElementById('title-continue');
    const titleHelp = document.getElementById('title-help');
    const helpDialog = document.getElementById('help-dialog');
    const helpButton = document.getElementById('help-button');
    let storage = null;
    try {
      storage = window.localStorage;
    } catch (error) {
      storage = null;
    }
    let lastPhase = state.phase;
    let tileElements = [];
    let poppedCells = new Set();
    let placementFxKey = null;
    let invalidFxKey = null;
    let displayedGold = null;
    let goldAnimationFrame = null;
    let goldAnimationTarget = null;
    let goldValueElement = null;
    let goldStatElement = null;
    let goldGlowUntil = 0;
    let lastDemonHp = state.demonHp;
    const heroLayer = el('div', 'hero-layer');
    const heroTokens = new Map();
    const heroHpSnapshot = new Map();
    let usedSnapshot = new Set();
    if (gridElement) gridElement.append(heroLayer);

    function el(tagName, className, text) {
      const node = document.createElement(tagName);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function motionReduced() {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function updateGoldDisplay() {
      if (!goldValueElement) return;
      if (displayedGold === null) {
        displayedGold = state.gold;
        goldAnimationTarget = state.gold;
        goldValueElement.textContent = state.gold + 'G';
        return;
      }
      if (displayedGold === state.gold) {
        goldAnimationTarget = state.gold;
        goldValueElement.textContent = state.gold + 'G';
        return;
      }
      if (goldAnimationFrame !== null && goldAnimationTarget === state.gold) {
        goldValueElement.textContent = displayedGold + 'G';
        return;
      }
      if (goldAnimationFrame !== null) window.cancelAnimationFrame(goldAnimationFrame);

      const start = displayedGold;
      const target = state.gold;
      goldAnimationTarget = target;
      if (target > start) {
        goldGlowUntil = window.performance.now() + 700;
        if (goldStatElement) {
          goldStatElement.classList.add('stat-gold-gain');
          const glowingStat = goldStatElement;
          window.setTimeout(function () { glowingStat.classList.remove('stat-gold-gain'); }, 710);
        }
      }
      if (motionReduced()) {
        displayedGold = target;
        goldAnimationFrame = null;
        goldValueElement.textContent = target + 'G';
        return;
      }
      const duration = Math.min(700, 360 + Math.abs(target - start) * 4);
      const startedAt = window.performance.now();
      const step = function (now) {
        if (!goldValueElement) return;
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        displayedGold = Math.round(start + (target - start) * eased);
        goldValueElement.textContent = displayedGold + 'G';
        if (progress < 1) {
          goldAnimationFrame = window.requestAnimationFrame(step);
        } else {
          displayedGold = target;
          goldAnimationFrame = null;
          goldValueElement.textContent = target + 'G';
        }
      };
      goldAnimationFrame = window.requestAnimationFrame(step);
    }

    function spawnSparkles(tile) {
      if (!tile || motionReduced()) return;
      for (let i = 0; i < 6; i += 1) {
        const sparkle = el('span', 'sparkle');
        const baseX = tile.offsetLeft + tile.offsetWidth * (0.25 + Math.random() * 0.5);
        const baseY = tile.offsetTop + tile.offsetHeight * (0.25 + Math.random() * 0.5);
        sparkle.style.left = baseX + 'px';
        sparkle.style.top = baseY + 'px';
        sparkle.style.setProperty('--sx', (Math.random() * 30 - 15).toFixed(1) + 'px');
        sparkle.style.setProperty('--sy', (-10 - Math.random() * 20).toFixed(1) + 'px');
        sparkle.style.setProperty('--sd', (360 + Math.random() * 220).toFixed(0) + 'ms');
        heroLayer.append(sparkle);
        window.setTimeout(function () { sparkle.remove(); }, 650);
      }
    }

    function spawnConfetti() {
      if (motionReduced()) return;
      const overlay = el('div', 'confetti-overlay');
      overlay.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 10; i += 1) {
        const piece = el('span', 'confetti-piece');
        piece.style.left = (8 + Math.random() * 84).toFixed(1) + '%';
        piece.style.setProperty('--drift', (Math.random() * 70 - 35).toFixed(1) + 'px');
        piece.style.setProperty('--spin', (Math.random() * 180 - 90).toFixed(0) + 'deg');
        piece.style.setProperty('--delay', (Math.random() * 120).toFixed(0) + 'ms');
        overlay.append(piece);
      }
      document.body.append(overlay);
      window.setTimeout(function () { overlay.remove(); }, 1250);
    }

    function flashBossDamage() {
      let flash = document.querySelector('.boss-flash');
      if (!flash) {
        flash = el('div', 'boss-flash');
        flash.setAttribute('aria-hidden', 'true');
        document.body.append(flash);
      }
      flash.classList.remove('active');
      void flash.offsetWidth;
      flash.classList.add('active');
    }

    function spawnCoinFlight(x, y) {
      if (motionReduced()) return;
      const tile = tileElements[y] && tileElements[y][x];
      const target = goldStatElement;
      if (!tile || !target) return;
      const sourceRect = tile.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const startX = sourceRect.left + sourceRect.width / 2;
      const startY = sourceRect.top + sourceRect.height / 2;
      const endX = targetRect.left + targetRect.width / 2;
      const endY = targetRect.top + targetRect.height / 2;
      const coin = el('span', 'coin-flight');
      coin.setAttribute('aria-hidden', 'true');
      coin.style.left = startX + 'px';
      coin.style.top = startY + 'px';
      coin.style.setProperty('--coin-dx', (endX - startX).toFixed(1) + 'px');
      coin.style.setProperty('--coin-dy', (endY - startY).toFixed(1) + 'px');
      document.body.append(coin);
      window.setTimeout(function () { coin.remove(); }, 900);
    }

    function resetTransientFx() {
      placementFxKey = null;
      invalidFxKey = null;
      displayedGold = null;
      goldAnimationTarget = null;
      goldGlowUntil = 0;
      lastDemonHp = state.demonHp;
      rewardFxQueue.length = 0;
      if (goldAnimationFrame !== null) {
        window.cancelAnimationFrame(goldAnimationFrame);
        goldAnimationFrame = null;
      }
    }

    function appendArt(container, imageDef, fallbackHtml, extraClass) {
      const fallback = el('span', 'art-fallback');
      fallback.innerHTML = fallbackHtml || '';
      fallback.hidden = true;
      if (!imageDef) {
        fallback.hidden = false;
        container.append(fallback);
        return;
      }
      const image = document.createElement('img');
      image.className = 'art-image' + (extraClass ? ' ' + extraClass : '');
      image.alt = imageDef.alt;
      image.decoding = 'async';
      image.addEventListener('error', function () {
        image.hidden = true;
        fallback.hidden = false;
      }, { once: true });
      image.src = imageDef.src;
      container.append(image, fallback);
    }

    function renderTopbar() {
      topbar.textContent = '';
      const stats = [
        ['ウェーブ', state.wave + ' / 3'],
        ['金', state.gold + 'G'],
        ['魔力', state.mana],
        ['魔王HP', state.demonHp + ' / 3'],
        ['危険度', state.danger],
        ['口コミ', state.buzz]
      ];
      for (const pair of stats) {
        const item = el('div', 'stat');
        item.append(el('span', 'stat-label', pair[0]));
        const value = el('strong', 'stat-value', pair[0] === '金' ? '' : String(pair[1]));
        item.append(value);
        if (pair[0] === '金') {
          item.classList.add('stat-gold');
          if (window.performance.now() < goldGlowUntil) item.classList.add('stat-gold-gain');
          goldStatElement = item;
          goldValueElement = value;
          updateGoldDisplay();
        }
        if (pair[0] === '危険度') {
          const meter = el('span', 'stat-meter');
          for (let i = 0; i < 8; i += 1) {
            const pip = el('span', 'pip' + (i < Math.min(state.danger, 8) ? ' on' : ''));
            meter.append(pip);
          }
          item.append(meter);
        }
        if (pair[0] === '口コミ') {
          const stars = el('span', 'stat-stars');
          const lit = Math.min(state.buzz, 5);
          for (let i = 0; i < 5; i += 1) {
            stars.append(el('span', i < lit ? '' : 'star-off', '★'));
          }
          item.append(stars);
        }
        topbar.append(item);
      }
    }

    function tileDescription(x, y) {
      if (samePos({ x, y }, ENTRANCE)) return '入口（玄関）';
      if (samePos({ x, y }, BOSS_ROOM)) return '魔王の間（コンシェルジュカウンター）';
      const cell = state.grid[y][x];
      if (!cell) return '空きマス';
      const def = TILE_TYPES[cell.type];
      if (cell.used) return def.name + '（使用済み。撤去不可）';
      return def.name + '（クリックで撤去、50%返金）';
    }

    function createHeroToken(hero) {
      const token = el('span', 'hero-token hero-' + hero.className);
      token.title = hero.name + ' HP ' + hero.hp + '/' + hero.maxHp;
      const symbol = el('span', 'hero-symbol');
      appendArt(symbol, HERO_IMAGES[hero.className], ICONS[hero.className] || '', 'hero-art');
      const bar = el('span', 'hero-hp');
      const fill = el('span', 'hero-hp-fill');
      fill.style.inlineSize = Math.max(0, Math.round(hero.hp / hero.maxHp * 100)) + '%';
      bar.append(fill);
      token.append(symbol, bar);
      return token;
    }

    function renderGrid() {
      for (const old of gridElement.querySelectorAll('.tile')) old.remove();
      tileElements = [];
      for (let y = 0; y < HEIGHT; y += 1) {
        tileElements.push([]);
        for (let x = 0; x < WIDTH; x += 1) tileElements[y].push(null);
      }
      for (let y = 0; y < HEIGHT; y += 1) {
        for (let x = 0; x < WIDTH; x += 1) {
          const cell = state.grid[y][x];
          const tile = el('button', 'tile', '');
          tile.type = 'button';
          tile.setAttribute('role', 'gridcell');
          const description = tileDescription(x, y);
          tile.setAttribute('aria-label', (y + 1) + '行' + (x + 1) + '列、' + description);
          tile.title = description;

          if (samePos({ x, y }, ENTRANCE)) tile.classList.add('tile-entrance');
          if (samePos({ x, y }, BOSS_ROOM)) tile.classList.add('tile-boss');
          if (cell) {
            tile.classList.add('tile-' + cell.type);
            if (cell.used) tile.classList.add('tile-used');
          }

          const marker = el('span', 'tile-marker');
          if (samePos({ x, y }, ENTRANCE)) appendArt(marker, TILE_IMAGES.entrance, ICONS.entrance, 'tile-art');
          else if (samePos({ x, y }, BOSS_ROOM)) appendArt(marker, TILE_IMAGES.boss, ICONS.boss, 'tile-art');
          else if (cell) appendArt(marker, TILE_IMAGES[cell.type], ICONS[cell.type] || '', 'tile-art');
          tile.append(marker);

          if (samePos({ x, y }, ENTRANCE)) tile.append(el('span', 'tile-caption', '玄関'));
          else if (samePos({ x, y }, BOSS_ROOM)) tile.append(el('span', 'tile-caption', 'カウンター'));

          if (cell && cell.type === 'goblin') {
            tile.append(el('span', 'tile-note', 'HP' + cell.hp));
          } else if (cell && cell.used) {
            tile.append(el('span', 'tile-note', '済'));
          }

          if (cell && cell.used && poppedCells.has(keyOf(x, y))) tile.classList.add('tile-pop');

          tile.addEventListener('click', function () {
            if (state.phase !== 'placement') return;
            const result = cell ? removeTile(state, x, y) : placeTile(state, x, y, selectedType);
            if (!result.ok) {
              addLog(state, result.reason);
              invalidFxKey = keyOf(x, y);
            } else if (!cell) {
              placementFxKey = keyOf(x, y);
            }
            render();
          });
          tileElements[y][x] = tile;
          gridElement.append(tile);
        }
      }
    }

    function applyTileFx() {
      if (invalidFxKey) {
        const pos = posOfKey(invalidFxKey);
        const tile = tileElements[pos.y] && tileElements[pos.y][pos.x];
        if (tile) tile.classList.add('tile-invalid');
        invalidFxKey = null;
      }
      if (placementFxKey) {
        const pos = posOfKey(placementFxKey);
        const tile = tileElements[pos.y] && tileElements[pos.y][pos.x];
        if (tile) {
          tile.classList.add('tile-placed');
          spawnSparkles(tile);
        }
        placementFxKey = null;
      }
    }

    function heroTargetPosition(hero, index) {
      const tile = tileElements[hero.y] && tileElements[hero.y][hero.x];
      if (!tile) return null;
      const size = 22;
      const dx = (index % 2) * 13;
      const dy = Math.floor(index / 2) * 15;
      return {
        x: tile.offsetLeft + tile.offsetWidth / 2 - size / 2 - 6 + dx,
        y: tile.offsetTop + tile.offsetHeight - size - 3 - dy
      };
    }

    function spawnFloat(x, y, text, healed, heavy) {
      const float = el('span', 'float-damage' + (healed ? ' heal' : '') + (heavy ? ' heavy' : ''), text);
      float.style.left = x + 'px';
      float.style.top = y + 'px';
      heroLayer.append(float);
      float.addEventListener('animationend', function () { float.remove(); });
      window.setTimeout(function () { float.remove(); }, 1200);
    }

    function updateHeroes() {
      while (rewardFxQueue.length) {
        const rewardPos = rewardFxQueue.shift();
        spawnCoinFlight(rewardPos.x, rewardPos.y);
      }
      const active = state.heroes.filter(function (hero) {
        return hero.alive && !hero.escaped && !hero.reached;
      });
      const perTile = new Map();
      const seen = new Set();
      for (const hero of active) {
        const key = keyOf(hero.x, hero.y);
        const index = perTile.get(key) || 0;
        perTile.set(key, index + 1);
        const pos = heroTargetPosition(hero, index);
        if (!pos) continue;
        seen.add(hero.id);
        let token = heroTokens.get(hero.id);
        if (!token) {
          token = createHeroToken(hero);
          token.classList.add('uf-hero');
          heroTokens.set(hero.id, token);
          heroLayer.append(token);
          token.style.transform = 'translate(' + pos.x + 'px,' + pos.y + 'px)';
          token.getBoundingClientRect();
        } else {
          const fill = token.querySelector('.hero-hp-fill');
          if (fill) fill.style.inlineSize = Math.max(0, Math.round(hero.hp / hero.maxHp * 100)) + '%';
          token.title = hero.name + ' HP ' + hero.hp + '/' + hero.maxHp;
        }
        token.style.transform = 'translate(' + pos.x + 'px,' + pos.y + 'px)';

        const prevHp = heroHpSnapshot.get(hero.id);
        if (prevHp !== undefined && prevHp !== hero.hp) {
          const diff = hero.hp - prevHp;
          const label = diff < 0 ? String(diff) : '+' + diff;
          spawnFloat(pos.x + 4, pos.y - 6, label, diff > 0, diff <= -30);
        }
        heroHpSnapshot.set(hero.id, hero.hp);
      }
      for (const entry of heroTokens) {
        if (!seen.has(entry[0])) {
          entry[1].remove();
          heroTokens.delete(entry[0]);
        }
      }
      for (const id of Array.from(heroHpSnapshot.keys())) {
        if (!state.heroes.some(function (hero) { return hero.id === id; })) heroHpSnapshot.delete(id);
      }
    }

    function snapshotUsedCells() {
      const used = new Set();
      for (let y = 0; y < HEIGHT; y += 1) {
        for (let x = 0; x < WIDTH; x += 1) {
          const cell = state.grid[y][x];
          if (cell && cell.used) used.add(keyOf(x, y));
        }
      }
      return used;
    }

    function renderPalette() {
      paletteElement.textContent = '';
      for (const type of Object.keys(TILE_TYPES)) {
        const def = TILE_TYPES[type];
        if (!def.palette) continue;
        const button = el('button', 'palette-item', '');
        button.type = 'button';
        button.classList.toggle('selected', selectedType === type);
        button.setAttribute('aria-pressed', selectedType === type ? 'true' : 'false');
        const heading = el('span', 'palette-heading');
        const symbolWrap = el('span', 'palette-symbol');
        appendArt(symbolWrap, TILE_IMAGES[type], ICONS[type] || '', 'palette-art');
        heading.append(symbolWrap);
        heading.append(el('span', 'palette-name', def.name));
        heading.append(el('span', 'palette-cost', def.cost + 'G'));
        button.append(heading);
        button.append(el('span', 'palette-description', def.short));
        button.addEventListener('click', function () {
          selectedType = type;
          render();
        });
        paletteElement.append(button);
      }
    }

    function renderControls() {
      if (state.phase === 'placement') {
        phaseButton.textContent = '開店する（お客様ご来店）';
        phaseButton.disabled = false;
      } else if (state.phase === 'invasion') {
        phaseButton.textContent = '営業中（お客様ご来店中）';
        phaseButton.disabled = true;
      } else {
        phaseButton.textContent = '本日の営業終了';
        phaseButton.disabled = true;
      }
      roarButton.textContent = '魔王のご挨拶（咆哮・魔力20）';
      roarButton.disabled = state.phase !== 'invasion' || state.roarUsed || state.mana < 20;
    }

    function renderLog() {
      logList.textContent = '';
      const entries = state.log.slice(-8).reverse();
      let first = true;
      for (const entry of entries) {
        const item = el('li', 'log-entry' + (first ? ' fresh' : ''));
        first = false;
        const meta = entry.turn > 0 ? 'W' + entry.wave + ' T' + entry.turn : 'W' + entry.wave;
        item.append(el('span', 'log-meta', meta));
        item.append(el('span', 'log-text', entry.text));
        logList.append(item);
      }
    }

    function renderResult() {
      if (state.phase !== 'ended') return;
      const clear = state.result === 'clear';
      resultTitle.textContent = clear ? '営業成功（クリア）' : '店じまい（ゲームオーバー）';
      resultDetail.textContent = '今期のスコア ' + state.score + '（残金' + state.gold + '、魔力' + state.mana + '、お見送り' + state.kills + '）';
      if (!resultDialog.open) resultDialog.showModal();
    }

    function syncTimer() {
      if (state.phase === 'invasion' && timer === null) {
        timer = window.setInterval(function () {
          tickInvasion(state);
          render();
        }, 720);
      } else if (state.phase !== 'invasion' && timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    function persistTransition() {
      const enteredPlacement = lastPhase === 'invasion' && state.phase === 'placement';
      if (enteredPlacement) saveGame(state, storage);
      if (state.phase === 'ended') clearSave(storage);
      lastPhase = state.phase;
      if (enteredPlacement) spawnConfetti();
    }

    function syncDemonHpFx() {
      if (state.demonHp < lastDemonHp) flashBossDamage();
      lastDemonHp = state.demonHp;
    }

    function render() {
      persistTransition();
      syncDemonHpFx();
      const currentUsed = snapshotUsedCells();
      poppedCells = new Set();
      for (const key of currentUsed) {
        if (!usedSnapshot.has(key)) poppedCells.add(key);
      }
      usedSnapshot = currentUsed;
      renderTopbar();
      renderGrid();
      applyTileFx();
      updateHeroes();
      renderPalette();
      renderControls();
      renderLog();
      syncTimer();
      renderResult();
    }

    phaseButton.addEventListener('click', function () {
      if (startInvasion(state)) render();
      else render();
    });

    roarButton.addEventListener('click', function () {
      if (!useRoar(state)) {
        addLog(state, 'ご挨拶（咆哮）はまだ使えません。');
      } else if (gridElement) {
        gridElement.classList.remove('shake');
        void gridElement.offsetWidth;
        gridElement.classList.add('shake');
      }
      render();
    });
    if (gridElement) {
      gridElement.addEventListener('animationend', function (event) {
        if (event.target === gridElement) gridElement.classList.remove('shake');
      });
    }

    resultDialog.addEventListener('cancel', function (event) {
      event.preventDefault();
    });

    restartButton.addEventListener('click', function () {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
      clearSave(storage);
      state = createInitialState();
      selectedType = 'pit';
      lastPhase = state.phase;
      heroTokens.clear();
      heroLayer.textContent = '';
      heroHpSnapshot.clear();
      usedSnapshot = snapshotUsedCells();
      poppedCells = new Set();
      resetTransientFx();
      render();
    });

    function openHelp() {
      if (helpDialog && !helpDialog.open) helpDialog.showModal();
    }

    function enterGame(nextState) {
      state = nextState;
      selectedType = 'pit';
      lastPhase = state.phase;
      heroTokens.clear();
      heroLayer.textContent = '';
      heroHpSnapshot.clear();
      usedSnapshot = snapshotUsedCells();
      poppedCells = new Set();
      resetTransientFx();
      if (appShell) appShell.hidden = false;
      if (titleScreen) titleScreen.classList.add('is-hidden');
      render();
    }

    const savedState = loadGame(storage);
    if (titleContinue) {
      titleContinue.disabled = !savedState;
      titleContinue.addEventListener('click', function () {
        enterGame(savedState || createInitialState());
      });
    }
    if (titleStart) {
      titleStart.addEventListener('click', function () {
        if (savedState) clearSave(storage);
        enterGame(createInitialState());
      });
    }
    if (titleHelp) titleHelp.addEventListener('click', openHelp);
    if (helpButton) helpButton.addEventListener('click', openHelp);

    render();
  }

  const api = {
    WIDTH,
    HEIGHT,
    ENTRANCE,
    BOSS_ROOM,
    TILE_TYPES,
    HERO_CLASSES,
    createEmptyGrid,
    makeCell,
    createInitialState,
    addLog,
    inBounds,
    isFixedCell,
    isPassable,
    neighborPositions,
    findPath,
    isReachable,
    canPlaceAt,
    placeTile,
    canRemoveAt,
    removeTile,
    SAVE_VERSION,
    SAVE_KEY,
    serializeState,
    deserializeState,
    saveGame,
    loadGame,
    clearSave,
    createHero,
    createParty,
    startInvasion,
    activeHeroes,
    damageHero,
    healHero,
    killHero,
    openChest,
    evaluateRetreat,
    finishWave,
    checkWaveEnd,
    escapeHero,
    tickInvasion,
    useRoar,
    calcScore,
    mount
  };

  return api;
});
