import { expect, it, vi } from "vitest";
import { Match } from "./engine";
import { C } from "./config";
import { activate, items, updateShot } from "./powers";
import { collide, cpu, front, paddleHalf } from "./physics";
import { snapshot, acceptFrame } from "./online";
import { indicators, render } from "./render";
import { activeCount } from "./compatibility";

function rally(mode = "local") {
  const g = new Match(mode, { target: 5, cpu: 1, enabled: [], replay: true }, vi.fn(), vi.fn());
  g.phase = "play";
  const b = g.balls[0];
  Object.assign(b, { dx: 1, dy: 0, owner: 0 });
  return { g, b, p: g.players[0], q: g.players[1] };
}

it.each([0, 1])("lets Decoy ball %i score and ends the rally once", (index) => {
  const { g, b } = rally();
  activate(g, b, "fake");
  const shot = g.balls[index];
  Object.assign(shot, { x: g.w - 1, y: 250, dx: 1, dy: 0 });
  g.step();
  g.scoreGoal(1, b);
  expect(g.scorerId).toBe(shot.id);
  expect(g.score).toEqual([1, 0]);
  expect(g.stats.goals).toBe(1);
});

it.each([0, 1])("rewards two distinct saves in either order, starting with ball %i", (first) => {
  const { g, b, q } = rally();
  activate(g, b, "fake");
  const a = g.balls[first],
    last = g.balls[1 - first];
  g.hit(a, 1);
  g.hit(a, 1);
  expect(q.grow).toBeFalsy();
  g.hit(last, 1);
  g.step();
  expect(g.balls).toEqual([last]);
  expect(indicators(g)[1]).toContainEqual(expect.objectContaining({ id: "fake", value: "×3" }));
  for (let j = 3; j > 0; j--) {
    expect(paddleHalf(q)).toBeGreaterThan(C.paddle);
    g.hit(last, 1);
  }
  expect(paddleHalf(q)).toBe(C.paddle);
});

it("supports two oversized Decoy balls alongside shield and moving goal", () => {
  const { g, b } = rally();
  for (const key of ["big", "shield", "moving"]) activate(g, b, key);
  expect(activate(g, b, "fake")).toBe(true);
  expect(activeCount(g)).toBe(5);
  expect(g.balls.map((ball) => ball.r)).toEqual([30, 30]);
});

it.each([
  ["mega", 10, 4],
  ["swarm", 5, 7],
])("replaces the normal ball with the %s volley", (id, count, r) => {
  const { g, b, q } = rally();
  activate(g, b, id);
  expect(g.balls).toHaveLength(count);
  expect(g.balls.every((ball) => ball.mini && ball.r === r)).toBe(true);
  expect(paddleHalf(q)).toBe(C.paddle * (id === "mega" ? 2 : 1));
  const guest = rally("online").g;
  expect(acceptFrame(guest, structuredClone(snapshot(g)))).toBe(true);
  expect(paddleHalf(guest.players[1])).toBe(paddleHalf(q));
  const [first, second, ...others] = g.balls;
  Object.assign(first, { dx: -1, dy: 0 });
  for (const ball of others) g.wall(ball);
  g.step();
  expect(g.balls).toEqual([second]);
  Object.assign(second, { x: g.w - front - r - 1, y: q.y, dx: 1, dy: 0 });
  g.step();
  expect(g.balls).toHaveLength(1);
  expect(g.balls[0]).toMatchObject({ r: C.radius, owner: 1, dx: -1 });
  expect(paddleHalf(q)).toBe(C.paddle);
  expect(g.hits).toBe(0);
});

it("clears linked defense and the reserve even if all shots expire", () => {
  const { g, b, q } = rally();
  activate(g, b, "mega");
  for (const ball of g.balls) ball.life = C.step;
  g.step();
  expect(g.balls).toEqual([b]);
  expect(g.volleyBall).toBeNull();
  expect(q.linked).toBe(false);
});

