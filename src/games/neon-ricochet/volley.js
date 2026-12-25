import { clamp, POWERUPS } from "./engine.js";

export const W = 420,
  H = 550,
  BASE = 529;
export const levels = [
  "Open Orbit",
  "Chevron",
  "Twin Suns",
  "Diamond Mine",
  "Slipstream",
  "Star Gate",
  "Binary Code",
  "Crosswinds",
  "Afterglow",
  "Supercluster",
  "Helix",
  "The Crown",
  "Event Horizon",
  "Pulse Maze",
  "Infinite Orbit",
];

export const EXTRA_BALLS = 20;
export const boosts = {
  giant: "Fire giant balls that deal triple damage.",
  snowball: "Balls grow and hit harder with every brick they touch.",
  splitter: "Each ball splits in two on its first two hits.",
  multiball: "Fire three streams in a fan.",
  laser: "Twin beams clear two lanes along your aim.",
  fire: "Punch through bricks for 6 damage each.",
  phase: "Pass through every brick, then strike from above.",
  extra: `Add ${EXTRA_BALLS} balls for the rest of the level.`,
  bomb: "Blast nearby bricks for 3 damage on every hit.",
  storm: "Strike every brick before launch, harder on later levels.",
};
export const icons = {
  multiball: POWERUPS.multiball,
  laser: POWERUPS.laser,
  fire: POWERUPS.fire,
  giant: { name: "Wrecking Ball", color: "#c0f58b" },
  snowball: { name: "Snowball", color: "#bfe6ff" },
  splitter: { name: "Splitter", color: "#6de0ec" },
  phase: { name: "Phase Shot", color: "#b994ff" },
  extra: { name: "Extra Balls", color: "#ffda68" },
  bomb: { name: "Shockwave", color: "#ff92dc" },
  storm: { name: "Ion Storm", color: "#85ffe0" },
};

const drops = ["fire", "multiball", "bomb", "laser", "splitter", "phase", "giant", "snowball", "storm", "extra"];
// A bonus drops on the first broken brick and on every eighth after it.
export const bonusesEarned = (g) => Math.ceil(g.broken / 8);
export const bonusAt = (n) => drops[n % drops.length];

// Brick health per level, tuned with simulated games so the volleys needed rise
// steadily as the ball limit grows. Layouts that shield their upper bricks (Chevron, Helix,
// The Crown, Pulse Maze) play far harder than their health suggests.
const toughness = [10, 10, 12, 14, 14, 27, 26, 31, 32, 50, 43, 42, 80, 58, 88];

function formation(index) {
  const multiplier = toughness[index];
  const bricks = [];
  function add(x, y, angle = 0) {
    const base = 1 + Math.floor((index * 1.8 + 3) * (0.35 + ((bricks.length * 17 + index) % 23) / 24));
    const hp = base * multiplier;
    bricks.push({ x, y, c: Math.cos(angle), s: Math.sin(angle), angle, hp, max: hp, flash: 0 });
  }
  function ring(radius, count, offset, gap, x = 210, y = 212) {
    for (let i = gap; i < count; i++) {
      const a = offset + (i * 2 * Math.PI) / count;
      add(x + radius * Math.cos(a), y + radius * Math.sin(a), a);
    }
  }
  const grid = (test) => {
    for (let y = -5; y <= 5; y++)
      for (let x = -6; x <= 6; x++) {
        if (test(x, y, Math.abs(x), Math.abs(y))) add(210 + x * 29, 209 + y * 29);
      }
  };
  switch (index) {
    case 0:
      ring(61, 12, 0, 0);
      ring(126, 26, 1.15, 4);
      break;
    case 1:
      grid((x, y, a) => Math.abs(a + y) <= 1 || a + y === 5);
      break;
    case 2:
      for (const x of [110, 310]) {
        ring(85, 17, x / 100, 2, x);
        ring(41, 7, 0, 0, x);
      }
      break;
    case 3:
      grid((x, y, a, b) => [1, 3, 5, 6].includes(a + b));
      break;
    case 4:
      grid((x, y) => Math.abs(y - Math.round(2 * Math.sin(x * 0.7))) % 4 < 2);
      break;
    case 5:
      ring(53, 10, 0, 0);
      ring(108, 22, 3, 3);
      ring(168, 35, 1.35, 3);
      break;
    case 6:
      grid((x, y, a, b) => a % 3 === 0 || (b % 3 === 1 && a !== 2));
      break;
    case 7:
      grid((x, y, a, b) => Math.abs(a - b) < 2 || (!x && b > 2) || (!y && a > 2));
      break;
    case 8:
      grid((x, y, a, b) => (a * a + b * b <= 34 && a * a + b * b >= 16) || a + b <= 2);
      break;
    case 9:
      for (const x of [112, 308])
        for (const y of [113, 309]) {
          ring(82, 16, (x + y) / 90, 2, x, y);
          ring(39, 7, 0, 0, x, y);
        }
      break;
    case 10:
      grid((x, y, a) => Math.abs(a - Math.abs(4 * Math.sin(y * 0.62))) <= 1.6 || a === 6);
      break;
    case 11:
      grid((x, y, a) => y >= -4 + 2 * (a % 3) && y !== 3 && (y < 3 || a < 6));
      break;
    case 12:
      ring(42, 8, 0, 0);
      ring(87, 17, 0, 2);
      ring(132, 27, 3, 2);
      ring(179, 37, 1.5, 2);
      break;
    case 13:
      grid((x, y, a, b) => (a % 2 === 0 ? y !== (a % 4 ? 4 : -4) : b === 5 || y === 0));
      break;
    case 14:
      add(210, 212);
      for (let i = 1; i <= 5; i++) ring(37 * i, 7 * i, i * 1.5, i === 1 ? 0 : 2);
      break;
  }
  return bricks;
}

