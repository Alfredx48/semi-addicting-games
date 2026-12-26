import { activeCount } from "./compatibility";
import { it, expect, vi } from "vitest";
import { Match } from "./engine";
import { front, rear, collide, dir, face } from "./physics";
import { C } from "./config";
import { activate, powers } from "./powers";
import { snapshot, acceptFrame } from "./online";

function setup(i, y = 250, r = C.radius, speed = C.speed) {
  const g = new Match("local", { target: 1, enabled: [], replay: true }, vi.fn(), vi.fn());
  g.phase = "play";
  const b = g.balls[0],
    p = g.players[i],
    s = dir(i);
  p.y = p.target = y;
  const x = (d) => (i ? g.w - d : d);
  Object.assign(b, {
    owner: 1 - i,
    x: x(r + 1),
    y,
    dx: s,
    dy: 0,
    base: speed,
    speed,
    r,
    big: r === 30 ? 3.75 : 0,
  });
  return { g, b, p, s, x };
}
function advance(g, n) {
  for (let j = 0; j < n; j++) g.step();
}
for (const i of [0, 1]) {
  const side = i ? "right" : "left";
  it(side + " front preserves the timed offensive return", () => {
    const { g, b, s, x } = setup(i);
    b.x = x(front + b.r);
    b.dx = -s;
    g.tap(i);
    collide(g, b);
    collide(g, b);
    expect(b.dx).toBe(s);
    expect(g.totals[i]).toMatchObject({ returns: 1, saves: 1, boosts: 1 });
  });
  for (const r of [6, 14, 21, 30])
    for (const speed of [185, 490, 1580]) {
      it(
        side + " rear radius " + r + " at " + speed + " preserves momentum without an offensive return",
        () => {
          const { g, b, s, x, p } = setup(i, 250, r, speed);
          p.fire = 2;
          p.sticky = 4;
          g.tap(i);
          for (let j = 0; j < 100 && b.dx === s; j++) g.step();
          expect(b.dx).toBe(-s);
          expect(x(b.x) + r).toBeLessThanOrEqual(rear(g));
          expect(b.speed).toBe(speed);
          expect(b.dy).toBe(0);
          expect(p.fire).toBe(2);
          expect(b.hold).toBeFalsy();
          expect(g.totals[i]).toMatchObject({ returns: 0, boosts: 0, saves: 0, enhanced: 0 });
          advance(g, 60);
          expect(g.score[1 - i]).toBe(1);
          expect(g.side).toBe(i);
          expect(g.scorerId).toBe(b.id);
          expect(g.totals[1 - i].goals).toBe(1);
          g.scoreGoal(i, b);
          expect(g.stats.goals).toBe(1);
        },
      );
    }
  for (const sign of [-1, 1]) {
    it(side + " cap " + sign + " reflects only the approaching normal component", () => {
      const { g, b } = setup(i);
      Object.assign(b, { x: face(g, i), y: 250 + sign * (C.paddle + b.r - 1), dx: 0.6, dy: -sign * 0.8 });
      collide(g, b);
      expect(b.dx).toBeCloseTo(0.6);
      expect(b.dy).toBeCloseTo(sign * 0.8);
      b.y -= sign;
      collide(g, b);
      expect(b.dy).toBeCloseTo(sign * 0.8);
      expect(g.hits).toBe(0);
    });
    for (const horizontal of [-1, 1])
      it(side + " corner " + horizontal + "," + sign + " reflects diagonally", () => {
        const { g, b } = setup(i);
        Object.assign(b, {
          x: face(g, i) + horizontal * (C.depth + 8),
          y: 250 + sign * (C.paddle + 8),
          dx: -horizontal * 0.8,
          dy: -sign * 0.6,
        });
        collide(g, b);
        expect(b.dx).toBeCloseTo(horizontal * 0.6);
        expect(b.dy).toBeCloseTo(sign * 0.8);
        expect(b.speed).toBe(C.speed);
        expect(
          Math.hypot(Math.abs(b.x - face(g, i)) - C.depth, Math.abs(b.y - 250) - C.paddle),
        ).toBeGreaterThanOrEqual(b.r);
      });
    it(side + " moving cap catches a ball and releases it along the rail " + sign, () => {
      const { g, p, b } = setup(i, sign < 0 ? 94 : 406, 6, 185);
      Object.assign(b, { x: face(g, i), y: p.y + sign * 64, dx: 1, dy: 0 });
      p.target = sign < 0 ? 55 : 445;
      g.step();
      expect(b.dy * sign).toBeGreaterThan(0);
      for (let j = 0; j < 120; j++) {
        g.step();
        expect(b.y).toBeGreaterThanOrEqual(b.r);
        expect(b.y).toBeLessThanOrEqual(C.height - b.r);
        if (Math.abs(b.x - face(g, i)) <= C.depth)
          expect(Math.abs(b.y - p.y)).toBeGreaterThanOrEqual(C.paddle + b.r - 1e-6);
      }
      expect(Math.abs(b.x - face(g, i))).toBeGreaterThan(C.depth + b.r);
    });
  }
  it(side + " back wall leads to rear reflection and a controlled escape", () => {
    const { g, b, s, x } = setup(i, 100);
    b.dx = -s;
    g.step();
    expect(b.dx).toBe(s);
    advance(g, 8);
    expect(b.dx).toBe(-s);
    expect(g.hits).toBe(0);
    for (let j = 0; j < 240 && x(b.x) < front + b.r && g.phase === "play"; j++) g.step();
    expect(x(b.x) >= front + b.r || g.phase === "goal").toBe(true);
    expect(g.stats.boosts).toBe(0);
  });
  it(side + " can move clear to release a ball", () => {
    const { g, b, x, p } = setup(i, 100, 14, 185);
    p.target = 350;
    advance(g, 65);
    expect(x(b.x)).toBeGreaterThan(front + b.r);
    expect(g.hits).toBe(0);
  });
  it(side + " separates a departing rear overlap without reflecting again", () => {
    const { g, b, x, s } = setup(i, 100);
    b.x = x(rear(g) - b.r + 1);
    b.dx = -s;
    collide(g, b);
    expect(b.dx).toBe(-s);
    expect(x(b.x)).toBeLessThanOrEqual(rear(g) - b.r);
    expect(b.rearHits).toBeFalsy();
  });
}
it("synchronizes a backside own goal and replay from the online host", () => {
  const { g, b } = setup(1),
    guest = setup(1).g;
  g.mode = guest.mode = "online";
  for (let j = 0; j < 100; j++) {
    g.step();
    expect(acceptFrame(guest, structuredClone(snapshot(g)))).toBe(true);
    expect(guest.score).toEqual(g.score);
    expect(guest.totals).toEqual(g.totals);
    if (g.phase === "play") expect(guest.balls[0].x).toBe(b.x);
  }
  expect(guest.score).toEqual([1, 0]);
  expect(guest.phase).toBe("replay");
  expect(guest.side).toBe(1);
});
for (const d of powers)
  it("retains " + d.name + " behavior around solid paddles", () => {
    const { g, b, x, s } = setup(0, 110);
    b.owner = 0;
    expect(activate(g, b, d.id)).toBe(true);
    // Isolate passive contact from intentional recall/aim sequences.
    if (!b.hold) {
      b.x = x(rear(g) - b.r);
      b.dx = s;
      b.dy = 0; // Reset both components after aimed launches for a perpendicular strike.
      const before = [b.shot, b.fire, b.r, b.bonus];
      collide(g, b);
      expect(b.dx).toBe(-s);
      expect([b.shot, b.fire, b.r, b.bonus]).toEqual(before);
      expect(g.hits).toBe(0);
    }
    advance(g, 180);
    for (const ball of g.balls) {
      expect(Number.isFinite(ball.x + ball.y + ball.speed)).toBe(true);
      expect(ball.speed).toBeLessThanOrEqual(C.max);
    }
    expect(g.stats.goals).toBeLessThanOrEqual(1);
  });
