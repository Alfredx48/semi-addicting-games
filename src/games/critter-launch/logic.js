// Critter Launch: the rules, with no drawing. Distances are in metres, y points up,
// and the ground is at y = 0. A launch is a "run"; cash and upgrades live in a "save"
// that carries from one launch to the next.
import { seededRandom } from "../../lib/gameLoop";

export const GOAL = 3000; // the Giant Carrot
export const GRAVITY = 18;
export const DRAG = 0.0011;
export const CANNON_X = 0;
export const CANNON_Y = 2;
export const MIN_ANGLE = 12;
export const MAX_ANGLE = 78;
export const SWEET = [40, 48]; // a shot inside this band gets a power bonus
export const SWEET_BONUS = 1.12;
export const STOP_SPEED = 0.6;

export const UPGRADES = [
  { id: "cannon", label: "Bigger cannon", about: "Launches harder", base: 30, max: 8 },
  { id: "helmet", label: "Bouncy helmet", about: "Keeps more speed on each bounce", base: 25, max: 6 },
  { id: "wings", label: "Glider wings", about: "Falls slower and floats farther", base: 45, max: 6 },
  { id: "rocket", label: "Pocket rocket", about: "Hold to burn fuel in the air", base: 70, max: 6 },
  { id: "lucky", label: "Lucky clover", about: "More springs and birds, less mud", base: 55, max: 5 },
];
export const UPGRADE_IDS = UPGRADES.map((u) => u.id);

export function newSave() {
  return {
    cash: 0,
    best: 0,
    launches: 0,
    reachedGoal: false,
    levels: Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])),
  };
}

export function upgradeCost(id, level) {
  const u = UPGRADES.find((x) => x.id === id);
  return Math.round((u.base * Math.pow(1.6, level)) / 5) * 5;
}

export function canBuy(save, id) {
  const u = UPGRADES.find((x) => x.id === id);
  const level = save.levels[id];
  return level < u.max && save.cash >= upgradeCost(id, level);
}

export function buy(save, id) {
  if (!canBuy(save, id)) return false;
  save.cash -= upgradeCost(id, save.levels[id]);
  save.levels[id] += 1;
  return true;
}

// What the upgrades add up to
export function stats(levels) {
  return {
    power: 30 + levels.cannon * 9,
    bounce: 0.45 + levels.helmet * 0.05, // share of falling speed kept on a bounce
    roll: 0.78 + levels.helmet * 0.025, // share of forward speed kept on a bounce
    glide: levels.wings * 0.085, // gravity cut while falling
    lift: levels.wings * 0.012, // forward speed turned into lift while falling
    fuel: levels.rocket * 0.7, // seconds of thrust
    luck: levels.lucky,
  };
}

// The cannon swings up and down on its own; this is its angle at time t (degrees)
export function aimAngle(t) {
  const swing = (Math.sin(t * 2.2 - Math.PI / 2) + 1) / 2; // 0..1, starting low
  return MIN_ANGLE + swing * (MAX_ANGLE - MIN_ANGLE);
}

export function isSweet(angle) {
  return angle >= SWEET[0] && angle <= SWEET[1];
}

// Things on the course, made in chunks ahead of the critter as it goes
//   spring:  bounces high       mud:  stops it dead       cactus: halves its speed
//   bird:    a boost in the air coin: cash
function fillChunk(run, from, to) {
  const r = run.random;
  const luck = run.stats.luck;
  let x = Math.max(from, 55);
  while (x < to) {
    x += 28 + r() * 70 - luck * 4;
    const roll = r();
    const springOdds = 0.26 + luck * 0.04;
    const mudOdds = Math.max(0.04, 0.16 - luck * 0.025);
    if (roll < springOdds) run.things.push({ kind: "spring", x, y: 0, w: 3 });
    else if (roll < springOdds + mudOdds) run.things.push({ kind: "mud", x, y: 0, w: 7 });
    else if (roll < springOdds + mudOdds + 0.14) run.things.push({ kind: "cactus", x, y: 0, w: 1.6, h: 3.5 });
    else if (roll < springOdds + mudOdds + 0.32 + luck * 0.04)
      run.things.push({ kind: "bird", x, y: 10 + r() * 45, r: 2.2, vx: -2 - r() * 3 });
    else {
      // An arc of coins
      const n = 3 + Math.floor(r() * 4);
      const y0 = 6 + r() * 40;
      for (let i = 0; i < n; i++)
        run.things.push({ kind: "coin", x: x + i * 3, y: y0 + Math.sin((i / (n - 1 || 1)) * Math.PI) * 4, r: 1.3 });
    }
  }
  if (from <= GOAL && to > GOAL) run.things.push({ kind: "carrot", x: GOAL, y: 0, w: 6 });
  run.builtTo = to;
}

export function newRun(save, { seed = (Math.random() * 2 ** 32) >>> 0 } = {}) {
  const run = {
    stats: stats(save.levels),
    random: seededRandom(seed),
    phase: "aim", // aim | flying | done
    aimTime: 0,
    angle: aimAngle(0),
    sweet: false,
    x: CANNON_X,
    y: CANNON_Y,
    vx: 0,
    vy: 0,
    fuel: 0,
    thrusting: false,
    sliding: false,
    peak: 0,
    coins: 0,
    bounces: 0,
    time: 0,
    things: [],
    builtTo: 0,
    stopReason: null,
  };
  run.fuel = run.stats.fuel;
  fillChunk(run, 0, 400);
  return run;
}