it("fires immediately on a clean approach toward the moving opening", () => {
  const { g, b, q } = rally();
  q.goal = 350;
  activate(g, b, "power");
  expect(b.hold).toBeFalsy();
  expect(b.y + ((g.w - b.x) * b.dy) / b.dx).toBeCloseTo(q.goal);
  updateShot(g, b, C.step);
  expect(b.speed).toBeCloseTo(C.speed * 1.75);
});
it.each([{ dx: -1 }, { speed: 240 }, { bounces: 2 }, { bounces: 1, x: 850 }])(
  "warns before a risky Power Shot %o",
  (risk) => {
    const { g, b } = rally();
    Object.assign(b, risk);
    activate(g, b, "power");
    expect(b.hold).toBe("power");
    expect(b.wait).toBe(0.5);
    expect(updateShot(g, b, 0.49)).toBe(false);
    expect(updateShot(g, b, 0.011)).toBe(true);
    expect(b.dx).toBeGreaterThan(0);
  },
);

it("Fireball on a Giant gives a single immediate boost", () => {
  const { g, b, p } = rally();
  activate(g, b, "big");
  activate(g, b, "fire");
  updateShot(g, b, C.step);
  expect(b.speed).toBeCloseTo(C.speed * 1.5);
  expect(p.fire).toBe(0);
  g.hit(b, 1);
  expect(b.bonus).toBe(1);
  expect(b.big).toBeGreaterThan(0);
});
it("Knuckleball passes through steering pickups until a wall", () => {
  const { g, b, p } = rally();
  activate(g, b, "zig");
  g.items = [{ x: b.x, y: b.y, id: "curve" }];
  items(g, b, C.step);
  expect(p.queue).toEqual([]);
  expect(g.items).toHaveLength(1);
  g.wall(b);
  items(g, b, C.step);
  expect(b.shot).toBe("curve");
});
it.each([true, false])("Sticky launches at sniper speed and bypasses Hamster (manual %s)", (manual) => {
  const { g, b } = rally();
  activate(g, b, "sticky");
  g.hit(b, 0);
  for (let j = 0; j < 73; j++) g.step();
  if (manual) g.tap(0);
  else for (let j = 0; j < 287; j++) g.step();
  g.step();
  expect(b.speed).toBeCloseTo(b.base * 2.145);
  expect(activate(g, b, "rush")).toBe(false);
  g.hit(b, 1);
  expect(activate(g, b, "rush")).toBe(true);
});
it("switches directly from 32% to 150% of boosted Turtle speed", () => {
  const { g, b } = rally();
  b.bonus = 1.25;
  activate(g, b, "slow");
  updateShot(g, b, 1.49);
  expect(b.speed).toBeCloseTo(C.speed * 1.25 * 0.32);
  updateShot(g, b, 0.01);
  expect(b.speed).toBeCloseTo(C.speed * 1.25 * 1.5);
});
it("banks a magnet wave for its original player across a change of possession", () => {
  const { g, b, p } = rally();
  const ids = ["boom", "corner", "curve", "rocket", "power", "zig", "slow"];
  g.items = ids.map((id, j) => ({ id, x: 140 + 40 * j, y: 110 }));
  activate(g, b, "magnet");
  g.hit(b, 1);
  for (let j = 0; j < 60; j++) items(g, b, C.step);
  expect(g.items).toHaveLength(0);
  expect(p.queue.slice().sort()).toEqual(ids.sort());
  expect(g.totals[0].pickups).toBe(ids.length + 1);
  expect(g.totals[1].pickups).toBe(0);
  expect(acceptFrame(rally().g, structuredClone(snapshot(g)))).toBe(true);
  g.hit(b, 0);
  expect(p.queue).toHaveLength(ids.length - 1);
  g.reset();
  expect(g.players[0].queue).toEqual([]);
});
it("blocks behind a paddle with swords, and clears an expanding Tiny Ball", () => {
  for (const x of [40, 80]) {
    const { g, b, p } = rally();
    p.swords = 4;
    Object.assign(b, { x, y: p.y + C.paddle + 11, dx: -1, dy: 0, r: 6 });
    collide(g, b);
    expect(b.dx).toBeGreaterThan(0);
    expect(b.bonus).toBe(1.5);
    expect(b.r).toBe(C.radius);
    if (x === 80) expect(b.x).toBeGreaterThan(front + b.r);
    else expect(b.x).toBe(40);
  }
});
it("denies fresh tracking information only to the flashed CPU", () => {
  const { g, b, p, q } = rally("classic");
  activate(g, b, "flash");
  q.target = 80;
  q.think = 0;
  cpu(g, C.step);
  expect(q.target).toBe(80);
  expect(p.flash).toBeFalsy();
  expect(q.flash).toBe(1.5);
});

