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

// After level 3 a tower picks one of two specialisations (it becomes level 4).
// Each lists only what it changes from the tower's level 3 numbers.
export const SPECS = {
  dart: {
    sniper: { label: "Sniper", about: "Huge range; heavy shots that ignore armour", cost: 220, range: 6, rate: 1.1, damage: 95, speed: 30, pierce: true },
    gatling: { label: "Gatling", about: "Sprays darts four times as fast", cost: 200, range: 3.4, rate: 0.08, damage: 14 },
  },
  cannon: {
    mortar: { label: "Mortar", about: "Long range and a much wider blast", cost: 260, range: 4.4, rate: 1.5, damage: 80, splash: 2.1 },
    breaker: { label: "Armour Breaker", about: "Strips armour, so every tower hits it harder", cost: 240, rate: 0.95, damage: 55, splash: 1.5, shred: 5 },
  },
  frost: {
    blizzard: { label: "Blizzard", about: "Chills everything in range at once", cost: 230, range: 3.1, rate: 0.75, damage: 9, slow: 0.35, aura: true },
    deepfreeze: { label: "Deep Freeze", about: "Freezes one enemy solid for a moment", cost: 230, range: 3.1, rate: 1.3, damage: 32, slow: 0.3, freeze: 0.9 },
  },
};
export const MAX_LEVEL = MAX_TOWER_LEVEL + 1;

// The armory: spend gold mid-game to make every tower of one kind hit harder
export const ARMORY_COST = [120, 200, 300];
export const ARMORY_BONUS = 0.15; // damage per rank

// The workshop: permanent upgrades bought with stars earned from games
export const PERKS = {
  dart: { label: "Dart drills", about: "Darts +10% damage, +5% range", max: 3, cost: [6, 12, 20] },
  cannon: { label: "Cannon drills", about: "Cannons +10% damage, +5% range", max: 3, cost: [6, 12, 20] },
  frost: { label: "Frost drills", about: "Frost +10% damage, +5% range", max: 3, cost: [6, 12, 20] },
  purse: { label: "War chest", about: "+$25 starting gold", max: 3, cost: [8, 15, 25] },
  walls: { label: "Thick walls", about: "+3 lives", max: 3, cost: [8, 15, 25] },
};
export const PERK_IDS = Object.keys(PERKS);

export function perkCost(id, level) {
  return level >= PERKS[id].max ? null : PERKS[id].cost[level];
}

export function buyPerk(bank, id) {
  const level = bank.perks[id] ?? 0;
  const cost = perkCost(id, level);
  if (cost == null || bank.stars < cost) return false;
  bank.stars -= cost;
  bank.perks[id] = level + 1;
  return true;
}

// Stars for the workshop: one per wave held, and a bonus for saving the castle
export function starsFor(game) {
  return game.cleared + (game.won ? 10 : 0) + (game.won && game.lives >= game.startLives ? 5 : 0);
}

export const ENEMIES = {
  runner: { hp: 16, speed: 1.7, bounty: 3, armor: 0, lives: 1, size: 0.22, color: "#4dff9e" },
  grunt: { hp: 32, speed: 1.05, bounty: 4, armor: 0, lives: 1, size: 0.28, color: "#ff4f6d" },
  tank: { hp: 105, speed: 0.62, bounty: 9, armor: 3, lives: 2, size: 0.36, color: "#a07cff" },
  boss: { hp: 850, speed: 0.48, bounty: 80, armor: 5, lives: 10, size: 0.5, color: "#ff2e88" },
};

