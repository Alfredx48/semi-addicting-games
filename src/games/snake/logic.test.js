import { describe, expect, it } from "vitest";
import { DIRS, PORTAL_SCORE, newGame, step, turn } from "./logic";

const fixed = (v) => () => v;

describe("snake logic", () => {
  it("moves forward one cell per step", () => {
    const g = newGame(fixed(0.99));
    const next = step({ ...g, food: { x: 0, y: 0 } });
    expect(next.snake[0]).toEqual({ x: g.snake[0].x + 1, y: g.snake[0].y });
    expect(next.snake).toHaveLength(3);
  });

  it("ignores a turn straight back into itself", () => {
    const g = newGame();
    expect(turn(g, "left").queue).toHaveLength(0);
    expect(turn(g, "up").queue).toEqual([DIRS.up]);
  });

  it("grows and scores when it eats", () => {
    const g = newGame(fixed(0.99));
    const food = { x: g.snake[0].x + 1, y: g.snake[0].y, gold: false };
    const next = step({ ...g, food });
    expect(next.score).toBe(1);
    expect(next.snake).toHaveLength(4);
  });

  it("dies on the wall", () => {
    let g = { ...newGame(), food: { x: 0, y: 0 } };
    for (let i = 0; i < 20; i++) g = step(g);
    expect(g.alive).toBe(false);
  });

  it("dies when it bites itself", () => {
    const g = {
      ...newGame(),
      snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 4, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }],
      dir: DIRS.left,
      food: { x: 0, y: 0 },
    };
    expect(step(turn(g, "down")).alive).toBe(false);
  });

  it("teleports through a portal", () => {
    const g = { ...newGame(), food: { x: 0, y: 0 }, portals: [{ x: 11, y: 10 }, { x: 2, y: 2 }] };
    expect(step(g).snake[0]).toEqual({ x: 3, y: 2 });
  });

  it("opens portals once the score reaches the threshold", () => {
    const g = newGame();
    const food = { x: g.snake[0].x + 1, y: g.snake[0].y, gold: false };
    const next = step({ ...g, score: PORTAL_SCORE - 1, food });
    expect(next.portals).toHaveLength(2);
  });
});
