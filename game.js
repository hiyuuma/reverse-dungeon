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

  const HERO_CLASSES = {
    warrior: {
      name: '戦士', personality: '突撃', symbol: '⚔', baseHp: 72, attack: 12,
      trapFactor: 0.65, color: '#8f2f2f'
    },
    priest: {
      name: '僧侶', personality: '慎重', symbol: '✚', baseHp: 56, attack: 7,
      trapFactor: 1, color: '#315f8c'
    },
    rogue: {
      name: '盗賊', personality: '強欲', symbol: '◆', baseHp: 50, attack: 9,
      trapFactor: 1, color: '#6d5420'
    },
    mage: {
      name: '魔法使い', personality: '臆病', symbol: '✦', baseHp: 44, attack: 14,
      trapFactor: 1, color: '#633a86'
    },
    novice: {
      name: '見習い勇者', personality: '金払い良好', symbol: '○', baseHp: 38, attack: 5,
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
      gold: 150,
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
    addLog(state, '魔王業を開始した。初期資金は150G。');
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
    addLog(state, def.name + 'を配置した（-' + def.cost + 'G）。');
    return { ok: true, reason: '' };
  }

  function manhattan(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  function createHero(className, index, level) {
    const def = HERO_CLASSES[className];
    const maxHp = def.baseHp + Math.max(0, level - 1) * 10;
    const spawnRows = [2, 1, 3, 4];
    return {
      id: className + '-' + index + '-' + level,
      className,
      name: def.name,
      personality: def.personality,
      symbol: def.symbol,
      x: ENTRANCE.x,
      y: spawnRows[index % spawnRows.length],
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
      addLog(state, '通路が塞がれているため侵攻を開始できない。');
      return false;
    }
    state.heroes = createParty(state);
    state.phase = 'invasion';
    state.turn = 0;
    state.partyRetreating = false;
    state.roarUsed = false;
    const members = state.heroes.map(function (h) { return h.name; }).join('、');
    addLog(state, '第' + state.wave + 'ウェーブ：' + members + 'が侵入した。');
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
    state.gold += 25;
    state.mana += 10;
    state.kills += 1;
    const cause = source === 'roar' ? '魔王の咆哮' : source === 'goblin' ? 'ゴブリン' : '罠';
    addLog(state, hero.name + 'を倒した。' + cause + 'の戦利品として金+25、魔力+10。');
  }

  function openChest(state, hero, cell) {
    if (!cell || cell.type !== 'chest' || cell.used) return false;
    cell.used = true;
    state.gold = Math.max(0, state.gold - 15);
    state.buzz += 1;
    state.openedChests += 1;
    hero.satisfied += 1;
    hero.stopped = Math.max(hero.stopped, 1);
    addLog(state, hero.name + 'が宝箱に目がくらんだ。金-15、口コミ+1。');
    if (hero.className === 'rogue' || hero.className === 'novice') {
      hero.retreating = true;
      addLog(state, hero.name + 'は満足して帰路を意識し始めた。');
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
      addLog(state, '勇者パーティの撤退が始まった。');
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
      addLog(state, '勇者パーティを全滅させた。危険度+2。');
    } else if (outcome === 'retreat') {
      state.danger = Math.max(1, state.danger - 1);
      state.buzz += 1;
      addLog(state, '勇者たちは土産話を持って撤退した。口コミ+1、危険度-1。');
    } else if (outcome === 'reached') {
      state.demonHp -= 1;
      addLog(state, '勇者が魔王の間に到達した。魔王HP-1。');
    }

    state.heroes = [];

    if (state.demonHp <= 0) {
      state.phase = 'ended';
      state.result = 'gameover';
      state.score = calcScore(state);
      addLog(state, '魔王は倒れた。ゲームオーバー。');
      return state.result;
    }
    if (state.wave >= 3) {
      state.phase = 'ended';
      state.result = 'clear';
      state.score = calcScore(state);
      addLog(state, '3ウェーブを生き残った。ダンジョン経営は成功だ。');
      return state.result;
    }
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
      addLog(state, '見習い勇者が土産代を置いて帰った。金+30。');
    } else {
      addLog(state, hero.name + 'が入口から脱出した。');
    }
  }

  function findNearestChest(state, hero) {
    let best = null;
    let bestDistance = Infinity;
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const cell = state.grid[y][x];
        if (!cell || cell.type !== 'chest' || cell.used) continue;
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
    if (healed > 0) addLog(state, '僧侶が後退しながら' + ally.name + 'を' + healed + '回復した。');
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
      addLog(state, '魔法使いが2マス先のゴブリン詰所を焼き払った。');
    } else {
      addLog(state, '魔法使いがゴブリン詰所を遠距離攻撃した。');
    }
    return true;
  }

  function triggerTile(state, hero) {
    if (!hero.alive || hero.escaped) return;
    if (samePos(hero, BOSS_ROOM)) {
      hero.reached = true;
      addLog(state, hero.name + 'が魔王の間に踏み込んだ。');
      finishWave(state, 'reached');
      return;
    }

    const cell = state.grid[hero.y] && state.grid[hero.y][hero.x];
    if (!cell) return;
    if (cell.type === 'pit' && !cell.used) {
      cell.used = true;
      const damage = damageHero(state, hero, 38, 'trap');
      if (damage > 0) addLog(state, hero.name + 'が落とし穴に落ちた。' + damage + 'ダメージ。');
    } else if (cell.type === 'poison') {
      if (hero.poisoned <= 0) addLog(state, hero.name + 'が毒霧を吸い込んだ。');
      hero.poisoned = Math.max(hero.poisoned, 3);
    } else if (cell.type === 'chest') {
      openChest(state, hero, cell);
    } else if (cell.type === 'spring') {
      const healed = healHero(hero, 18);
      const key = keyOf(hero.x, hero.y);
      if (!hero.usedSprings.includes(key)) {
        hero.usedSprings.push(key);
        state.buzz += 1;
        addLog(state, hero.name + 'が回復の泉で' + healed + '回復した。口コミ+1。');
      } else if (healed > 0) {
        addLog(state, hero.name + 'が回復の泉で' + healed + '回復した。');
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
      addLog(state, hero.name + 'は足止めされて動けない。');
      return;
    }

    const target = chooseTarget(state, hero);
    if (samePos(hero, target)) {
      if (hero.retreating) escapeHero(state, hero);
      return;
    }
    const step = chooseNextStep(state, hero, target);
    if (!step) {
      addLog(state, hero.name + 'は進路を見失った。');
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
            if (damage > 0 && hero.alive) addLog(state, 'ゴブリンが' + hero.name + 'に' + damage + 'ダメージ。');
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
      if (damage > 0 && hero.alive) addLog(state, hero.name + 'が毒に侵された。' + damage + 'ダメージ。');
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
    addLog(state, '魔王の咆哮が響いた。全勇者に12ダメージ、足止め1ターン。');
    evaluateRetreat(state);
    checkWaveEnd(state);
    return true;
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
    mount: null
  };

  return api;
});