// Most balls a level lets you bank: 102 through level 5, then 60 more per level.
export const MAX_BALLS = 102;
export const maxBallsAt = (index) => MAX_BALLS + 60 * Math.max(0, index - 4);
// Balls earned per broken brick. It rises with the limit, so a full bank always
// takes about 30 to 40 bricks.
export const gainAt = (index) => 2 + 2 * Math.max(0, index - 4);
export const START_BALLS = 25;
// One more ball per level, and five on top of that from level 6, so the first
// volleys can still break the tougher bricks.
export const startAt = (index) => START_BALLS + index + 5 * Math.max(0, index - 4);

export function volleySize(g) {
  return g.ballCount * (g.power === "multiball" ? 3 : 1) + (g.power === "extra" ? EXTRA_BALLS : 0);
}

export function newBoard(index) {
  return {
    index,
    bricks: formation(index),
    angle: 0.18,
    x: W / 2,
    shots: 0,
    ballCount: startAt(index),
    maxBalls: maxBallsAt(index),
    balls: [],
    twins: [],
    phase: "aim",
    power: null,
    used: [],
    rewards: [],
    broken: 0,
    elapsed: 0,
    sparks: [],
    beams: [],
  };
}

function ball(g, offset = 0) {
  return {
    x: g.x,
    y: BASE,
    dx: Math.sin(g.angle + offset),
    dy: -Math.cos(g.angle + offset),
    radius: g.power === "giant" ? 9 : 4.5,
    hits: 0,
    ghost: g.power === "phase",
    inside: new Set(),
  };
}

// Bricks near each square of the board, so hundreds of balls stay cheap to move.
// The 27-unit margin is wider than any contact, so a ball always sees a brick
// for at least one step after leaving it.
const CELL = 30,
  COLS = W / CELL + 1,
  ROWS = Math.ceil(H / CELL);
function cellsFor(bricks) {
  const cells = Array.from({ length: COLS * ROWS }, () => []);
  for (const b of bricks) {
    if (!b.hp) continue;
    const right = Math.min(COLS - 1, Math.floor((b.x + 27) / CELL)),
      bottom = Math.min(ROWS - 1, Math.floor((b.y + 27) / CELL));
    for (let y = Math.max(0, Math.floor((b.y - 27) / CELL)); y <= bottom; y++)
      for (let x = Math.max(0, Math.floor((b.x - 27) / CELL)); x <= right; x++) cells[y * COLS + x].push(b);
  }
  return cells;
}

export function launchVolley(g) {
  if (g.phase !== "aim") return;
  g.cells = cellsFor(g.bricks);
  g.phase = "flight";
  g.shots++;
  if (g.power) {
    const reward = g.rewards.indexOf(g.power);
    if (reward >= 0) g.rewards.splice(reward, 1);
    else g.used.push(g.power);
  }
  // Extra balls also raise the ceiling, so they help on a maxed-out board too.
  if (g.power === "extra") {
    g.maxBalls += EXTRA_BALLS;
    g.ballCount += EXTRA_BALLS;
  }
  // Lock this train before any instant boost can earn balls for the next one.
  g.launchCount = g.ballCount;
  g.elapsed = g.sent = 0;
  g.landing = null;
  if (g.power === "storm") for (const b of g.bricks) damage(g, b, Math.ceil(toughness[g.index] / 2));
  if (g.power === "laser") {
    for (const offset of [-19, 19]) {
      const x = g.x + offset;
      g.beams.push({ x, angle: g.angle });
      for (const b of g.bricks) {
        if (Math.abs((b.x - x) * Math.cos(g.angle) + (b.y - BASE) * Math.sin(g.angle)) < 18) damage(g, b, b.hp);
      }
    }
  }
}

function damage(g, b, n) {
  if (!b.hp) return;
  b.hp = Math.max(0, b.hp - n);
  b.flash = 0.09;
  if (!b.hp) {
    const reward = g.broken % 8 === 0 ? bonusAt(g.broken / 8) : null;
    if (reward) g.rewards.push(reward);
    g.broken++;
    g.ballCount = Math.min(g.maxBalls, g.ballCount + gainAt(g.index));
    g.sparks.push({ x: b.x, y: b.y, time: 0.32, reward });
  }
}

const SNOW_MAX = 6;