it("selects the far post from the recalled paddle, even when picked up across the court", () => {
  const { g, b, p, q } = rally();
  b.y = 410;
  p.y = 110;
  activate(g, b, "corner");
  updateShot(g, b, 0.5);
  expect(b.aimY).toBeGreaterThan(q.goal);
  expect(b.dy).toBeGreaterThan(0);
  expect(b.speed).toBeCloseTo(C.speed * 2.145);
});

it.each([
  ["classic", false, 0, []],
  ["classic", false, 1, [0, 0, 480, 540]],
  ["endless", false, 0, []],
  ["endless", false, 1, [0, 0, 480, 540]],
  ["online", false, 0, []],
  ["online", false, 1, [0, 0, 960, 540]],
  ["online", true, 0, [0, 0, 960, 540]],
  ["online", true, 1, []],
  ["local", false, 0, [480, 0, 480, 540]],
  ["local", false, 1, [0, 0, 480, 540]],
])("limits Flashbang to the affected view in %s, guest %s, attacker %i", (mode, guest, owner, expected) => {
  const { g, b } = rally(mode);
  b.owner = owner;
  g.guest = guest;
  activate(g, b, "flash");
  g.players[owner].pulse = 0; // Isolate the flash from the pickup sprite.
  const overlays = [];
  const ctx = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop() {} }),
      fillRect(...args) {
        if (args[3] === 540) overlays.push(...args);
      },
    },
    { get: (state, key) => state[key] ?? (() => {}) },
  );
  vi.stubGlobal(
    "Path2D",
    class {
      rect() {}
    },
  );
  try {
    for (const reduced of [false, true]) {
      g.options.reduced = reduced;
      overlays.length = 0;
      render({ getContext: () => ctx, width: 960, height: 540, clientHeight: 540 }, g);
      expect(overlays).toEqual(expected);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps overlapping court timers independent on both devices and in replay", () => {
  const { g, b, p, q } = rally("online");
  const guest = rally("online").g;
  for (const id of ["long", "cloud", "dark", "moving", "flash", "shield", "arm", "swords", "sticky"])
    expect(activate(g, b, id)).toBe(true);
  expect(activeCount(g)).toBe(9);
  expect(activate(g, b, "long")).toBe(false);
  expect(activate(g, b, "cloud")).toBe(false);
  b.owner = 1;
  expect(activate(g, b, "cloud")).toBe(true);
  expect(activate(g, b, "shield")).toBe(true);
  expect(g.totals.map((t) => t.pickups)).toEqual([9, 2]);
  g.history.record(g);
  for (let i = 0; i < 181; i++) g.step();
  expect(q.flash).toBe(0);
  expect(q.dark).toBeGreaterThan(3);
  expect(q.cloud).toBeGreaterThan(3);
  expect(p.cloud).toBeGreaterThan(3);
  expect(q.moving).toBeGreaterThan(10);
  expect(g.w).toBeGreaterThan(C.width * 1.9);
  expect(acceptFrame(guest, structuredClone(snapshot(g)))).toBe(true);
  expect(indicators(guest)).toEqual(indicators(g));
  expect(g.history.read(g.history.duration).players[1].flash).toBe(1.5);
});

