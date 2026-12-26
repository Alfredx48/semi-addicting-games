import { describe, expect, it } from "vitest";
import { DIRS, PORTAL_SCORE, POWERS, SIZE, newGame, step, tickMs, turn } from "./logic";

const fixed = (v) => () => v;
const never = fixed(0.99); // never spawns gold food or power-ups
const ahead = (g) => ({ x: g.snake[0].x + 1, y: g.snake[0].y });

describe("snake basics", () => {
  it("moves forward one cell per step", () => {
    const g = newGame({ rng: never });
    const next = step({ ...g, food: { x: 0, y: 0 } }, never);
    expect(next.snake[0]).toEqual(ahead(g));
    expect(next.snake).toHaveLength(3);
  });

  it("ignores a turn straight back into itself", () => {
    const g = newGame();
    expect(turn(g, "left").queue).toHaveLength(0);
    expect(turn(g, "up").queue).toEqual([DIRS.up]);
  });

  it("grows and scores when it eats", () => {
    const g = newGame({ rng: never });
    const next = step({ ...g, food: { ...ahead(g), gold: false } }, never);
    expect(next.score).toBe(1);
    expect(next.snake).toHaveLength(4);
    expect(next.events).toContain("eat");
  });

  it("dies on the wall in walls mode", () => {
    let g = { ...newGame(), food: { x: 0, y: 0 } };
    for (let i = 0; i < SIZE; i++) g = step(g, never);
    expect(g.alive).toBe(false);
  });

  it("comes out the other side in wrap mode", () => {
    let g = { ...newGame({ mode: "wrap" }), food: { x: 0, y: 0 } };
    for (let i = 0; i < SIZE; i++) g = step(g, never);
    expect(g.alive).toBe(true);
    expect(g.snake[0].x).toBe(SIZE / 2);
  });

  it("dies when it bites itself", () => {
    const g = {
      ...newGame(),
      snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 4, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }],
      dir: DIRS.left,
      food: { x: 0, y: 0 },
    };
    expect(step(turn(g, "down"), never).alive).toBe(false);
  });

  it("teleports through a portal", () => {
    const g = { ...newGame(), food: { x: 0, y: 0 }, portals: [{ x: 11, y: 10 }, { x: 2, y: 2 }] };
    const next = step(g, never);
    expect(next.snake[0]).toEqual({ x: 3, y: 2 });
    expect(next.events).toContain("portal");
  });

  it("opens portals once the score reaches the threshold", () => {
    const g = newGame({ rng: never });
    const next = step({ ...g, score: PORTAL_SCORE - 1, food: { ...ahead(g), gold: false } }, never);
    expect(next.portals).toHaveLength(2);
  });
});

describe("power-ups", () => {
  const withPower = (kind, extra = {}) => {
    const g = newGame({ rng: never });
    return { ...g, food: { x: 0, y: 0 }, power: { ...ahead(g), kind, ttl: 10 }, ...extra };
  };

  it("ghost lets the snake pass through itself", () => {
    const g = {
      ...newGame(),
      snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 4, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }],
      dir: DIRS.left,
      food: { x: 0, y: 0 },
      effects: { slow: 0, ghost: 5, double: 0 },
    };
    expect(step(turn(g, "down"), never).alive).toBe(true);
  });

  it("picking one up starts its effect", () => {
    const next = step(withPower("ghost"), never);
    expect(next.effects.ghost).toBe(POWERS.ghost.moves);
    expect(next.power).toBeNull();
    expect(next.events).toContain("power:ghost");
  });

  it("double points doubles food", () => {
    const g = newGame({ rng: never });
    const next = step({ ...g, food: { ...ahead(g), gold: false }, effects: { slow: 0, ghost: 0, double: 5 } }, never);
    expect(next.score).toBe(2);
  });

  it("slow-mo slows the clock", () => {
    const g = newGame();
    expect(tickMs({ ...g, effects: { slow: 5, ghost: 0, double: 0 } })).toBeGreaterThan(tickMs(g));
  });

  it("shrink cuts the tail but never below 3", () => {
    const long = Array.from({ length: 10 }, (_, i) => ({ x: 10 - i, y: 10 }));
    const next = step(withPower("shrink", { snake: long }), never);
    expect(next.snake).toHaveLength(6);
    const short = step(withPower("shrink"), never);
    expect(short.snake).toHaveLength(3);
  });

  it("effects wear off and say so", () => {
    const g = { ...newGame(), food: { x: 0, y: 0 }, effects: { slow: 1, ghost: 0, double: 0 } };
    const next = step(g, never);
    expect(next.effects.slow).toBe(0);
    expect(next.events).toContain("end:slow");
  });

  it("an uncollected power-up disappears", () => {
    const g = { ...newGame(), food: { x: 0, y: 0 }, power: { x: 0, y: 19, kind: "slow", ttl: 1 } };
    expect(step(g, never).power).toBeNull();
  });
});

describe("where portals open", () => {
  it("never on the edge, where coming out would mean hitting the wall", () => {
    let seed = 1;
    const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      const g = { ...newGame({ rng }), score: PORTAL_SCORE };
      const { portals } = step({ ...g, food: { ...ahead(g), gold: false } }, rng);
      for (const p of portals)
        for (const v of [p.x, p.y]) {
          expect(v).toBeGreaterThan(0);
          expect(v).toBeLessThan(SIZE - 1);
        }
    }
  });
});
