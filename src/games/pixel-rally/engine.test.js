import { projectY, unprojectY, projectX } from "./projection";
import { describe, it, expect, vi } from "vitest";
import { Match } from "./engine";
import { C } from "./config";
import { powers, activate, items, updateShot } from "./powers";
import { collide, cpu } from "./physics";
function match() {
  const g = new Match("local", { target: 5, cpu: 1, enabled: [], replay: true }, vi.fn(), vi.fn());
  g.phase = "play";
  Object.assign(g.balls[0], { dx: 1, dy: 0, owner: 0 });
  return g;
}
function run(g, n) {
  for (let j = 0; j < n; j++) g.step();
}
describe("pickup behavior", () => {
  for (const d of powers)
    it(d.name, () => {
      const g = match(),
        b = g.balls[0],
        [p, q] = g.players;
      g.items = [{ id: d.id, x: b.x, y: b.y }];
      items(g, b, C.step);
      expect(g.items).toHaveLength(0);
      expect(g.stats.pickups).toBe(1);
      switch (d.id) {
        case "fake":
          expect(g.balls.filter((x) => !x.fake && x.decoyTarget === 1)).toHaveLength(2);
          break;
        case "swarm":
        case "mega":
          expect(g.balls.filter((x) => x.mini)).toHaveLength(d.count);
          break;
        case "split":
          expect(g.balls.filter((x) => !x.fake)).toHaveLength(3);
          break;
        case "long":
          run(g, 45);
          expect(g.w).toBeGreaterThan(1100);
          break;
        case "big":
        case "tiny":
          expect(b.r).toBe(d.id === "big" ? 30 : 6);
          g.hit(b, 1);
          expect(b.r).toBe(d.id === "big" ? 30 : C.radius);
          break;
        case "fire":
          for (let j = 0; j < 4; j++) {
            g.hit(b, 0);
            expect(b.fire).toBe(j < 3);
          }
          break;
        case "boom":
          updateShot(g, b, C.step);
          expect(b.dx).toBe(-1);
          break;
        case "slow":
        case "rush":
          updateShot(g, b, C.step);
          expect(b.speed / C.speed).toBeCloseTo(d.id === "slow" ? 0.32 : 1.25);
          break;
        case "zig":
        case "curve":
          updateShot(g, b, C.step);
          expect(b.dy).not.toBe(0);
          break;
        case "corner":
        case "power":
        case "rocket":
        case "stun":
          if (d.id === "power") expect(b.hold).toBeFalsy();
          else expect(b.hold).toBe(d.id);
          run(g, Math.ceil(120 * b.wait) + 2);
          expect(b.dx).toBeGreaterThan(0);
          expect(b.speed).toBeGreaterThan(C.speed);
          if (d.id === "corner") expect(b.x).toBeLessThan(140);
          g.hit(b, 1);
          if (d.id === "rocket") expect(q.broken).toBeGreaterThan(0);
          if (d.id === "stun") expect(q.stun).toBeGreaterThan(0);
          break;
        case "sticky":
          g.hit(b, 0);
          expect(b.hold).toBe("sticky");
          g.tap(0);
          run(g, 72);
          expect(b.hold).toBe("sticky");
          g.tap(0);
          run(g, 1);
          expect(b.hold).toBeFalsy();
          break;
        case "shield":
        case "arm":
        case "swords":
          Object.assign(b, {
            x: d.id === "swords" ? 75 : d.id === "shield" ? 100 : 23,
            y: d.id === "swords" ? 332 : 250,
            dx: -1,
          });
          collide(g, b);
          expect(b.dx).toBeGreaterThan(0);
          break;
        case "magnet":
          p.magnet = 0; // Start a fresh pull with a nearby item already on the court.
          g.items = [{ x: 620, y: 250, id: "tiny" }];
          activate(g, b, "magnet");
          items(g, b, C.step);
          expect(g.items[0].x).toBeLessThan(620);
          break;
        default:
          expect(q[d.id]).toBe(d.time);
          run(g, 20);
          expect(q[d.id]).toBeLessThan(d.time);
      }
      g.reset();
      expect(g.balls).toHaveLength(1);
      expect(g.balls[0].r).toBe(C.radius);
      expect(g.long).toBe(0);
      expect(g.players[0][d.id]).toBeFalsy();
    });
});
it("checks the post, wall and opening separately", () => {
  for (const [y, goal] of [
    [80, false],
    [170, false],
    [190, true],
  ]) {
    const g = match(),
      b = g.balls[0];
    b.x = 980;
    b.y = y;
    run(g, 8);
    expect(g.score[0]).toBe(+goal);
    if (!goal) expect(b.dx).toBe(-1);
  }
});
it("does not tunnel or double hit at maximum velocity, even when tiny", () => {
  const g = match(),
    b = g.balls[0];
  Object.assign(b, { x: 900, r: 6, base: C.max });
  run(g, 10);
  expect(g.hits).toBe(1);
  expect(b.dx).toBeLessThan(0);
});
it("boosts on either side of contact and respects cooldown", () => {
  for (const early of [true, false]) {
    const g = match(),
      b = g.balls[0];
    b.x = 900;
    if (early) g.tap(1);
    run(g, 6);
    g.tap(1);
    g.tap(1);
    expect(g.stats.boosts).toBe(1);
    expect(b.bonus).toBe(1.5);
  }
});
it("isolates replay and awards a single goal even with concurrent balls", () => {
  const g = match();
  activate(g, g.balls[0], "split");
  for (const b of g.balls) b.x = 999;
  run(g, 105);
  expect(g.phase).toBe("replay");
  g.skip();
  g.skip();
  expect(g.score).toEqual([1, 0]);
});
it("holds timers while paused, banks conflicting attacks, and permits defense", () => {
  const g = match(),
    b = g.balls[0];
  for (const key of ["boom", "power", "ice"]) activate(g, b, key);
  g.paused = true;
  run(g, 120);
  expect(g.players[1].ice).toBe(1);
  expect(b.shot).toBe("boom");
  g.hit(b, 0);
  expect(b.shot).toBe("power");
});
it("uses different CPU reaction and speed limits", () => {
  const speeds = [],
    delays = [];
  for (let i = 0; i < 4; i++) {
    const g = match();
    g.difficulty = i;
    cpu(g, 1);
    speeds.push(g.players[1].speed);
    delays.push(g.players[1].think);
  }
  expect(speeds).toEqual([270, 400, 515, 640]);
  expect(delays).toEqual([0.34, 0.23, 0.16, 0.1]);
});
it("keeps disabled games empty and cycles endless levels", () => {
  const g = match();
  run(g, 1000);
  expect(g.items.length).toBe(0);
  g.mode = "endless";
  g.phase = "goal";
  g.score = [5, 0];
  g.skip();
  run(g, 205);
  expect(g.level).toBe(2);
  expect(g.score).toEqual([0, 0]);
});

