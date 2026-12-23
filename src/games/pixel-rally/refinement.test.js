import { it, expect, vi, afterEach } from "vitest";
import { Match } from "./engine";
import { C } from "./config";
import { powers, activate } from "./powers";
import { selectWave, spacing, wave } from "./distribution";
import { activeCount } from "./compatibility";
import { collide, cpu } from "./physics";
import { snapshot, acceptFrame } from "./online";
const all = powers.map((p) => p.id);
function game(enabled = [], replay = false) {
  const g = new Match("local", { target: 2, enabled, replay, cpu: 1 }, vi.fn(), vi.fn());
  g.phase = "play";
  Object.assign(g.balls[0], { owner: 0, dx: 1, dy: 0 });
  return g;
}
const advance = (g, n) => {
  for (let i = 0; i < n; i++) g.step();
};
afterEach(() => vi.restoreAllMocks());
it("distributes unique, separated starting pickups and respects ball clearance", () => {
  let seed = 2;
  vi.spyOn(Math, "random").mockImplementation(() => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296);
  const g = game(all);
  for (let i = 0; i < 30; i++) {
    g.reset();
    expect(g.items.length).toBeGreaterThanOrEqual(C.waveMin);
    expect(g.items.length).toBeLessThanOrEqual(C.pickupLimit);
    expect(new Set(g.items.map((o) => o.id)).size).toBe(g.items.length);
    for (const o of g.items) {
      expect(Math.min(o.x, g.w - o.x)).toBeGreaterThan(C.inset + 60);
      expect(Math.hypot(o.x - 500, o.y - 250)).toBeGreaterThanOrEqual(C.ballClearance + C.radius);
      for (const a of g.items)
        if (a !== o) expect(Math.hypot(o.x - a.x, o.y - a.y)).toBeGreaterThanOrEqual(spacing(g.items.length));
    }
  }
});
it("allows a consecutive selection without a recent-collection penalty", () => {
  const g = game(all);
  vi.spyOn(Math, "random").mockReturnValue(0.25);
  const selected = selectWave(g.pool);
  activate(g, g.balls[0], selected[0].id);
  expect(selectWave(g.pool)).toEqual(selected);
});
it("allows balanced repeats in small pools and stops if blocked", () => {
  for (const pool of [[], ["slow"], ["ice", "slow"]]) {
    const g = game(pool);
    expect(g.items.every((o) => pool.includes(o.id))).toBe(true);
    if (pool.length === 2)
      expect(Math.abs(g.items.reduce((n, o) => n + (o.id === "ice" ? 1 : -1), 0))).toBeLessThanOrEqual(1);
    if (!pool.length) expect(g.items).toHaveLength(0);
    g.items = [];
    g.balls[0].r = 2000;
    wave(g);
    expect(g.items).toHaveLength(0);
  }
});
it("stacks independent effects while preserving a spare kick through the next return", () => {
  const g = game(),
    b = g.balls[0];
  for (const id of ["curve", "split", "long", "shield", "cloud", "tiny"])
    expect(activate(g, b, id)).toBe(true);
  for (const id of ["cloud", "shield", "swarm", "tiny"]) expect(activate(g, b, id)).toBe(false);
  expect(activeCount(g)).toBe(6);
  expect(g.players[0].curve).toBe(true);
  g.hit(g.balls[1], 0);
  expect(g.balls[1].shot).toBe("curve");
  expect(g.players[0].curve).toBe(false);
  expect(g.totals[0].pickups).toBe(6);
});
it("protects a recovering player and clears pending shots between rallies", () => {
  const g = game(),
    b = g.balls[0];
  activate(g, b, "ice");
  g.players[1].ice = C.step;
  g.step();
  expect(activate(g, b, "stun")).toBe(false);
  expect(activate(g, b, "rocket")).toBe(false);
  expect(activate(g, b, "ice")).toBe(false);
  g.players[1].recovery = C.step;
  g.step();
  expect(activate(g, b, "ice")).toBe(true);
  for (const id of ["boom", "zig", "slow"]) activate(g, b, id);
  expect(g.players[0].queue).toEqual(["zig", "slow"]);
  expect(activate(g, b, "corner")).toBe(false);
  g.scoreGoal(1, b);
  g.skip();
  expect(g.players[0].queue).toEqual([]);
  expect(g.players[1].ice).toBeFalsy();
  expect(g.totals[0].goals).toBe(1);
  expect(game().totals[0].goals).toBe(0);
});
it("credits saves, boosts, bank goals and speed once and transmits both sides", () => {
  const g = game(),
    b = g.balls[0];
  Object.assign(b, { x: C.inset + C.depth + C.radius, dx: -1 });
  collide(g, b);
  g.tap(0);
  g.tap(0);
  advance(g, 5);
  expect(g.totals[0]).toMatchObject({ attempts: 2, boosts: 1, saves: 1, returns: 1, enhanced: 1 });
  expect(g.totals[0].fastest).toBeCloseTo(C.speed * C.growth * C.boost);
  g.wall(b);
  g.scoreGoal(1, b);
  g.scoreGoal(0, b);
  expect(g.totals[0].banks).toBe(1);
  expect(g.totals[1].goals).toBe(0);
  const other = game();
  const f = structuredClone(snapshot(g));
  expect(acceptFrame(other, f)).toBe(true);
  expect(other.totals).toEqual(g.totals);
  expect(other.scorerId).toBe(b.id);
  f.totals[0].boosts = Infinity;
  expect(acceptFrame(other, f)).toBe(false);
});
it("uses moving posts and the transformed radius to resolve a grazing shot", () => {
  for (const id of ["tiny", "big"]) {
    const g = game(),
      b = g.balls[0];
    activate(g, b, id);
    g.players[1].moving = 5;
    g.step();
    const edge = g.players[1].goal - C.goal + b.r;
    Object.assign(b, { x: g.w, y: edge - 0.01, dx: 1 });
    collide(g, b);
    expect(b.dx).toBe(-1);
    Object.assign(b, { x: g.w, y: edge + 0.01, dx: 1 });
    collide(g, b);
    expect(g.score).toEqual([1, 0]);
  }
});
it("records only winning replays and freezes match time during playback and pause", () => {
  const g = game([], "winning");
  advance(g, 20);
  expect(g.history.size).toBe(0);
  g.scoreGoal(1, g.balls[0]);
  advance(g, 70);
  expect(g.phase).toBe("count");
  g.phase = "play";
  advance(g, 30);
  g.paused = true;
  const seconds = g.stats.seconds;
  advance(g, 30);
  expect(g.stats.seconds).toBe(seconds);
  g.paused = false;
  g.scoreGoal(1, g.balls[0]);
  advance(g, 80);
  expect(g.phase).toBe("replay");
  const totals = structuredClone(g.totals);
  advance(g, 500);
  expect(g.stats.seconds).toBe(seconds);
  expect(g.totals).toEqual(totals);
  expect(g.finish).toHaveBeenCalledOnce();
});
it("gives a decoy the same CPU prediction as a real ball and waits between decisions", () => {
  const g = game(),
    p = g.players[1],
    b = g.balls[0];
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  g.difficulty = 3;
  b.y = 205;
  p.think = 0;
  cpu(g, C.step);
  const target = p.target;
  b.y = 330;
  cpu(g, C.step);
  expect(p.target).toBe(target);
  b.fake = true;
  b.y = 205;
  p.think = 0;
  cpu(g, C.step);
  expect(p.target).toBe(target);
  g.hit(b, 1);
  g.scoreGoal(1, b);
  expect(g.stats.rallies + g.totals[1].returns).toBe(0);
});
