// Tower Defense Lite: the rules, with no drawing. Positions are in tiles; a tile's
// centre is at (col + 0.5, row + 0.5). Enemies walk the road by distance along it.

export const WAVES = 20;
export const START_GOLD = 140;
export const START_LIVES = 20;
export const SELL_BACK = 0.7;

// The road, as tile corners it turns at, for a wide map. A tall map (phones) is the
// same road with columns and rows swapped.
const COLS = 16;
const ROWS = 10;
const ROAD = [
  [-1, 2],
  [3, 2],
  [3, 7],
  [7, 7],
  [7, 1],
  [11, 1],
  [11, 8],
  [14, 8],
  [14, 4],
  [16, 4],
];

export function makeMap(portrait = false) {
  const turns = portrait ? ROAD.map(([c, r]) => [r, c]) : ROAD;
  const cols = portrait ? ROWS : COLS;
  const rows = portrait ? COLS : ROWS;
  const points = turns.map(([c, r]) => ({ x: c + 0.5, y: r + 0.5 }));
  const legs = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    legs.push({ a, b, start: total, len });
    total += len;
  }
  const road = new Set();
  for (let i = 1; i < turns.length; i++) {
    const [c0, r0] = turns[i - 1];
    const [c1, r1] = turns[i];
    for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++)
      for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++)
        if (c >= 0 && c < cols && r >= 0 && r < rows) road.add(`${c},${r}`);
  }
  return { cols, rows, points, legs, length: total, road };
}

// Where along the road a walker at `dist` is
export function pointAt(map, dist) {
  const d = Math.max(0, Math.min(dist, map.length));
  for (const leg of map.legs)
    if (d <= leg.start + leg.len) {
      const t = (d - leg.start) / leg.len;
      return { x: leg.a.x + (leg.b.x - leg.a.x) * t, y: leg.a.y + (leg.b.y - leg.a.y) * t };
    }
  return map.points.at(-1);
}

export const TOWERS = {
  dart: {
    label: "Dart",
    about: "Quick shots at one enemy",
    color: "#ffd23f",
    cost: [50, 60, 110],
    range: [2.6, 3, 3.4],
    rate: [0.55, 0.42, 0.32],
    damage: [7, 11, 18],
    speed: 14,
  },
  cannon: {
    label: "Cannon",
    about: "Slow, heavy shells that hit a crowd",
    color: "#ff6b3d",
    cost: [90, 100, 170],
    range: [2.3, 2.6, 2.9],
    rate: [1.4, 1.25, 1.1],
    damage: [16, 28, 46],
    splash: [1, 1.2, 1.4],
    speed: 7,
  },
  frost: {
    label: "Frost",
    about: "Chills enemies so they walk slower",
    color: "#7fdcff",
    cost: [70, 80, 140],
    range: [2.2, 2.5, 2.8],
    rate: [0.9, 0.8, 0.7],
    damage: [2, 4, 7],
    slow: [0.55, 0.45, 0.35], // speed while chilled
    chill: 1.6,
    speed: 10,
  },
};
export const TOWER_IDS = Object.keys(TOWERS);
export const MAX_TOWER_LEVEL = 3;

export const ENEMIES = {
  runner: { hp: 16, speed: 1.7, bounty: 3, armor: 0, lives: 1, size: 0.22, color: "#4dff9e" },
  grunt: { hp: 32, speed: 1.05, bounty: 4, armor: 0, lives: 1, size: 0.28, color: "#ff4f6d" },
  tank: { hp: 105, speed: 0.62, bounty: 9, armor: 3, lives: 2, size: 0.36, color: "#a07cff" },
  boss: { hp: 850, speed: 0.48, bounty: 80, armor: 5, lives: 10, size: 0.5, color: "#ff2e88" },
};

export function hpScale(wave) {
  return 1 + 0.2 * (wave - 1) + 0.017 * (wave - 1) ** 2;
}

// The list of enemies in a wave, in the order they come out
export function waveList(wave) {
  const list = [];
  const count = Math.round(7 + wave * 1.6);
  for (let i = 0; i < count; i++) {
    let kind = "grunt";
    if (wave >= 2 && i % 3 === 1) kind = "runner";
    if (wave >= 4 && i % 5 === 4) kind = "tank";
    if (wave >= 14 && i % 6 === 2) kind = "tank";
    list.push(kind);
  }
  if (wave % 10 === 0) list.push("boss");
  return list;
}

export function waveReward(wave) {
  return 20 + wave * 2;
}

export function newGame({ portrait = false } = {}) {
  return {
    map: makeMap(portrait),
    gold: START_GOLD,
    lives: START_LIVES,
    wave: 0, // the wave last sent
    cleared: 0, // waves fully survived
    active: false,
    queue: [],
    spawnClock: 0,
    enemies: [],
    towers: [],
    shells: [],
    booms: [],
    nextId: 1,
    over: false,
    won: false,
    leaked: 0,
    kills: 0,
  };
}

export const tileKey = (c, r) => `${c},${r}`;

export function canBuild(game, c, r) {
  const { map } = game;
  if (c < 0 || r < 0 || c >= map.cols || r >= map.rows) return false;
  if (map.road.has(tileKey(c, r))) return false;
  return !game.towers.some((t) => t.c === c && t.r === r);
}

export function towerAt(game, c, r) {
  return game.towers.find((t) => t.c === c && t.r === r) ?? null;
}

export function build(game, kind, c, r) {
  const cost = TOWERS[kind].cost[0];
  if (game.over || game.gold < cost || !canBuild(game, c, r)) return null;
  game.gold -= cost;
  const tower = { id: game.nextId++, kind, c, r, level: 1, cooldown: 0, spent: cost, aim: -Math.PI / 2, kills: 0 };
  game.towers.push(tower);
  return tower;
}