export function fire(run) {
  if (run.phase !== "aim") return false;
  const angle = run.angle;
  run.sweet = isSweet(angle);
  const speed = run.stats.power * (run.sweet ? SWEET_BONUS : 1);
  const a = (angle * Math.PI) / 180;
  run.vx = Math.cos(a) * speed;
  run.vy = Math.sin(a) * speed;
  run.phase = "flying";
  return true;
}

const overlaps = (run, t) => run.x > t.x - t.w / 2 - 0.8 && run.x < t.x + t.w / 2 + 0.8;

// Advance the run by dt seconds. `holding` is whether the button is held (rocket).
// Returns a list of events for sound and effects.
export function update(run, dt, holding = false) {
  const events = [];
  if (run.phase === "aim") {
    run.aimTime += dt;
    run.angle = aimAngle(run.aimTime);
    return events;
  }
  if (run.phase !== "flying") return events;
  run.time += dt;
  const s = run.stats;

  // Forces
  let ax = 0;
  let ay = -GRAVITY;
  run.thrusting = holding && run.fuel > 0 && !run.sliding;
  if (run.thrusting) {
    run.fuel = Math.max(0, run.fuel - dt);
    ax += 30 * Math.cos(0.5);
    ay += 30 * Math.sin(0.5) + GRAVITY * 0.4;
  }
  if (run.vy < 0 && !run.sliding) {
    ay += GRAVITY * s.glide;
    ay += Math.min(run.vx, 60) * s.lift * 4;
  }
  const speed = Math.hypot(run.vx, run.vy);
  ax -= run.vx * speed * DRAG;
  ay -= run.vy * speed * DRAG;
  run.vx += ax * dt;
  run.vy += ay * dt;
  const fromX = run.x;
  run.x += run.vx * dt;
  run.y += run.vy * dt;
  run.peak = Math.max(run.peak, run.y);

  // Keep the course built ahead
  if (run.x + 300 > run.builtTo) fillChunk(run, run.builtTo, run.builtTo + 300);

  // Things in the air
  for (const t of run.things) {
    if (t.gone) continue;
    if (t.kind === "bird") t.x += t.vx * dt;
    if (t.kind === "bird" || t.kind === "coin") {
      if (Math.hypot(run.x - t.x, run.y - t.y) < t.r + 1.2) {
        t.gone = true;
        if (t.kind === "coin") {
          run.coins += 5;
          events.push("coin");
        } else {
          run.vx += 9;
          run.vy = Math.max(run.vy, 0) + 14;
          events.push("bird");
        }
      }
    }
  }

  // The ground
  if (run.y <= 0) {
    run.y = 0;
    const under = run.things.find((t) => !t.gone && t.y === 0 && overlaps(run, t));
    if (under?.kind === "spring") {
      run.vy = Math.max(-run.vy * 1.05, 26);
      run.vx = Math.max(run.vx, 12) * 1.08;
      run.sliding = false;
      run.bounces++;
      events.push("spring");
    } else if (under?.kind === "mud") {
      run.vx *= 0.15;
      run.vy = 0;
      run.sliding = true;
      events.push("mud");
    } else if (under?.kind === "cactus" && !under.hit) {
      under.hit = true;
      run.vx *= 0.5;
      run.vy = Math.max(-run.vy * 0.3, 5);
      events.push("cactus");
    } else if (under?.kind === "carrot" && !under.hit) {
      under.hit = true;
      run.vy = Math.max(-run.vy * s.bounce, 8);
      events.push("carrot");
    } else if (!run.sliding && -run.vy > 4) {
      run.vy = -run.vy * s.bounce;
      run.vx *= s.roll;
      run.bounces++;
      events.push("bounce");
    } else {
      run.vy = 0;
      run.sliding = true;
      run.vx = Math.max(0, run.vx - (10 - s.bounce * 6) * dt);
    }
  }
  // A cactus also catches a critter rolling into it
  if (run.y < 3.5) {
    for (const t of run.things)
      if (t.kind === "cactus" && !t.hit && overlaps(run, t)) {
        t.hit = true;
        run.vx *= 0.5;
        run.vy = Math.max(run.vy, 5);
        run.sliding = false;
        events.push("cactus");
      }
  }
  if (run.x >= GOAL && !run.passedGoal) {
    run.passedGoal = true;
    events.push("goal");
  }
  for (const m of [500, 1000, 1500, 2000, 2500]) if (run.x >= m && fromX < m) events.push("milestone");

  // Done once it has slid to a stop, or after a minute and a half in the air
  if ((run.sliding && run.vx <= STOP_SPEED) || run.time > 90) {
    run.vx = 0;
    run.phase = "done";
    run.stopReason = run.time > 90 ? "time" : "stopped";
    events.push("stop");
  }
  // Drop things far behind
  if (run.things.length > 400) run.things = run.things.filter((t) => t.x > run.x - 120);
  return events;
}

export function distance(run) {
  return Math.max(0, Math.floor(run.x));
}

// What a finished launch pays, and what it does to the save
export function settle(save, run) {
  const d = distance(run);
  const record = d > save.best;
  const pay = { distance: Math.floor(d / 2.5), coins: run.coins, record: record && save.best > 0 ? 25 : 0 };
  const total = pay.distance + pay.coins + pay.record;
  const firstGoal = d >= GOAL && !save.reachedGoal;
  save.cash += total;
  save.launches += 1;
  if (record) save.best = d;
  if (d >= GOAL) save.reachedGoal = true;
  return { d, total, pay, record, firstGoal };
}
