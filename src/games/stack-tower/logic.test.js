import { describe, expect, it } from "vitest";
import { GROW_AFTER, GROW_BY, PERFECT, START_W, drop, newTower, range, speedFor, tick } from "./logic";

// Puts the sliding block `offset` units right of the top block, then drops it
function dropAt(state, offset) {
  state.moving.x = state.blocks.at(-1).x + offset;
  return drop(state);
}

describe("sliding", () => {
  it("moves the block and turns it at the ends of its range", () => {
    const state = newTower();
    const start = state.moving.x;
    tick(state, 0.1);
    expect(state.moving.x).toBeGreaterThan(start);
    for (let i = 0; i < 400; i++) {
      tick(state, 1 / 60);
      const { min, max } = range(state);
      expect(state.moving.x).toBeGreaterThanOrEqual(min - 1e-9);
      expect(state.moving.x).toBeLessThanOrEqual(max + 1e-9);
    }
  });

  it("alternates the side blocks come in from", () => {
    const state = newTower();
    expect(state.moving.dir).toBe(1);
    dropAt(state, 0);
    expect(state.moving.dir).toBe(-1);
    dropAt(state, 0);
    expect(state.moving.dir).toBe(1);
  });

  it("speeds up as the tower grows, to a limit", () => {
    expect(speedFor(20)).toBeGreaterThan(speedFor(1));
    expect(speedFor(1000)).toBe(speedFor(2000));
    const state = newTower();
    const first = state.moving.speed;
    for (let i = 0; i < 10; i++) dropAt(state, 0);
    expect(state.moving.speed).toBeGreaterThan(first);
  });
});

describe("dropping", () => {
  it("snaps a near-perfect drop into line and keeps the width", () => {
    const state = newTower();
    const top = state.blocks[0];
    const result = dropAt(state, PERFECT * 0.9);
    expect(result.kind).toBe("perfect");
    expect(result.block).toEqual({ x: top.x, w: top.w });
    expect(state.score).toBe(1);
    expect(state.combo).toBe(1);
  });

  it("slices off the overhang on the right", () => {
    const state = newTower();
    const top = state.blocks[0];
    const result = dropAt(state, 10);
    expect(result.kind).toBe("cut");
    expect(result.block.x).toBeCloseTo(top.x + 10);
    expect(result.block.w).toBeCloseTo(top.w - 10);
    expect(result.offcut.x).toBeCloseTo(top.x + top.w);
    expect(result.offcut.w).toBeCloseTo(10);
    expect(state.moving.w).toBeCloseTo(top.w - 10);
    expect(state.combo).toBe(0);
  });

  it("slices off the overhang on the left", () => {
    const state = newTower();
    const top = state.blocks[0];
    const result = dropAt(state, -12);
    expect(result.block.x).toBeCloseTo(top.x);
    expect(result.block.w).toBeCloseTo(top.w - 12);
    expect(result.offcut).toEqual({ x: top.x - 12, w: 12 });
  });

  it("ends the game on a complete miss", () => {
    const state = newTower();
    const result = dropAt(state, START_W + 1);
    expect(result.kind).toBe("miss");
    expect(state.alive).toBe(false);
    expect(state.score).toBe(0);
    expect(drop(state)).toBeNull();
  });

  it(`grows the block back after ${GROW_AFTER} perfect drops in a row, up to the starting width`, () => {
    const state = newTower();
    dropAt(state, 20); // now 20 narrower
    const narrow = state.blocks.at(-1).w;
    for (let i = 0; i < GROW_AFTER; i++) expect(dropAt(state, 0).grew).toBe(false);
    const grown = dropAt(state, 0);
    expect(grown.grew).toBe(true);
    expect(grown.block.w).toBeCloseTo(narrow + GROW_BY);
    // Grows around its centre
    const below = state.blocks.at(-2);
    expect(grown.block.x + grown.block.w / 2).toBeCloseTo(below.x + below.w / 2);
    for (let i = 0; i < 20; i++) dropAt(state, 0);
    expect(state.blocks.at(-1).w).toBe(START_W);
    expect(state.best).toBe(GROW_AFTER + 21);
  });

  it("resets the combo after a cut", () => {
    const state = newTower();
    dropAt(state, 0);
    dropAt(state, 0);
    expect(state.combo).toBe(2);
    dropAt(state, 5);
    expect(state.combo).toBe(0);
    expect(state.best).toBe(2);
  });
});