// Health climbs faster from wave 7, when a full set of upgraded towers would otherwise
// win every game. Tuned with simulated games: good play wins about a third without workshop
// perks, over half with a few, and nearly always with all of them.
export function hpScale(wave) {
  return 1 + 0.2 * (wave - 1) + 0.017 * (wave - 1) ** 2 + 0.04 * Math.max(0, wave - 6) ** 2;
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

export function newGame({ portrait = false, perks = {} } = {}) {
  const lives = START_LIVES + 3 * (perks.walls ?? 0);
  return {
    map: makeMap(portrait),
    perks: { ...perks },
    armory: { dart: 0, cannon: 0, frost: 0 },
    gold: START_GOLD + 25 * (perks.purse ?? 0),
    lives,
    startLives: lives,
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

// Turns a game in play on its side: the map for the other way up is the same road with
// columns and rows swapped, so every position swaps too and the fight carries on as it was
export function turnGame(game) {
  game.map = makeMap(game.map.cols > game.map.rows);
  for (const t of game.towers) {
    [t.c, t.r] = [t.r, t.c];
    t.aim = Math.PI / 2 - t.aim;
  }
  for (const thing of [...game.enemies, ...game.booms, ...game.shells]) [thing.x, thing.y] = [thing.y, thing.x];
  for (const s of game.shells) [s.tx, s.ty] = [s.ty, s.tx];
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

// The next plain upgrade; at level 3 the next step is a specialisation instead
export function upgradeCost(tower) {
  return tower.level >= MAX_TOWER_LEVEL ? null : TOWERS[tower.kind].cost[tower.level];
}

export function specialize(game, tower, spec) {
  const def = SPECS[tower.kind][spec];
  if (!def || tower.level !== MAX_TOWER_LEVEL || game.over || game.gold < def.cost) return false;
  game.gold -= def.cost;
  tower.spent += def.cost;
  tower.level = MAX_LEVEL;
  tower.spec = spec;
  return true;
}

export function armoryCost(game, kind) {
  return ARMORY_COST[game.armory[kind]] ?? null;
}

export function buyArmory(game, kind) {
  const cost = armoryCost(game, kind);
  if (cost == null || game.over || game.gold < cost) return false;
  game.gold -= cost;
  game.armory[kind] += 1;
  return true;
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

// A tower's number for `key`, after its level, specialisation, the armory and the workshop
export function stat(tower, key, game) {
  const base = TOWERS[tower.kind][key];
  let v = Array.isArray(base) ? base[Math.min(tower.level, MAX_TOWER_LEVEL) - 1] : base;
  if (tower.spec && SPECS[tower.kind][tower.spec][key] !== undefined) v = SPECS[tower.kind][tower.spec][key];
  if (!game || typeof v !== "number") return v;
  const perk = game.perks?.[tower.kind] ?? 0;
  if (key === "damage") return v * (1 + ARMORY_BONUS * (game.armory?.[tower.kind] ?? 0) + 0.1 * perk);
  if (key === "range") return v * (1 + 0.05 * perk);
  return v;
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
  game.enemies.push({ id: game.nextId++, kind, hp, maxHp: hp, dist: 0, chill: 0, slow: 1, frozen: 0, shred: 0, ...pointAt(game.map, 0) });
}

function damage(game, enemy, amount, events, pierce = false) {
  if (enemy.hp <= 0) return;
  const armor = pierce || enemy.shred > 0 ? 0 : ENEMIES[enemy.kind].armor;
  const hit = Math.max(1, amount - armor);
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
    if (e.shred > 0) e.shred -= dt;
    if (e.frozen > 0) {
      e.frozen -= dt;
      continue;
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
    const range = stat(t, "range", game);
    let target = null;
    for (const e of game.enemies)
      if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= range && (!target || e.dist > target.dist)) target = e;
    if (!target) continue;
    t.cooldown = stat(t, "rate");
    t.aim = Math.atan2(target.y - ty, target.x - tx);
    const shot = {
      dmg: stat(t, "damage", game),
      splash: stat(t, "splash"),
      slow: stat(t, "slow"),
      chill: stat(t, "chill"),
      freeze: stat(t, "freeze"),
      shred: stat(t, "shred"),
      pierce: stat(t, "pierce"),
    };
    if (stat(t, "aura")) {
      // Blizzard: a cold pulse over everything in range, no shell
      for (const e of game.enemies) {
        if (e.hp <= 0 || Math.hypot(e.x - tx, e.y - ty) > range) continue;
        e.slow = Math.min(e.slow, shot.slow);
        e.chill = shot.chill;
        if (damage(game, e, shot.dmg, events)) t.kills++;
      }
      game.booms.push({ x: tx, y: ty, r: range, life: 1, frost: true });
      events.push({ type: "shoot", kind: t.kind });
      continue;
    }
    game.shells.push({
      kind: t.kind,
      spec: t.spec,
      speed: stat(t, "speed"),
      ...shot,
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
    const dx = s.tx - s.x;
    const dy = s.ty - s.y;
    const d = Math.hypot(dx, dy);
    const step = s.speed * dt;
    if (d > step) {
      s.x += (dx / d) * step;
      s.y += (dy / d) * step;
      continue;
    }
    s.done = true;
    const tower = game.towers.find((t) => t.id === s.from);
    if (s.splash) {
      const r = s.splash;
      game.booms.push({ x: s.tx, y: s.ty, r, life: 1 });
      events.push({ type: "boom" });
      for (const e of game.enemies) {
        if (e.hp <= 0 || Math.hypot(e.x - s.tx, e.y - s.ty) > r) continue;
        if (s.shred) e.shred = s.shred;
        if (damage(game, e, s.dmg, events) && tower) tower.kills++;
      }
    } else if (target && target.hp > 0) {
      if (s.slow) {
        target.slow = Math.min(target.slow, s.slow);
        target.chill = s.chill;
      }
      // Deep Freeze stops a walker; bosses only shiver
      if (s.freeze) target.frozen = Math.max(target.frozen, target.kind === "boss" ? s.freeze / 3 : s.freeze);
      if (damage(game, target, s.dmg, events, s.pierce) && tower) tower.kills++;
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