it.each(["rocket", "stun", "corner", "power"])(
  "launches %s with stored Fireball charges and a fiery return",
  (id) => {
    const { g, b, p } = rally();
    activate(g, b, "fire");
    expect(activate(g, b, id)).toBe(true);
    expect(b.shot).toBe(id);
    expect(p.queue).toEqual([]);
    expect(p.fire).toBe(3);
    updateShot(g, b, 0.51);
    g.hit(b, 0);
    expect(p.fire).toBe(2);
    expect(b.fire).toBe(true);
    expect(activate(g, b, id)).toBe(true);
    expect(b.shot).toBe(id);
    expect(p.fire).toBe(2);
    updateShot(g, b, 0.51);
    expect(b.speed).toBeLessThanOrEqual(C.max);
  },
);

it("switches sizes in both directions and keeps the steering effect and pickup credit", () => {
  const { g, b, p } = rally();
  for (const [id, radius] of [
    ["big", 30],
    ["tiny", 6],
    ["big", 30],
    ["tiny", 6],
  ]) {
    g.items = [{ id, x: b.x, y: b.y }];
    items(g, b, C.step);
    expect(g.items).toHaveLength(0);
    expect(b.r).toBe(radius);
    expect(b.big).toBe(id === "big" ? 3.75 : 0);
    expect(activate(g, b, id)).toBe(false);
  }
  expect(g.stats.pickups).toBe(4);
  activate(g, b, "rocket");
  expect(b.shot).toBe("rocket");
  expect(p.queue).toEqual([]);
  expect(b.r).toBe(6);
  updateShot(g, b, 0.41);
  activate(g, b, "big");
  expect(b.shot).toBe("rocket");
  expect(b.r).toBe(30);
  g.wall(b);
  expect(b.shot).toBeNull();
  expect(b.r).toBe(30);
});

it("keeps a stored Fireball charge when collecting an RPG and applies the RPG on a block", () => {
  const { g, b, p, q } = rally();
  activate(g, b, "fire");
  activate(g, b, "rocket");
  for (let i = 0; i < 150 && !q.broken; i++) g.step();
  expect(q.broken).toBeGreaterThan(0);
  expect(p.fire).toBe(3);
  expect(g.hits).toBe(1);
});

it("allows secondary defenses without letting an automatic save consume Sticky", () => {
  const { g, b, p } = rally();
  for (const id of ["shield", "arm", "swords", "sticky"]) expect(activate(g, b, id)).toBe(true);
  g.hit(b, 0, true);
  expect(b.hold).toBeFalsy();
  g.hit(b, 0, false, false, true);
  expect(b.hold).toBeFalsy();
  g.hit(b, 0, false, true);
  expect(b.hold).toBe("sticky");
  expect(p.sticky).toBeGreaterThan(0);
});

it("banks only conflicting shots from a mixed Magnet wave", () => {
  const { g, b, p, q } = rally();
  g.items = ["curve", "dark", "cloud", "arm", "shield", "fire", "rocket"].map((id) => ({
    id,
    x: b.x,
    y: b.y,
  }));
  activate(g, b, "magnet");
  items(g, b, C.step);
  expect(g.items).toHaveLength(0);
  expect(b.shot).toBe("rocket");
  expect(p.queue).toEqual(["curve"]);
  expect(q).toMatchObject({ cloud: 5, dark: 5 });
  expect(p).toMatchObject({ arm: 10, shield: 5, fire: 3 });
  expect(g.stats.pickups).toBe(8);
});

it("retains shot-specific exclusions without blocking unrelated effects", () => {
  const { g, b, p } = rally();
  activate(g, b, "zig");
  expect(activate(g, b, "power")).toBe(false);
  expect(activate(g, b, "shield")).toBe(true);
  expect(activate(g, b, "tiny")).toBe(true);
  expect(p.queue).toEqual([]);
  g.wall(b);
  activate(g, b, "rush");
  expect(activate(g, b, "arm")).toBe(false);
  expect(activate(g, b, "big")).toBe(false);
  expect(b.r).toBe(6);
});
