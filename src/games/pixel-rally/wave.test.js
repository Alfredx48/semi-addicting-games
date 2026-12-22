import { it, expect, vi, afterEach } from "vitest";
import { Match } from "./engine";
import { C, comboBonus } from "./config";
import { powers, activate, items, updateShot } from "./powers";
import { selectWave, wave, clearPath, pickupScale } from "./distribution";
import { paddleHalf, collide, shieldReach } from "./physics";
import { indicators } from "./render";
import { snapshot, acceptFrame } from "./online";
const ids = powers.map((d) => d.id);
const make = (enabled = ids) => new Match("local", { target: 3, enabled, replay: true }, vi.fn(), vi.fn());
function game(enabled = []) {
  const g = make(enabled);
  g.phase = "play";
  g.clock = 3;
  Object.assign(g.balls[0], { owner: 0, dx: 1, dy: 0 });
  return g;
}
const step = (g, ticks) => {
  for (let j = 0; j < ticks; j++) g.step();
};
afterEach(() => vi.restoreAllMocks());
it("runs the wave clock only during active play and clears stale pickups", () => {
  const g = make(),
    old = g.items;
  expect(g.waves).toBe(1);
  step(g, 360);
  expect(g.respawn).toBe(C.waveSeconds);
  g.paused = true;
  step(g, 300);
  expect(g.waves).toBe(1);
  g.paused = false;
  g.phase = "play";
  g.balls[0].hold = "sticky";
  g.balls[0].wait = 10;
  step(g, 779);
  expect(g.items).toBe(old);
  const p = g.players[0];
  Object.assign(p, { shield: 3, combo: 3, queue: ["corner"] });
  step(g, 1);
  expect(g.waves).toBe(2);
  expect(g.items.some((o) => old.includes(o))).toBe(false);
  expect(p.shield).toBeGreaterThan(2);
  expect(p.combo).toBe(3);
  expect(p.queue).toEqual(["corner"]);
  g.scoreGoal(1, g.balls[0]);
  step(g, 90);
  expect(g.phase).toBe("replay");
  expect(g.waves).toBe(2);
  g.skip();
  expect(g.waves).toBe(3);
  expect(g.respawn).toBe(6.5);
});
it("prevents invisible pickups from triggering during a transition", () => {
  const g = game(),
    b = g.balls[0],
    o = { x: b.x, y: b.y, born: g.clock, expires: g.clock + 6.5, id: "tiny" };
  g.items = [o];
  items(g, b, C.step);
  expect(g.items).toHaveLength(1);
  expect(pickupScale(o, o.expires)).toBe(0);
  g.clock += 0.2;
  items(g, b, C.step);
  expect(g.items).toHaveLength(0);
});
it("supports every pool size including empty and legendary-only", () => {
  const g = game();
  step(g, 900);
  expect(g.waves).toBe(0);
  for (let n = 1; n <= 28; n++) {
    const pool = powers.slice(0, n),
      s = selectWave(pool);
    expect(s.length).toBeGreaterThanOrEqual(2);
    expect(s.every((d) => pool.includes(d))).toBe(true);
    if (n >= 2) expect(new Set(s).size).toBe(s.length);
  }
  for (const id of ["magnet", "mega"]) expect(make([id]).items.map((o) => o.id)).toEqual([id, id]);
});
it("is deterministic and protects the legendary floor and ceiling rolls", () => {
  const rand = vi.spyOn(Math, "random").mockReturnValue(0.99);
  const small = selectWave(powers);
  expect(small.length).toBe(2);
  expect(small.every((o) => o.chance >= 0.2)).toBe(true);
  expect(selectWave(powers)).toEqual(small);
  rand.mockReturnValue(0);
  const large = selectWave(powers);
  expect(large.length).toBe(13);
  expect(large.filter((d) => d.rarity === "Legendary")).toHaveLength(2);
});
it("avoids multiple incoming trajectories on an extended court", () => {
  const g = game(ids);
  g.w = 2000;
  g.balls.push({ ...g.ball(), x: 1690, dx: -1, dy: 0 });
  for (let i = 0; i < 30; i++) {
    wave(g);
    for (const o of g.items) expect(g.balls.every((b) => clearPath(b, o.x, o.y))).toBe(true);
  }
});
it("composes Shrink, damage, shield reach and restoration", () => {
  const g = game(),
    b = g.balls[0],
    p = g.players[1];
  activate(g, b, "shrink");
  expect(p.shrink).toBe(5);
  expect(activate(g, b, "shrink")).toBe(false);
  step(g, 32);
  expect(paddleHalf(p)).toBeCloseTo(29.7);
  expect(shieldReach(p)).toBeCloseTo(65.7);
  p.broken = 0.25;
  expect(paddleHalf(p)).toBe(12);
  step(g, 31);
  expect(paddleHalf(p)).toBeCloseTo(29.7);
  p.shrink = C.step;
  p.broken = 1;
  g.step();
  expect(paddleHalf(p)).toBe(12);
  p.broken = 0;
  expect(paddleHalf(p)).toBe(55);
});
it("uses the shrunk body for movement, edges, rear, front and swords", () => {
  const g = game(),
    p = g.players[0],
    b = g.balls[0];
  p.shrink = 4;
  p.y = p.target = 30;
  g.step();
  expect(p.y).toBe(30);
  p.y = p.target = 250;
  Object.assign(b, { x: 88, y: 299, dx: -1, dy: 0 });
  collide(g, b);
  expect(b.dx).toBe(-1);
  b.y = 250;
  collide(g, b);
  expect(b.dx).toBe(1);
  b.x = 42;
  collide(g, b);
  expect(b.dx).toBe(-1);
  Object.assign(b, { x: 88, y: 320 });
  p.swords = 1;
  collide(g, b);
  expect(b.dx).toBeGreaterThan(0);
  expect(b.bonus).toBe(1.5);
});
it("expands back to normal beside a ball without trapping or scoring a return", () => {
  const g = game(),
    p = g.players[0],
    b = g.balls[0];
  p.shrink = 0.18;
  Object.assign(b, { x: 65, y: 205, dx: 0, dy: -1, base: 80 });
  step(g, 23);
  expect(paddleHalf(p)).toBe(55);
  expect(b.y).toBeLessThanOrEqual(181);
  expect(g.hits).toBe(0);
});
it("handles pre and post-contact timing, independent streaks, and a capped noncompounding multiplier", () => {
  const g = game(),
    b = g.balls[0],
    p = g.players[0];
  for (let n = 1; n <= 12; n++) {
    g.clock += 1;
    p.cool = 0;
    if (n % 2) g.tap(0);
    g.hit(b, 0);
    if (!(n % 2)) {
      g.clock += 0.1;
      g.tap(0);
    }
    expect(p.combo).toBe(n);
    expect(b.bonus).toBeCloseTo(1.5 * (1 + Math.min(0.2, (n - 1) * 0.025)));
    updateShot(g, b, C.step);
    expect(b.speed).toBeLessThanOrEqual(C.max);
    g.hit(b, 1);
    expect(p.combo).toBe(n);
  }
  expect(comboBonus(12)).toBe(0.2);
  expect(g.totals[0]).toMatchObject({ bestCombo: 12, perfect: 12, boosts: 12, attempts: 12 });
  g.hit(b, 0);
  step(g, 14);
  expect(p.combo).toBe(12);
  step(g, 1);
  expect(p.combo).toBe(0);
});
it("excludes rear contacts, arm, shield, mini shots and decoys", () => {
  const g = game(),
    b = g.balls[0],
    p = g.players[0];
  p.combo = 3;
  Object.assign(b, { x: 42, dx: 1 });
  g.tap(0);
  collide(g, b);
  g.hit(b, 0, false, true);
  g.hit(b, 0, false, false, true);
  g.hit({ ...b, mini: true }, 0);
  g.hit({ ...b, fake: true }, 0);
  expect(p.combo).toBe(3);
  expect(g.totals[0].perfect).toBe(0);
});
it("prevents a single tap from advancing multiple split balls and clears combos only once on scoring", () => {
  const g = game(),
    b = g.balls[0];
  activate(g, b, "split");
  g.tap(0);
  g.hit(b, 0);
  g.hit(g.balls[1], 0);
  g.tap(0);
  expect(g.players[0].combo).toBe(1);
  g.history.record(g);
  g.scoreGoal(1, b);
  step(g, 80);
  expect(g.players[0].combo).toBe(0);
  expect(g.totals[0].bestCombo).toBe(1);
  expect(g.history.frames[0].players[0].combo).toBe(1);
});
it("syncs the full wave, shrink and combo counters from the host", () => {
  const g = game(ids),
    guest = game(),
    b = g.balls[0];
  vi.spyOn(Math, "random").mockReturnValue(0.001);
  g.items = selectWave(powers).map((d) => ({ id: d.id, x: 150, y: 60, born: 0, expires: 6.5 }));
  activate(g, b, "shrink");
  g.tap(0);
  g.hit(b, 0);
  expect(acceptFrame(guest, structuredClone(snapshot(g)))).toBe(true);
  expect(guest.items).toHaveLength(13);
  expect(guest.players[0].combo).toBe(1);
  expect(guest.players[1].shrink).toBe(5);
  expect(guest.totals[0].bestCombo).toBe(1);
});
it("auto-releases sticky after three seconds even when the catch window expires", () => {
  const g = game(),
    b = g.balls[0];
  activate(g, b, "sticky");
  expect(g.players[0].sticky).toBe(4);
  g.players[0].sticky = 0.1;
  g.hit(b, 0);
  step(g, 359);
  expect(b.hold).toBe("sticky");
  step(g, 2);
  expect(b.hold).toBeFalsy();
});
it("prioritizes the pending split contact and caps boosted Fireball at maximum speed", () => {
  const g = game(),
    b = g.balls[0],
    p = g.players[0];
  activate(g, b, "split");
  const second = g.balls[1];
  g.hit(b, 0, true);
  Object.assign(p, { combo: 8, fire: 3 });
  second.base = C.max * 0.76;
  g.hit(second, 0);
  g.tap(0);
  updateShot(g, second, C.step);
  expect(second.speed).toBe(C.max);
  expect(second.combo).toBe(9);
  expect(b.boosted).toBe(false);
  p.cool = 0;
  g.tap(0);
  g.hit(b, 0, false, true);
  expect(p.boostCombo).toBe(0);
  expect(p.combo).toBe(9);
});
it.each([0, 1])("targets the latest Sticky split catch regardless of ball order (%i)", (first) => {
  const g = game(),
    b = g.balls[0],
    p = g.players[0];
  activate(g, b, "split");
  activate(g, b, "sticky");
  const a = g.balls[first],
    latest = g.balls[1 - first];
  p.combo = 4;
  g.hit(a, 0);
  step(g, 6);
  g.hit(latest, 0);
  g.tap(0);
  expect(p.combo).toBe(5);
  expect(g.totals[0]).toMatchObject({ perfect: 1, boosts: 1 });
  expect(a.boosted).toBe(false);
  expect(latest.boosted).toBe(true);
  step(g, 80);
  g.tap(0);
  expect(latest.wait).toBe(0);
  expect(a.wait).toBeGreaterThan(0);
  expect(g.totals[0].boosts).toBe(1);
});
it("closes an overlapping split window once when neither contact was boosted", () => {
  const g = game(),
    b = g.balls[0],
    p = g.players[0];
  activate(g, b, "split");
  p.combo = 4;
  g.hit(b, 0);
  step(g, 6);
  g.hit(g.balls[1], 0);
  step(g, 14);
  expect(p.combo).toBe(4);
  step(g, 1);
  expect(p.combo).toBe(0);
});
it.each([true, false])("uses identical grazing pickup boundaries with reduced motion %s", (motion) => {
  const g = game(),
    b = g.balls[0];
  g.options.motion = motion;
  g.clock = 0;
  g.items = [{ id: "shrink", x: b.x, y: b.y + 33, phase: Math.PI / 2 }];
  items(g, b, C.step);
  expect(g.items.length).toBe(1);
  g.items[0].y = b.y + 35;
  g.items[0].phase = -Math.PI / 2;
  items(g, b, C.step);
  expect(g.players[1].shrink).toBe(C.shrinkSeconds);
});
it("separates remaining seconds from charges and queued powers, including damage timers", () => {
  const g = game();
  Object.assign(g.players[0], { shrink: 2.5, broken: 1, stun: 1.25, fire: 2, queue: ["boom"] });
  expect(indicators(g)[0]).toEqual([
    { id: "shrink", value: 3, remaining: 0.5 },
    { id: "stun", value: 2, remaining: 0.5 },
    { id: "rocket", value: 1, remaining: 0.5 },
    { id: "fire", value: "×2", remaining: null },
    { id: "boom", value: "Q1", remaining: null },
  ]);
});