export function upgradeCost(tower) {
  return tower.level >= MAX_TOWER_LEVEL ? null : TOWERS[tower.kind].cost[tower.level];
}

export function upgrade(game, tower) {
  const cost = upgradeCost(tower);
  if (cost == null || game.gold < cost || game.over) return false;
  game.gold -= cost;
  tower.spent += cost;
  tower.level += 1;
  return true;
}

export function sellValue(tower) {
  return Math.floor(tower.spent * SELL_BACK);
}

export function sell(game, tower) {
  const i = game.towers.indexOf(tower);
  if (i < 0 || game.over) return false;
  game.towers.splice(i, 1);
  game.gold += sellValue(tower);
  return true;
}

export function stat(tower, key) {
  return TOWERS[tower.kind][key]?.[tower.level - 1];
}

export function sendWave(game) {
  if (game.active || game.over || game.wave >= WAVES) return false;
  game.wave += 1;
  game.active = true;
  game.queue = waveList(game.wave);
  game.spawnClock = 0;
  return true;
}

function spawn(game, kind) {
  const def = ENEMIES[kind];
  const hp = Math.round(def.hp * hpScale(game.wave));
  game.enemies.push({ id: game.nextId++, kind, hp, maxHp: hp, dist: 0, chill: 0, slow: 1, ...pointAt(game.map, 0) });
}

function damage(game, enemy, amount, events) {
  if (enemy.hp <= 0) return;
  const hit = Math.max(1, amount - ENEMIES[enemy.kind].armor);
  enemy.hp -= hit;
  if (enemy.hp <= 0) {
    game.gold += ENEMIES[enemy.kind].bounty;
    game.kills += 1;
    events.push({ type: "kill", kind: enemy.kind, x: enemy.x, y: enemy.y });
    return true;
  }
  return false;
}

export function update(game, dt) {
  const events = [];
  if (game.over) return events;

  // Spawning
  if (game.queue.length) {
    game.spawnClock -= dt;
    if (game.spawnClock <= 0) {
      const kind = game.queue.shift();
      spawn(game, kind);
      game.spawnClock = kind === "runner" ? 0.5 : kind === "boss" ? 2 : 0.85;
    }
  }

  // Walking
  for (const e of game.enemies) {
    if (e.chill > 0) {
      e.chill -= dt;
      if (e.chill <= 0) e.slow = 1;
    }
    e.dist += ENEMIES[e.kind].speed * e.slow * dt;
    Object.assign(e, pointAt(game.map, e.dist));
    if (e.dist >= game.map.length && e.hp > 0) {
      e.hp = 0;
      e.leaked = true;
      game.lives = Math.max(0, game.lives - ENEMIES[e.kind].lives);
      game.leaked += 1;
      events.push({ type: "leak", kind: e.kind });
    }
  }

  // Towers pick the enemy furthest along the road within range
  for (const t of game.towers) {
    t.cooldown -= dt;
    if (t.cooldown > 0) continue;
    const tx = t.c + 0.5;
    const ty = t.r + 0.5;
    const range = stat(t, "range");
    let target = null;
    for (const e of game.enemies)
      if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= range && (!target || e.dist > target.dist)) target = e;
    if (!target) continue;
    t.cooldown = stat(t, "rate");
    t.aim = Math.atan2(target.y - ty, target.x - tx);
    game.shells.push({
      kind: t.kind,
      level: t.level,
      from: t.id,
      x: tx,
      y: ty,
      target: target.id,
      tx: target.x,
      ty: target.y,
    });
    events.push({ type: "shoot", kind: t.kind });
  }

  // Shells home in on their target (or its last spot, if it died first)
  const byId = new Map(game.enemies.map((e) => [e.id, e]));
  for (const s of game.shells) {
    const target = byId.get(s.target);
    if (target && target.hp > 0) {
      s.tx = target.x;
      s.ty = target.y;
    }
    const def = TOWERS[s.kind];
    const dx = s.tx - s.x;
    const dy = s.ty - s.y;
    const d = Math.hypot(dx, dy);
    const step = def.speed * dt;
    if (d > step) {
      s.x += (dx / d) * step;
      s.y += (dy / d) * step;
      continue;
    }
    s.done = true;
    const dmg = def.damage[s.level - 1];
    const tower = game.towers.find((t) => t.id === s.from);
    if (s.kind === "cannon") {
      const r = def.splash[s.level - 1];
      game.booms.push({ x: s.tx, y: s.ty, r, life: 1 });
      events.push({ type: "boom" });
      for (const e of game.enemies)
        if (e.hp > 0 && Math.hypot(e.x - s.tx, e.y - s.ty) <= r && damage(game, e, dmg, events) && tower) tower.kills++;
    } else if (target && target.hp > 0) {
      if (s.kind === "frost") {
        target.slow = Math.min(target.slow, def.slow[s.level - 1]);
        target.chill = def.chill;
      }
      if (damage(game, target, dmg, events) && tower) tower.kills++;
    }
  }
  game.shells = game.shells.filter((s) => !s.done);
  for (const b of game.booms) b.life -= dt * 3;
  game.booms = game.booms.filter((b) => b.life > 0);
  game.enemies = game.enemies.filter((e) => e.hp > 0);

  if (game.lives <= 0) {
    game.over = true;
    game.active = false;
    events.push({ type: "over" });
    return events;
  }

  // Wave done
  if (game.active && !game.queue.length && !game.enemies.length) {
    game.active = false;
    game.cleared = game.wave;
    const reward = waveReward(game.wave);
    game.gold += reward;
    events.push({ type: "cleared", wave: game.wave, reward });
    if (game.wave >= WAVES) {
      game.over = true;
      game.won = true;
      events.push({ type: "won" });
    }
  }
  return events;
}