it("projects the goal and inverts mouse steering at every height", () => {
  for (const y of [0, 55, 165, 250, 335, 445, 500]) expect(unprojectY(projectY(y))).toBeCloseTo(y);
  expect(projectY(250)).toBeCloseTo(231.18, 1);
  expect(projectX(0, 0, 1000)).toBeCloseTo(70);
  expect(projectX(0, 500, 1000)).toBeCloseTo(0);
});
it("matches opening travel and supports steep banks without losing horizontal velocity", () => {
  const g = match(),
    b = g.balls[0];
  run(g, 98);
  expect(g.hits).toBe(0);
  run(g, 4);
  expect(g.hits).toBe(1);
  Object.assign(b, { x: 932, dx: 1, y: 317 });
  collide(g, b);
  expect(b.dx).toBeLessThanOrEqual(-C.minX);
  expect(b.dx).toBeGreaterThan(-0.3);
});
it("locks and releases a frozen paddle without losing steering", () => {
  const g = match();
  g.axes[1] = 1;
  activate(g, g.balls[0], "ice");
  run(g, 119);
  expect(g.players[1].y).toBe(250);
  run(g, 4);
  expect(g.players[1].y).toBeGreaterThan(250);
});
it("keeps giant size over a hit and expires at 3.75 seconds", () => {
  const g = match(),
    b = g.balls[0];
  activate(g, b, "big");
  g.hit(b, 1);
  updateShot(g, b, 3.74);
  expect(b.r).toBe(30);
  updateShot(g, b, 0.02);
  expect(b.r).toBe(C.radius);
});
it("accelerates Turtle until returned", () => {
  const g = match(),
    b = g.balls[0];
  activate(g, b, "slow");
  updateShot(g, b, 1.4);
  expect(b.speed).toBeCloseTo(C.speed * 0.32);
  updateShot(g, b, 0.25);
  expect(b.speed).toBeCloseTo(C.speed * 1.5);
  g.hit(b, 1);
  updateShot(g, b, C.step);
  expect(b.speed).toBe(b.base);
});
it("scales Long Court distance and speed together then recovers", () => {
  const g = match(),
    b = g.balls[0];
  activate(g, b, "long");
  run(g, 100);
  expect(g.w).toBeGreaterThan(1980);
  expect(b.speed / b.base).toBeCloseTo(1.5, 1);
  g.long = 0;
  run(g, 120);
  expect(g.w).toBeLessThan(1003);
  expect(b.speed / b.base).toBeCloseTo(1, 2);
});
it("replays the impact and net without rescoring, in both directions", () => {
  for (const i of [0, 1]) {
    const g = match(),
      b = g.balls[0];
    g.players[i].target = g.players[i].y = 70;
    b.dx = i ? 1 : -1;
    run(g, 196);
    expect(g.phase).toBe("replay");
    const last = g.history.read(0);
    expect(last.impact).toBeGreaterThan(0.4);
    expect(i ? last.balls[0].x > g.w : last.balls[0].x < 0).toBe(true);
    expect(g.history.read(g.duration).impact).toBeNull();
    run(g, Math.ceil(g.duration / C.step));
    expect(g.phase).toBe("count");
    expect(g.stats.rallies).toBe(1);
  }
});
it("accepts a shield boost either side of impact, only once", () => {
  for (const early of [true, false]) {
    const g = match(),
      b = g.balls[0];
    g.players[1].shield = 5;
    Object.assign(b, { x: 896, y: 320 });
    if (early) g.tap(1);
    collide(g, b);
    g.tap(1);
    expect(g.stats.boosts).toBe(1);
    expect(b.bonus).toBe(1.65);
  }
});

it("does not boost or defuse a grenade outside the contact window", () => {
  const g = match(),
    b = g.balls[0];
  b.shot = "stun";
  g.hit(b, 1);
  run(g, 16);
  g.tap(1);
  expect(g.stats.boosts).toBe(0);
  expect(g.players[1].stun).toBeGreaterThan(2);
});
it("does not replay when disabled, and counts one point", () => {
  const g = match();
  g.options.replay = false;
  g.players[1].y = g.players[1].target = 70;
  run(g, 196);
  expect(g.phase).toBe("count");
  expect(g.history.size).toBe(0);
  expect(g.score).toEqual([1, 0]);
});