it("resolves simultaneous rail and rear corner contacts without penetration", () => {
  for (const i of [0, 1])
    for (const y of [90, 410]) {
      const { g, b, x } = setup(i, y, 21, 155);
      Object.assign(b, { x: x(40), y: y < 250 ? 21 : 479, dy: 0 });
      collide(g, b);
      const gap = Math.hypot(rear(g) - x(b.x), Math.abs(b.y - y) - C.paddle);
      expect(gap).toBeGreaterThanOrEqual(b.r);
      expect(x(b.x)).toBeLessThan(rear(g));
    }
});
it("reflects a perpendicular cap strike vertically before adding any escape bias", () => {
  const { g, b } = setup(0);
  Object.assign(b, { x: C.inset, y: 250 - C.paddle - b.r, dx: 0, dy: 1 });
  collide(g, b);
  expect(b.dx).toBe(0);
  expect(b.dy).toBe(-1);
});
it("keeps a fiery Hamster Rush assigned to its original fire charge after a bounce", () => {
  const { g, b } = setup(0);
  activate(g, b, "fire");
  g.hit(b, 1);
  for (const id of ["moving", "sticky", "rush"]) expect(activate(g, b, id)).toBe(true);
  g.hit(b, 0);
  expect(b.owner).toBe(0);
  expect(b.fireOwner).toBe(1);
  expect(activeCount(g)).toBe(4);
});
it("resolves pickup growth on a departing shot before publishing the frame", () => {
  const { g, b } = setup(0);
  b.x = front + b.r + 1;
  g.items = [{ id: "big", x: b.x + 15, y: b.y }];
  g.step();
  expect(b.r).toBe(30);
  expect(b.x).toBeGreaterThanOrEqual(front + b.r);
  expect(g.hits).toBe(0);
  expect(b.dx).toBe(1);
});
it("never leaves a ball bouncing up and down out of reach in open court", () => {
  for (const dx of [0.01, -0.01, 0]) {
    const { g, b } = setup(0);
    Object.assign(b, { x: 300, y: C.height - b.r + 1, dx, dy: Math.sqrt(1 - dx * dx), rearHits: 0 });
    collide(g, b);
    expect(b.dy).toBeLessThan(0);
    expect(Math.abs(b.dx)).toBeCloseTo(C.minX);
    if (dx) expect(Math.sign(b.dx)).toBe(Math.sign(dx));
  }
});
