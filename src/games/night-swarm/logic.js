// Night Swarm: survive the night against endless swarms. Pure game logic, no drawing,
// so every rule can be tested. The world is an open plane measured in "units"; the
// screen decides how many units it shows. `update` changes the run in place and
// returns a list of events for sounds and effects.
import { seededRandom } from "../../lib/gameLoop";

export const RUN_LENGTH = 15 * 60; // seconds until dawn
export const PLAYER_R = 6;
export const BASE_SPEED = 68;
export const BASE_HP = 100;
export const BASE_MAGNET = 34;
export const MAX_ENEMIES = 320;
export const MAX_GEMS = 260;
export const MAX_WEAPONS = 4;
export const MAX_PASSIVES = 4;
export const MAX_LEVEL = 5;
export const EVOLVED = MAX_LEVEL + 1; // a weapon's level once it has evolved
export const OFFER_COUNT = 3;
export const HEAL_CHOICE = 40;
const GRID = 24;

export const ENEMIES = {
  bat: { r: 5, speed: 50, hp: 6, dmg: 9, xp: 1 },
  ghoul: { r: 7, speed: 31, hp: 20, dmg: 13, xp: 2 },
  wisp: { r: 6, speed: 56, hp: 11, dmg: 10, xp: 3, phases: true },
  brute: { r: 12, speed: 25, hp: 110, dmg: 24, xp: 10 },
  boss: { r: 20, speed: 34, hp: 1, dmg: 32, xp: 0 }, // hp comes from BOSSES
};
const BIGGEST_R = 20;

// Each boss arrives at a set time and drops a chest worth a level-up and some coins
export const BOSSES = [
  { t: 300, name: "Grave Lord", hp: 1200, color: "#7a2f4f", coins: 25 },
  { t: 600, name: "Hollow King", hp: 4000, color: "#2f4f7a", coins: 50 },
  { t: 840, name: "Night Mother", hp: 8500, color: "#5a1f6a", coins: 100 },
];

// Each weapon level adds to the stats of the levels before it
export const WEAPONS = {
  bolt: {
    name: "Firefly Bolt",
    about: "Fires at the nearest enemy.",
    levels: [
      { cd: 0.6, dmg: 9, count: 1, pierce: 1, speed: 230, text: "Fires at the nearest enemy" },
      { count: 2, text: "+1 bolt" },
      { dmg: 14, text: "+5 damage" },
      { count: 3, text: "+1 bolt" },
      { cd: 0.42, pierce: 2, text: "Faster, and each bolt pierces one more" },
    ],
    evolve: { with: "haste", name: "Firefly Swarm", text: "Five piercing bolts, fired twice as fast", stats: { cd: 0.22, count: 5, pierce: 4, dmg: 18 } },
  },
  halo: {
    name: "Moon Halo",
    about: "Burns everything close to you.",
    levels: [
      { r: 30, tick: 0.45, dmg: 5, text: "Burns everything close to you" },
      { r: 38, text: "Wider halo" },
      { dmg: 8, text: "+3 damage" },
      { r: 46, text: "Wider halo" },
      { dmg: 12, tick: 0.35, text: "Burns harder and faster" },
    ],
    evolve: { with: "heart", name: "Full Moon", text: "A huge halo that heals you as it burns", stats: { r: 62, dmg: 16, tick: 0.3, leech: 0.2 } },
  },
  orbit: {
    name: "Star Orbit",
    about: "Stars circle you and cut through enemies.",
    levels: [
      { count: 2, r: 36, spin: 3.2, dmg: 10, every: 0.45, text: "Two stars circle you" },
      { count: 3, text: "+1 star" },
      { dmg: 16, text: "+6 damage" },
      { count: 4, r: 42, text: "+1 star, wider circle" },
      { dmg: 22, spin: 4.2, text: "Faster, +6 damage" },
    ],
    evolve: { with: "boots", name: "Constellation", text: "Six stars on a wide, fast circle", stats: { count: 6, r: 54, dmg: 32, spin: 5, every: 0.3 } },
  },
  storm: {
    name: "Storm Call",
    about: "Lightning strikes a random enemy on screen.",
    levels: [
      { cd: 2.4, dmg: 24, strikes: 1, chain: 0, text: "Lightning strikes an enemy on screen" },
      { chain: 2, text: "Jumps to 2 more enemies" },
      { strikes: 2, text: "+1 strike" },
      { dmg: 34, text: "+10 damage" },
      { cd: 1.6, chain: 4, text: "Strikes more often and jumps further" },
    ],
    evolve: { with: "might", name: "Thunderhead", text: "Three strikes every second, each jumping six times", stats: { cd: 1, strikes: 3, chain: 6, dmg: 46 } },
  },
  shards: {
    name: "Ice Shards",
    about: "A fan of shards in the way you face.",
    levels: [
      { cd: 1.3, dmg: 8, count: 3, spread: 0.5, pierce: 3, speed: 210, life: 0.55, text: "A fan of shards where you face" },
      { count: 5, spread: 0.8, text: "+2 shards" },
      { dmg: 12, text: "+4 damage" },
      { pierce: 5, life: 0.7, text: "Shards fly further and pierce more" },
      { cd: 0.9, count: 7, spread: 1.1, text: "+2 shards, fired more often" },
    ],
    evolve: { with: "magnet", name: "Blizzard", text: "A full ring of shards that pierce everything", stats: { cd: 0.75, count: 14, spread: Math.PI * 2, pierce: 9, dmg: 16, life: 0.8 } },
  },
};