// Move in small increments. Resolve contacts in each rotated brick's local axes.
function move(g, p) {
  p.x += 3 * p.dx;
  p.y += 3 * p.dy;
  const r = p.radius;
  if (p.x < r || p.x > W - r) {
    p.x = clamp(p.x, r, W - r);
    p.dx *= -1;
  }
  if (p.y < r) {
    p.y = r;
    p.dy = Math.abs(p.dy);
    p.ghost = false;
  }
  if (p.y >= BASE && p.dy > 0) return false;
  if (p.ghost) return true;
  for (const b of g.cells[Math.floor(p.y / CELL) * COLS + Math.floor(p.x / CELL)]) {
    if (!b.hp) continue;
    const x = p.x - b.x,
      y = p.y - b.y;
    if (Math.abs(x) > 27 || Math.abs(y) > 27) {
      if (p.inside.size) p.inside.delete(b);
      continue;
    }
    const u = x * b.c + y * b.s,
      v = y * b.c - x * b.s;
    const du = u - clamp(u, -12, 12),
      dv = v - clamp(v, -12, 12);
    const d = Math.hypot(du, dv);
    if (d >= r) {
      p.inside.delete(b);
      continue;
    }
    if (p.inside.has(b)) continue;
    if (g.power === "fire") {
      p.inside.add(b);
      damage(g, b, 6);
      continue;
    }
    if (!d) continue;
    const nx = (du * b.c - dv * b.s) / d,
      ny = (dv * b.c + du * b.s) / d;
    const dot = p.dx * nx + p.dy * ny;
    p.x += nx * (r - d);
    p.y += ny * (r - d);
    if (dot >= 0) continue;
    p.dx -= 2 * dot * nx;
    p.dy -= 2 * dot * ny;
    damage(g, b, g.power === "giant" ? 3 : g.power === "snowball" ? Math.min(SNOW_MAX, 1 + p.hits) : 1);
    p.hits++;
    if (g.power === "snowball") p.radius = Math.min(9, p.radius + 0.75);
    if (g.power === "splitter" && p.hits <= 2) {
      // The twin leaves at an angle. Two rounds of splits turn one ball into four.
      g.twins.push({
        ...p,
        dx: p.dx * Math.cos(0.5) - p.dy * Math.sin(0.5),
        dy: p.dy * Math.cos(0.5) + p.dx * Math.sin(0.5),
        inside: new Set(),
      });
    }
    if (g.power === "bomb")
      for (const other of g.bricks) {
        if (other !== b && Math.hypot(other.x - b.x, other.y - b.y) < 58) damage(g, other, 3);
      }
    break;
  }
  return true;
}

// Track the first ball of each stream while the entire volley changes the board.
export function guide(g) {
  const copy = {
    ...g,
    bricks: g.bricks.map((b) => ({ ...b })),
    balls: [],
    twins: [],
    used: [],
    rewards: [...g.rewards],
    beams: [],
    sparks: [],
  };
  launchVolley(copy);
  const paths = [];
  let leads;
  for (let step = 0; step < 300 && copy.phase === "flight"; step++) {
    tick(copy);
    if (!leads) {
      leads = [...copy.balls];
      for (const p of leads) paths.push([]);
    }
    if (!leads.some((p) => copy.balls.includes(p))) break;
    leads.forEach((p, i) => {
      if (copy.balls.includes(p)) paths[i].push([p.x, p.y]);
    });
  }
  return paths;
}

export function recall(g) {
  if (g.phase !== "flight") return;
  g.x = clamp(g.landing ?? g.x, 24, W - 24);
  g.phase = g.bricks.some((b) => b.hp) ? "aim" : "clear";
  g.balls = [];
  g.sparks = [];
  for (const b of g.bricks) b.flash = 0;
  g.beams = [];
  g.power = g.phase === "aim" ? (g.rewards[0] ?? null) : null;
}

// One tick is 1/180 second, independent of display refresh rate.
export function tick(g) {
  if (g.phase !== "flight") return;
  g.elapsed++;
  if (g.elapsed > 70) g.beams = [];
  // Up to 102 balls leave six ticks apart. Bigger volleys pack closer together, so
  // even 702 balls are away in under seven seconds.
  const n = g.launchCount,
    big = Math.max(0, n - MAX_BALLS);
  if (g.sent < n && (big ? g.sent * (510 + n) < g.elapsed * n : g.sent * 6 < g.elapsed)) {
    g.sent++;
    g.balls.push(ball(g));
    if (g.power === "multiball") g.balls.push(ball(g, -0.075), ball(g, 0.075));
  }
  for (const b of g.bricks) b.flash = Math.max(0, b.flash - 1 / 180);
  g.sparks = g.sparks.filter((s) => (s.time -= 1 / 180) > 0);
  g.balls = g.balls.filter((p) => {
    if (move(g, p)) return true;
    g.landing ??= p.x;
    return false;
  });
  if (g.twins.length) g.balls.push(...g.twins.splice(0));
  if (!g.bricks.some((b) => b.hp) || (g.sent === g.launchCount && !g.balls.length) || g.elapsed >= 2160 + big)
    recall(g);
}
