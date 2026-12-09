import { describe, expect, it } from "vitest";
import {
  EDGE, FLYER_X, GEMS_FOR_SHIELD, MIN_GAP, START_GAP, VIEW_H, gapAt, hits, metres, newRun, speedAt, update, wallsAt,
} from "./logic";

const DT = 1 / 60;

// Keeps the flyer in the middle of the cave, like a perfect player
function cheat(state) {
  const { top, bottom } = wallsAt(state, state.distance + FLYER_X);
  state.y = (top + bottom) / 2;
  state.vy = 0;
}

describe("the cave", () => {
  it("is the same for the same seed", () => {
    const a = newRun({ seed: 42 });
    const b = newRun({ seed: 42 });
    for (let i = 0; i < 600; i++) {
      cheat(a);
      cheat(b);
      update(a, DT, false);
      update(b, DT, false);
    }
    expect(a.cols).toEqual(b.cols);
    expect(a.spikes).toEqual(b.spikes);
    expect(a.distance).toBe(b.distance);
  });

  it("differs between seeds", () => {
    const a = newRun({ seed: 1 });
    const b = newRun({ seed: 2 });
    for (let i = 0; i < 300; i++) {
      cheat(a);
      cheat(b);
      update(a, DT, false);
      update(b, DT, false);
    }
    expect(a.cols.map((c) => c.top)).not.toEqual(b.cols.map((c) => c.top));
  });

  it("narrows with distance but never below the minimum, and stays on screen", () => {
    expect(gapAt(0)).toBe(START_GAP);
    expect(gapAt(500)).toBeLessThan(START_GAP);
    expect(gapAt(1e6)).toBe(MIN_GAP);
    const state = newRun({ seed: 7 });
    state.spikes = [];
    for (let i = 0; i < 60 * 90; i++) {
      cheat(state);
      update(state, DT, false);
      state.spikes = []; // this test is about the walls; the middle of the cave can hold spikes
      if (i % 30) continue;
      for (const c of state.cols) {
        expect(c.bottom - c.top).toBeGreaterThanOrEqual(MIN_GAP - 1e-9);
        expect(c.top).toBeGreaterThanOrEqual(EDGE - 1e-9);
        expect(c.bottom).toBeLessThanOrEqual(VIEW_H - EDGE + 1e-9);
      }
    }
    expect(state.alive).toBe(true);
  });

  it("always leaves room to pass a spike", () => {
    const state = newRun({ seed: 99 });
    let seen = 0;
    for (let i = 0; i < 60 * 120; i++) {
      cheat(state);
      update(state, DT, false);
      for (const s of state.spikes) {
        const { top, bottom } = wallsAt(state, s.x);
        expect(bottom - top - s.len).toBeGreaterThanOrEqual(16.9);
      }
      seen = Math.max(seen, state.spikes.length);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("speeds up with distance, up to a limit", () => {
    expect(speedAt(1000)).toBeGreaterThan(speedAt(0));
    expect(speedAt(1e6)).toBe(speedAt(2e6));
  });
});

describe("flying", () => {
  it("falls without input and climbs while holding", () => {
    const state = newRun({ seed: 3 });
    const start = state.y;
    for (let i = 0; i < 20; i++) update(state, DT, false);
    expect(state.y).toBeGreaterThan(start);
    const low = state.y;
    for (let i = 0; i < 40; i++) update(state, DT, true);
    expect(state.y).toBeLessThan(low);
  });

  it("crashes into the floor", () => {
    const state = newRun({ seed: 3 });
    const events = [];
    for (let i = 0; i < 600 && state.alive; i++) events.push(...update(state, DT, false));
    expect(state.alive).toBe(false);
    expect(events).toContain("crash");
    // Nothing moves after a crash
    const distance = state.distance;
    expect(update(state, DT, true)).toEqual([]);
    expect(state.distance).toBe(distance);
  });

  it("counts metres from distance", () => {
    expect(metres(0)).toBe(0);
    expect(metres(49)).toBe(9);
    expect(metres(50)).toBe(10);
  });
});

describe("gems and the shield", () => {
  it(`collects gems, and every ${GEMS_FOR_SHIELD} make a shield that saves one crash`, () => {
    const state = newRun({ seed: 5 });
    const events = [];
    for (let i = 0; i < GEMS_FOR_SHIELD; i++) {
      state.gems.push({ x: state.distance + FLYER_X, y: state.y, taken: false });
      events.push(...update(state, DT, false));
    }
    expect(state.gemsTotal).toBe(GEMS_FOR_SHIELD);
    expect(state.shield).toBe(true);
    expect(events.filter((e) => e === "gem")).toHaveLength(GEMS_FOR_SHIELD);
    expect(events).toContain("shield");

    // Ram the ceiling: the shield breaks, the flyer survives and is put back in the middle
    state.y = wallsAt(state, state.distance + FLYER_X).top;
    expect(hits(state)).toBe(true);
    expect(update(state, DT, false)).toContain("save");
    expect(state.alive).toBe(true);
    expect(state.shield).toBe(false);
    expect(state.grace).toBeGreaterThan(0);

    // A second crash once the grace has run out is fatal
    let crashed = false;
    for (let i = 0; i < 600 && !crashed; i++) crashed = update(state, DT, false).includes("crash");
    expect(crashed).toBe(true);
  });

  it("does not take the same gem twice", () => {
    const state = newRun({ seed: 5 });
    state.gems.push({ x: state.distance + FLYER_X, y: state.y, taken: false });
    update(state, DT, false);
    update(state, DT, false);
    expect(state.gemsTotal).toBe(1);
  });
});