export const PASSIVES = {
  might: { name: "Might", about: "+15% damage" },
  haste: { name: "Haste", about: "Weapons recharge 8% faster" },
  boots: { name: "Swift Boots", about: "+10% move speed" },
  heart: { name: "Big Heart", about: "+20 max health" },
  magnet: { name: "Magnet", about: "+35% pickup range" },
  regrow: { name: "Regrowth", about: "Heal 0.5 health a second" },
};

// Rare drops that do something to the whole field when picked up
export const ITEMS = {
  magnet: { name: "Lodestone", about: "Pulls every gem and coin on the field to you", color: "#ff4f6d" },
  flare: { name: "Flare", about: "Burns away every enemy on screen", color: "#ffd23f" },
  hourglass: { name: "Hourglass", about: "Freezes the swarm for a few seconds", color: "#7ad7ff" },
};
export const MAX_ITEMS = 6;
export const FREEZE_TIME = 6;

// Permanent upgrades bought with coins between runs
export const PERKS = {
  vigor: { name: "Vigor", about: "+10 max health", max: 5, cost: 30 },
  power: { name: "Power", about: "+5% damage", max: 5, cost: 40 },
  swift: { name: "Swiftness", about: "+4% move speed", max: 3, cost: 35 },
  reach: { name: "Reach", about: "+12% pickup range", max: 3, cost: 25 },
  greed: { name: "Greed", about: "+15% coins", max: 3, cost: 50 },
  reroll: { name: "Reroll", about: "+1 reroll of the level-up cards each run", max: 3, cost: 60 },
  revive: { name: "Second Life", about: "Once a run, get back up with half your health", max: 1, cost: 250 },
};
export const PERK_IDS = Object.keys(PERKS);

export function perkCost(id, level) {
  return PERKS[id].cost * (level + 1);
}

export function buyPerk(bank, id) {
  const level = bank.perks[id] ?? 0;
  if (level >= PERKS[id].max) return false;
  const cost = perkCost(id, level);
  if (bank.coins < cost) return false;
  bank.coins -= cost;
  bank.perks[id] = level + 1;
  return true;
}

export function weaponStats(id, level) {
  const base = Object.assign({}, ...WEAPONS[id].levels.slice(0, Math.min(level, MAX_LEVEL)));
  return level > MAX_LEVEL ? Object.assign(base, WEAPONS[id].evolve.stats) : base;
}

export function canEvolve(run, id) {
  return run.weapons[id] === MAX_LEVEL && (run.passives[WEAPONS[id].evolve.with] ?? 0) > 0;
}

// Player numbers after passives
export function stats(run) {
  const p = (id) => run.passives[id] ?? 0;
  const k = (id) => run.perks?.[id] ?? 0;
  return {
    might: (1 + p("might") * 0.15) * (1 + k("power") * 0.05),
    haste: 1 - p("haste") * 0.08,
    speed: BASE_SPEED * (1 + p("boots") * 0.1) * (1 + k("swift") * 0.04),
    maxHp: BASE_HP + p("heart") * 20 + k("vigor") * 10,
    magnet: BASE_MAGNET * (1 + p("magnet") * 0.35) * (1 + k("reach") * 0.12),
    regen: p("regrow") * 0.5,
  };
}

// XP needed to go from `level` to the next one
export function xpFor(level) {
  return 3 + (level - 1) * 4 + Math.floor((level - 1) ** 2 / 5);
}

// How hard the night is `t` seconds in
// From LATE on everything climbs faster, to keep up with a build that has come together.
// Tuned with simulated nights; the first minutes are unchanged.
const LATE = 240;
const late = (t) => Math.max(0, t - LATE);
export const spawnRate = (t) => 0.7 + t / 90 + late(t) / 120; // enemies a second
export const hpScale = (t) => 1 + t / 150 + late(t) ** 2 / 14000;
export const dmgScale = (t) => 1 + t / 400 + late(t) / 250;
export const speedScale = (t) => 1 + late(t) / 1500;
export const RINGS = [120, 300, 480, 660, 840]; // a closing circle of enemies at these times

export function spawnWeights(t) {
  return {
    bat: t < 480 ? 10 : 5,
    ghoul: t >= 45 ? 6 : 0,
    wisp: t >= 150 ? 4 : 0,
    brute: t >= 300 ? 1 + t / 300 : 0,
  };
}

export function pickKind(t, roll) {
  const w = spawnWeights(t);
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  let x = roll * total;
  for (const [kind, weight] of Object.entries(w)) {
    if (x < weight) return kind;
    x -= weight;
  }
  return "bat";
}

export function newRun({ seed = (Math.random() * 2 ** 32) >>> 0, view = { hw: 180, hh: 120 }, perks = {} } = {}) {
  const run = {
    perks: { ...perks },
    rerolls: perks.reroll ?? 0,
    revives: perks.revive ?? 0,
    coins: 0,
    coinDrops: [],
    chests: [],
    items: [], // Lodestones, Flares and Hourglasses lying on the field
    frozen: 0, // seconds the swarm stays frozen
    flash: 0, // seconds left of a Flare's white flash, for drawing
    boss: null, // the boss on the field, if any
    bossesDone: 0,
    rng: seededRandom(seed),
    time: 0,
    view, // half the size of the field the rules work in: weapon reach and spawning
    sight: null, // half the size of the field on screen, when that is more than `view`
    player: { x: 0, y: 0, hp: BASE_HP, fx: 1, fy: 0, hurt: 0 },
    level: 1,
    xp: 0,
    pendingLevels: 0,
    offers: null,
    weapons: { bolt: 1 },
    passives: {},
    cooldowns: {},
    orbitAngle: 0,
    enemies: [],
    shots: [],
    gems: [],
    hearts: [],
    strikes: [], // lightning, kept briefly for drawing
    numbers: [], // damage numbers
    spawnDebt: 0,
    ringsDone: 0,
    kills: 0,
    nextId: 1,
    over: null, // "dead" | "dawn"
  };
  run.player.hp = stats(run).maxHp;
  return run;
}

// ---- Spatial grid, rebuilt each frame, so hits only check nearby enemies ----

const cellKey = (cx, cy) => cx * 73856093 ^ cy * 19349663;

function buildGrid(enemies) {
  const grid = new Map();
  for (const e of enemies) {
    const k = cellKey(Math.floor(e.x / GRID), Math.floor(e.y / GRID));
    let cell = grid.get(k);
    if (!cell) grid.set(k, (cell = []));
    cell.push(e);
  }
  return grid;
}

// Calls fn(enemy) for every living enemy whose body touches the circle (x, y, r)
export function forEnemiesNear(run, x, y, r, fn) {
  const grid = run.grid ?? buildGrid(run.enemies);
  const reach = r + BIGGEST_R;
  const x0 = Math.floor((x - reach) / GRID);
  const x1 = Math.floor((x + reach) / GRID);
  const y0 = Math.floor((y - reach) / GRID);
  const y1 = Math.floor((y + reach) / GRID);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cy = y0; cy <= y1; cy++) {
      const cell = grid.get(cellKey(cx, cy));
      if (!cell) continue;
      for (const e of cell) {
        if (e.hp <= 0) continue;
        const rr = r + e.r;
        const dx = e.x - x;
        const dy = e.y - y;
        if (dx * dx + dy * dy <= rr * rr) fn(e);
      }
    }
  }
}

// ---- Spawning ----

// Enemies appear on a ring around the player that takes in the whole view.
function spawnDistance(run) {
  return Math.hypot(run.view.hw, run.view.hh) + 16;
}

// A full screen shows more of the field than the rules' view, so the ring can be in
// plain sight. There an enemy starts just past the edge of the screen instead, and
// rushes in to the ring (see moveEnemies). From the ring on, it's the same fight at
// any screen size.
const RUSH = 140; // units a second, quicker than any player
export const offScreenDistance = (run, angle, r = BIGGEST_R) => {
  const ring = spawnDistance(run);
  if (!run.sight) return ring;
  const m = r + 14; // clear of the edge, crown and wings included
  const edge = Math.min((run.sight.hw + m) / Math.abs(Math.cos(angle) || 1e-9), (run.sight.hh + m) / Math.abs(Math.sin(angle) || 1e-9));
  return Math.max(ring, edge);
};

export function spawnEnemy(run, kind, x, y) {
  const base = ENEMIES[kind];
  const hp = base.hp * hpScale(run.time);
  const e = { id: run.nextId++, kind, x, y, r: base.r, speed: base.speed, hp, maxHp: hp, flash: 0, orbitHit: 0, kx: 0, ky: 0 };
  run.enemies.push(e);
  return e;
}

function spawnAround(run, kind, angle) {
  const { x, y } = run.player;
  const dist = offScreenDistance(run, angle, ENEMIES[kind].r);
  const e = spawnEnemy(run, kind, x + Math.cos(angle) * dist, y + Math.sin(angle) * dist);
  e.rush = dist > spawnDistance(run);
  return e;
}

function spawn(run, dt, events) {
  const rng = run.rng;
  run.spawnDebt += spawnRate(run.time) * dt;
  while (run.spawnDebt >= 1) {
    run.spawnDebt -= 1;
    if (run.enemies.length >= MAX_ENEMIES) continue;
    spawnAround(run, pickKind(run.time, rng()), rng() * Math.PI * 2);
  }
  if (run.ringsDone < RINGS.length && run.time >= RINGS[run.ringsDone]) {
    run.ringsDone++;
    const count = 28 + run.ringsDone * 4;
    const kind = run.ringsDone % 2 ? "ghoul" : "bat";
    for (let i = 0; i < count; i++) {
      // A ring skips the late health climb, so there is always a way to break out
      const e = spawnAround(run, kind, (i / count) * Math.PI * 2);
      e.hp = e.maxHp = ENEMIES[kind].hp * (1 + run.time / 150);
    }
    events.push("ring");
  }
  if (run.bossesDone < BOSSES.length && run.time >= BOSSES[run.bossesDone].t) {
    const b = BOSSES[run.bossesDone++];
    const e = spawnAround(run, "boss", rng() * Math.PI * 2);
    e.hp = e.maxHp = b.hp;
    e.name = b.name;
    e.color = b.color;
    e.reward = b.coins;
    run.boss = e;
    events.push("boss");
  }
}

// ---- Damage ----

function hit(run, e, dmg, events, push = 0, from = run.player, quiet = false) {
  if (e.hp <= 0) return;
  e.hp -= dmg;
  e.flash = 0.07;
  if (e.kind === "boss") push *= 0.08;
  if (push) {
    const dx = e.x - from.x;
    const dy = e.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    e.kx += (dx / d) * push;
    e.ky += (dy / d) * push;
  }
  if (!quiet && run.numbers.length < 24) run.numbers.push({ x: e.x, y: e.y - e.r, v: Math.round(dmg), life: 0.6 });
  events.push("hit");
  if (e.hp <= 0) kill(run, e, events);
}

function kill(run, e, events) {
  run.kills++;
  events.push("kill");
  if (e.kind === "boss") {
    run.boss = null;
    run.chests.push({ x: e.x, y: e.y, coins: e.reward });
    // ...and a Lodestone to sweep up everything the fight left behind
    run.items.push({ kind: "magnet", x: e.x + 18, y: e.y });
    events.push("bossdown");
    return;
  }
  const coinOdds = e.kind === "brute" ? 0.5 : 0.025;
  if (run.coinDrops.length < 60 && run.rng() < coinOdds) run.coinDrops.push({ x: e.x - 3, y: e.y + 2, v: e.kind === "brute" ? 3 : 1 });
  const xp = ENEMIES[e.kind].xp;
  if (run.gems.length >= MAX_GEMS) {
    // Too many on the ground: fold the oldest gem's value into this one
    xp && (run.gems[0].v += xp);
  } else {
    run.gems.push({ x: e.x, y: e.y, v: xp, pull: false });
  }
  if (run.rng() < (e.kind === "brute" ? 0.25 : 0.006)) run.hearts.push({ x: e.x + 4, y: e.y });
  if (run.items.length < MAX_ITEMS && run.rng() < (e.kind === "brute" ? 0.06 : 0.0025)) {
    const roll = run.rng();
    run.items.push({ kind: roll < 0.5 ? "magnet" : roll < 0.75 ? "flare" : "hourglass", x: e.x - 4, y: e.y - 3 });
  }
}

// What each drop does when the player walks over it
export function useItem(run, kind, events) {
  const p = run.player;
  if (kind === "magnet") {
    for (const g of run.gems) g.pull = g.vac = true;
    for (const c of run.coinDrops) c.pull = true;
  } else if (kind === "flare") {
    const { hw, hh } = run.sight ?? run.view; // "every enemy on screen", whatever its size
    for (const e of run.enemies) {
      if (e.hp <= 0 || Math.abs(e.x - p.x) > hw + e.r || Math.abs(e.y - p.y) > hh + e.r) continue;
      if (e.kind === "boss") hit(run, e, e.maxHp * 0.05, events, 0, p, true);
      else {
        e.hp = 0;
        kill(run, e, events);
      }
    }
    run.enemies = run.enemies.filter((e) => e.hp > 0);
    run.flash = 0.5;
  } else if (kind === "hourglass") {
    run.frozen = FREEZE_TIME;
  }
  run.notice = { text: `${ITEMS[kind].name}!`, color: ITEMS[kind].color, life: 1.6 };
  events.push(kind);
}

function nearestEnemies(run, n) {
  const { x, y } = run.player;
  const maxD = (run.view.hw + 20) ** 2 + (run.view.hh + 20) ** 2;
  return run.enemies
    .filter((e) => e.hp > 0)
    .map((e) => ({ e, d: (e.x - x) ** 2 + (e.y - y) ** 2 }))
    .filter((o) => o.d < maxD)
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((o) => o.e);
}

function onScreen(run, e) {
  return Math.abs(e.x - run.player.x) < run.view.hw && Math.abs(e.y - run.player.y) < run.view.hh;
}

// ---- Weapons ----

function fireWeapons(run, dt, s, events) {
  const p = run.player;
  for (const [id, level] of Object.entries(run.weapons)) {
    const w = weaponStats(id, level);
    const dmg = w.dmg * s.might;
    if (id === "halo") {
      run.cooldowns.halo = (run.cooldowns.halo ?? 0) - dt;
      if (run.cooldowns.halo <= 0) {
        run.cooldowns.halo += w.tick * s.haste;
        let burned = 0;
        forEnemiesNear(run, p.x, p.y, w.r, (e) => {
          burned++;
          hit(run, e, dmg, events, 6, p, true);
        });
        if (w.leech && burned) p.hp = Math.min(s.maxHp, p.hp + Math.min(6, burned * w.leech));
      }
      continue;
    }
    if (id === "orbit") {
      run.orbitAngle += w.spin * dt;
      for (let i = 0; i < w.count; i++) {
        const a = run.orbitAngle + (i / w.count) * Math.PI * 2;
        const ox = p.x + Math.cos(a) * w.r;
        const oy = p.y + Math.sin(a) * w.r;
        forEnemiesNear(run, ox, oy, 5, (e) => {
          if (run.time < e.orbitHit) return;
          e.orbitHit = run.time + w.every;
          hit(run, e, dmg, events, 10, { x: ox, y: oy });
        });
      }
      continue;
    }
    run.cooldowns[id] = (run.cooldowns[id] ?? 0) - dt;
    if (run.cooldowns[id] > 0) continue;
    if (id === "bolt") {
      const targets = nearestEnemies(run, w.count);
      if (!targets.length) {
        run.cooldowns[id] = 0; // ready the moment something shows up
        continue;
      }
      for (let i = 0; i < w.count; i++) {
        const t = targets[i % targets.length];
        const a = Math.atan2(t.y - p.y, t.x - p.x) + (i >= targets.length ? (i - targets.length + 1) * 0.15 : 0);
        run.shots.push({ kind: "bolt", x: p.x, y: p.y, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, dmg, pierce: w.pierce, life: 1.4, r: 3, hit: [] });
      }
      events.push("shoot");
    } else if (id === "shards") {
      const face = Math.atan2(p.fy, p.fx);
      for (let i = 0; i < w.count; i++) {
        const ring = w.spread >= Math.PI * 2;
        const a = ring ? face + (i / w.count) * w.spread : face + (w.count === 1 ? 0 : (i / (w.count - 1) - 0.5) * w.spread);
        run.shots.push({ kind: "shard", x: p.x, y: p.y, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, dmg, pierce: w.pierce, life: w.life, r: 3, hit: [] });
      }
      events.push("shoot");
    } else if (id === "storm") {
      const visible = run.enemies.filter((e) => e.hp > 0 && onScreen(run, e));
      if (!visible.length) {
        run.cooldowns[id] = 0;
        continue;
      }
      for (let k = 0; k < w.strikes && visible.length; k++) {
        let target = visible.splice(Math.floor(run.rng() * visible.length), 1)[0];
        const points = [{ x: target.x, y: target.y - 60 }];
        const struck = new Set();
        for (let j = 0; j <= w.chain && target; j++) {
          struck.add(target);
          points.push({ x: target.x, y: target.y });
          hit(run, target, dmg, events);
          let next = null;
          let best = 60 * 60;
          forEnemiesNear(run, target.x, target.y, 60, (e) => {
            const d = (e.x - target.x) ** 2 + (e.y - target.y) ** 2;
            if (!struck.has(e) && d < best) {
              best = d;
              next = e;
            }
          });
          target = next;
        }
        run.strikes.push({ points, life: 0.25 });
      }
      events.push("zap");
    }
    run.cooldowns[id] += w.cd * s.haste;
  }
}

function moveShots(run, dt, events) {
  for (const b of run.shots) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.pierce <= 0) continue;
    forEnemiesNear(run, b.x, b.y, b.r, (e) => {
      if (b.pierce <= 0 || b.hit.includes(e.id)) return;
      b.hit.push(e.id);
      b.pierce--;
      hit(run, e, b.dmg, events, 8, { x: b.x - b.vx, y: b.y - b.vy });
    });
  }
  run.shots = run.shots.filter((b) => b.life > 0 && b.pierce > 0);
}

// ---- Enemies ----

function moveEnemies(run, dt, s, events) {
  const p = run.player;
  const ring = spawnDistance(run);
  // Never far enough to vanish while it can still be seen
  const far = Math.max(ring * 1.6, run.sight ? Math.hypot(run.sight.hw, run.sight.hh) + BIGGEST_R : 0);
  let hurt = 0;
  if (run.frozen > 0) {
    // Frozen solid: nobody moves and nobody bites
    for (const e of run.enemies) e.flash = Math.max(0, e.flash - dt);
    return;
  }
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (e.rush) {
      if (d > ring) {
        // Still coming in from past the edge of a big screen
        const step = Math.min(d - ring, RUSH * dt);
        e.x += (dx / d) * step;
        e.y += (dy / d) * step;
        continue;
      }
      e.rush = false;
    }
    // Left far behind: bring it back in front, so the pressure never drops off
    if (d > far) {
      const a = Math.atan2(p.fy, p.fx) + (run.rng() - 0.5) * 1.6;
      const sd = offScreenDistance(run, a, e.r);
      e.rush = sd > ring;
      e.x = p.x + Math.cos(a) * sd;
      e.y = p.y + Math.sin(a) * sd;
      continue;
    }
    let speed = e.speed * speedScale(run.time);
    if (e.kind === "wisp") speed *= 0.75 + 0.35 * Math.sin(run.time * 4 + e.id);
    e.x += (dx / d) * speed * dt + e.kx * dt * 8;
    e.y += (dy / d) * speed * dt + e.ky * dt * 8;
    e.kx *= Math.max(0, 1 - dt * 8);
    e.ky *= Math.max(0, 1 - dt * 8);
    e.flash = Math.max(0, e.flash - dt);
    if (d < e.r + PLAYER_R) hurt += ENEMIES[e.kind].dmg;
  }
  // Keep the crowd from collapsing into one blob: push apart enemies sharing a cell
  for (const cell of run.grid.values()) {
    for (let i = 0; i < cell.length; i++) {
      const a = cell[i];
      if (ENEMIES[a.kind].phases) continue;
      for (let j = i + 1; j < cell.length; j++) {
        const b = cell[j];
        if (ENEMIES[b.kind].phases) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (rr - d) * 0.25;
        const wa = b.r / rr; // the smaller one moves more
        a.x -= (dx / d) * push * wa;
        a.y -= (dy / d) * push * wa;
        b.x += (dx / d) * push * (1 - wa);
        b.y += (dy / d) * push * (1 - wa);
      }
    }
  }
  if (hurt) {
    p.hp -= hurt * dmgScale(run.time) * dt;
    p.hurt = 0.15;
    events.push("hurt");
  }
}

// ---- Pickups ----

function collect(run, dt, s, events) {
  const p = run.player;
  const reach = PLAYER_R + 3;
  for (const g of run.gems) {
    const dx = p.x - g.x;
    const dy = p.y - g.y;
    const d = Math.hypot(dx, dy);
    if (d < s.magnet) g.pull = true;
    if (g.pull) {
      // A Lodestone's pull is a rush, quicker the farther the gem has to come
      const v = g.vac ? Math.max(220, d * 3) : Math.max(120, 260 - d);
      g.x += (dx / (d || 1)) * Math.min(d, v * dt);
      g.y += (dy / (d || 1)) * Math.min(d, v * dt);
    }
    if (d < reach) {
      g.taken = true;
      run.xp += g.v;
      events.push("gem");
    }
  }
  run.gems = run.gems.filter((g) => !g.taken);
  for (const h of run.hearts) {
    if (Math.hypot(p.x - h.x, p.y - h.y) < s.magnet * 0.6) {
      h.taken = true;
      p.hp = Math.min(s.maxHp, p.hp + 30);
      events.push("heal");
    }
  }
  run.hearts = run.hearts.filter((h) => !h.taken);
  for (const c of run.coinDrops) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d < s.magnet || c.pull) {
      const v = c.pull ? Math.max(220, d * 3) : 180;
      c.x += (dx / (d || 1)) * Math.min(d, v * dt);
      c.y += (dy / (d || 1)) * Math.min(d, v * dt);
    }
    if (d < reach) {
      c.taken = true;
      run.coins += c.v;
      events.push("coin");
    }
  }
  run.coinDrops = run.coinDrops.filter((c) => !c.taken);
  for (const c of run.chests) {
    if (Math.hypot(p.x - c.x, p.y - c.y) < PLAYER_R + 10) {
      c.taken = true;
      run.coins += c.coins;
      run.pendingLevels++;
      events.push("chest");
    }
  }
  run.chests = run.chests.filter((c) => !c.taken);
  const items = run.items;
  run.items = items.filter((it) => Math.hypot(p.x - it.x, p.y - it.y) >= PLAYER_R + 8);
  for (const it of items) if (!run.items.includes(it)) useItem(run, it.kind, events);
  while (run.xp >= xpFor(run.level + run.pendingLevels)) {
    run.xp -= xpFor(run.level + run.pendingLevels);
    run.pendingLevels++;
  }
}

// ---- Level-ups ----

// Every choice the player could be offered now
export function offerPool(run) {
  const pool = [];
  const nWeapons = Object.keys(run.weapons).length;
  const nPassives = Object.keys(run.passives).length;
  for (const id of Object.keys(WEAPONS)) {
    const lvl = run.weapons[id] ?? 0;
    if (canEvolve(run, id)) pool.push({ kind: "evolve", id, level: EVOLVED });
    else if (lvl ? lvl < MAX_LEVEL : nWeapons < MAX_WEAPONS) pool.push({ kind: "weapon", id, level: lvl + 1 });
  }
  for (const id of Object.keys(PASSIVES)) {
    const lvl = run.passives[id] ?? 0;
    if (lvl ? lvl < MAX_LEVEL : nPassives < MAX_PASSIVES) pool.push({ kind: "passive", id, level: lvl + 1 });
  }
  return pool;
}

export function makeOffers(run) {
  const pool = offerPool(run);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(run.rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // An evolution that is ready always makes it onto the cards
  pool.sort((a, b) => (b.kind === "evolve") - (a.kind === "evolve"));
  return pool.length ? pool.slice(0, OFFER_COUNT) : [{ kind: "heal", id: "heal", level: 0 }];
}

// Which card a seasoned player would take, and why. Scores each offer:
// evolutions first, then finishing a weapon whose partner you hold, then the
// partner passive for a weapon you have, then filling empty weapon slots.
export function scoreOffer(run, offer) {
  const s = stats(run);
  const hurt = run.player.hp / s.maxHp < 0.35;
  const nWeapons = Object.keys(run.weapons).length;
  if (offer.kind === "evolve") return { score: 100, why: "Evolves into something far stronger" };
  if (offer.kind === "heal") return { score: 10, why: "Nothing left to learn: take the health" };
  if (offer.kind === "weapon") {
    const w = WEAPONS[offer.id];
    const partner = PASSIVES[w.evolve.with].name;
    if (offer.level === 1) {
      if (nWeapons < 2) return { score: 55, why: "A second weapon covers far more ground" };
      if (nWeapons < 3) return { score: 38, why: "Fills an empty weapon slot" };
      return { score: 22, why: "Your last weapon slot" };
    }
    const hasPartner = (run.passives[w.evolve.with] ?? 0) > 0;
    if (offer.level === MAX_LEVEL && hasPartner) return { score: 80, why: `Maxes it, and you have ${partner}: it can evolve next` };
    if (hasPartner) return { score: 50 + offer.level * 3, why: `Heading for ${w.evolve.name} (you have ${partner})` };
    return { score: 36 + offer.level * 3, why: offer.level === MAX_LEVEL ? "Maxes out a weapon you rely on" : "Levels up a weapon you already use" };
  }
  const p = PASSIVES[offer.id];
  // A passive that is the missing half of an evolution
  const partnerOf = Object.keys(run.weapons).find((id) => WEAPONS[id].evolve.with === offer.id);
  if (offer.level === 1 && partnerOf) {
    const lvl = run.weapons[partnerOf];
    return { score: 44 + lvl * 6, why: `Needed to evolve ${WEAPONS[partnerOf].name} into ${WEAPONS[partnerOf].evolve.name}` };
  }
  if (hurt && (offer.id === "heart" || offer.id === "regrow")) return { score: 60, why: "You're low on health" };
  const base = { might: 30, haste: 28, heart: 22, regrow: 20, boots: 18, magnet: 16 }[offer.id] ?? 18;
  return { score: base - (offer.level - 1) * 2, why: offer.level === 1 ? `${p.about}, for every weapon` : `More ${p.name.toLowerCase()}: ${p.about}` };
}

export function recommend(run, offers = run.offers) {
  if (!offers?.length) return null;
  let best = 0;
  const scored = offers.map((o) => scoreOffer(run, o));
  scored.forEach((x, i) => x.score > scored[best].score && (best = i));
  return { index: best, why: scored[best].why };
}

// Swap the cards for a fresh draw, if the run has a reroll left
export function reroll(run) {
  if (!run.offers || run.rerolls <= 0) return false;
  run.rerolls--;
  run.offers = makeOffers(run);
  return true;
}

export function choose(run, index) {
  const offer = run.offers?.[index];
  if (!offer) return false;
  if (offer.kind === "weapon" || offer.kind === "evolve") run.weapons[offer.id] = offer.level;
  else if (offer.kind === "passive") {
    run.passives[offer.id] = offer.level;
    if (offer.id === "heart") run.player.hp += 20;
  } else run.player.hp = Math.min(stats(run).maxHp, run.player.hp + HEAL_CHOICE);
  run.level++;
  run.pendingLevels--;
  run.offers = run.pendingLevels > 0 ? makeOffers(run) : null;
  return true;
}

// ---- One step ----

// `move` is the stick: {x, y} with length up to 1. While a level-up choice is
// waiting the night stands still.
export function update(run, dt, move = { x: 0, y: 0 }) {
  const events = [];
  if (run.over || run.offers) return events;
  const s = stats(run);
  const p = run.player;
  run.time += dt;

  const len = Math.hypot(move.x, move.y);
  if (len > 0.05) {
    const k = Math.min(1, len) / len;
    p.x += move.x * k * s.speed * dt;
    p.y += move.y * k * s.speed * dt;
    p.fx = move.x / len;
    p.fy = move.y / len;
  }
  p.hurt = Math.max(0, p.hurt - dt);
  run.frozen = Math.max(0, run.frozen - dt);
  run.flash = Math.max(0, run.flash - dt);
  if (run.notice && (run.notice.life -= dt) <= 0) run.notice = null;
  p.hp = Math.min(s.maxHp, p.hp + s.regen * dt);

  spawn(run, dt, events);
  run.grid = buildGrid(run.enemies);
  moveEnemies(run, dt, s, events);
  run.grid = buildGrid(run.enemies);
  fireWeapons(run, dt, s, events);
  moveShots(run, dt, events);
  run.enemies = run.enemies.filter((e) => e.hp > 0);
  run.grid = null;
  collect(run, dt, s, events);

  for (const n of run.numbers) {
    n.life -= dt;
    n.y -= 18 * dt;
  }
  run.numbers = run.numbers.filter((n) => n.life > 0);
  for (const st of run.strikes) st.life -= dt;
  run.strikes = run.strikes.filter((st) => st.life > 0);

  if (p.hp <= 0 && run.revives > 0) {
    // Second Life: back up at half health, and the crowd close by is blown away
    run.revives--;
    p.hp = s.maxHp / 2;
    run.grid = buildGrid(run.enemies);
    forEnemiesNear(run, p.x, p.y, 90, (e) => {
      if (e.kind === "boss") hit(run, e, e.maxHp * 0.1, events, 0, p, true);
      else kill(run, (e.hp = 0, e), events);
    });
    run.grid = null;
    run.enemies = run.enemies.filter((e) => e.hp > 0);
    events.push("revive");
  } else if (p.hp <= 0) {
    p.hp = 0;
    run.over = "dead";
    events.push("dead");
  } else if (run.time >= RUN_LENGTH) {
    run.time = RUN_LENGTH;
    run.over = "dawn";
    events.push("dawn");
  } else if (run.pendingLevels > 0) {
    run.offers = makeOffers(run);
    events.push("level");
  }
  return events;
}

export function formatClock(seconds) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Coins a finished run pays: what was picked up, plus a little for every minute
// survived and a bonus for reaching dawn, all raised by Greed
export function runCoins(run) {
  const base = run.coins + Math.floor(run.time / 60) * 3 + (run.over === "dawn" ? 60 : 0);
  return Math.round(base * (1 + (run.perks?.greed ?? 0) * 0.15));
}
