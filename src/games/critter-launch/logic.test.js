import { describe, expect, it } from "vitest";
import {
  aimAngle,
  buy,
  canBuy,
  distance,
  fire,
  GOAL,
  isSweet,
  MAX_ANGLE,
  MIN_ANGLE,
  newRun,
  newSave,
  settle,
  stats,
  update,
  upgradeCost,
} from "./logic";

const flyOut = (run, holding = false) => {
  let n = 0;
  const events = [];
  while (run.phase === "flying" && n++ < 60 * 120) events.push(...update(run, 1 / 60, holding));
  return events;
};
const aimAt = (run, angle) => {
  let n = 0;
  while (Math.abs(run.angle - angle) > 1 && n++ < 5000) update(run, 1 / 120);
};

describe("aiming", () => {
  it("swings the cannon between its limits, starting low", () => {
    expect(aimAngle(0)).toBeCloseTo(MIN_ANGLE);
    let lo = 90;
    let hi = 0;
    for (let t = 0; t < 10; t += 0.01) {
      lo = Math.min(lo, aimAngle(t));
      hi = Math.max(hi, aimAngle(t));
    }
    expect(lo).toBeGreaterThanOrEqual(MIN_ANGLE - 0.01);
    expect(hi).toBeLessThanOrEqual(MAX_ANGLE + 0.01);
    expect(hi).toBeGreaterThan(MAX_ANGLE - 1);
  });

  it("knows the sweet spot", () => {
    expect(isSweet(44)).toBe(true);
    expect(isSweet(20)).toBe(false);
    expect(isSweet(70)).toBe(false);
  });

  it("only fires once", () => {
    const run = newRun(newSave(), { seed: 1 });
    expect(fire(run)).toBe(true);
    expect(fire(run)).toBe(false);
    expect(run.phase).toBe("flying");
  });
});

describe("flight", () => {
  it("lands, bounces and stops somewhere ahead of the cannon", () => {
    const run = newRun(newSave(), { seed: 3 });
    aimAt(run, 44);
    fire(run);
    expect(run.sweet).toBe(true);
    const events = flyOut(run);
    expect(run.phase).toBe("done");
    expect(events.at(-1)).toBe("stop");
    expect(distance(run)).toBeGreaterThan(30);
    expect(run.peak).toBeGreaterThan(5);
  });

  it("a sweet-spot shot beats a flat one", () => {
    const sweet = newRun(newSave(), { seed: 9 });
    sweet.things = [];
    sweet.builtTo = 1e9;
    aimAt(sweet, 44);
    fire(sweet);
    const flat = newRun(newSave(), { seed: 9 });
    flat.things = [];
    flat.builtTo = 1e9;
    aimAt(flat, 15);
    fire(flat);
    flyOut(sweet);
    flyOut(flat);
    expect(distance(sweet)).toBeGreaterThan(distance(flat));
  });

  it("upgrades carry the critter farther on an empty course", () => {
    const far = (levels) => {
      const save = newSave();
      Object.assign(save.levels, levels);
      const run = newRun(save, { seed: 5 });
      run.things = [];
      run.builtTo = 1e9;
      aimAt(run, 44);
      fire(run);
      flyOut(run, true);
      return distance(run);
    };
    const base = far({});
    expect(far({ cannon: 3 })).toBeGreaterThan(base);
    expect(far({ helmet: 3 })).toBeGreaterThan(base);
    expect(far({ wings: 3 })).toBeGreaterThan(base);
    expect(far({ rocket: 3 })).toBeGreaterThan(base);
  });

  it("burns rocket fuel only while held", () => {
    const save = newSave();
    save.levels.rocket = 2;
    const run = newRun(save, { seed: 2 });
    fire(run);
    const full = run.fuel;
    expect(full).toBeCloseTo(stats(save.levels).fuel);
    update(run, 0.1, false);
    expect(run.fuel).toBe(full);
    update(run, 0.1, true);
    expect(run.fuel).toBeCloseTo(full - 0.1);
    expect(run.thrusting).toBe(true);
  });

  it("springs launch it up and mud stops it", () => {
    const run = newRun(newSave(), { seed: 4 });
    run.things = [{ kind: "spring", x: 10, y: 0, w: 3 }];
    run.builtTo = 1e9;
    Object.assign(run, { phase: "flying", x: 10, y: 0.01, vx: 10, vy: -5 });
    expect(update(run, 1 / 60)).toContain("spring");
    expect(run.vy).toBeGreaterThanOrEqual(26);

    const muddy = newRun(newSave(), { seed: 4 });
    muddy.things = [{ kind: "mud", x: 10, y: 0, w: 7 }];
    muddy.builtTo = 1e9;
    Object.assign(muddy, { phase: "flying", x: 10, y: 0.01, vx: 20, vy: -5 });
    expect(flyOut(muddy)).toContain("mud");
    expect(distance(muddy)).toBeLessThan(16);
  });

  it("birds give a boost and coins pay", () => {
    const run = newRun(newSave(), { seed: 4 });
    run.things = [
      { kind: "bird", x: 10, y: 10, r: 2.2, vx: 0 },
      { kind: "coin", x: 30, y: 10, r: 1.3 },
    ];
    run.builtTo = 1e9;
    Object.assign(run, { phase: "flying", x: 10, y: 10, vx: 10, vy: 0 });
    expect(update(run, 1 / 60)).toContain("bird");
    expect(run.vx).toBeGreaterThan(18);
    Object.assign(run, { x: 30, y: 10 });
    expect(update(run, 1 / 60)).toContain("coin");
    expect(run.coins).toBe(5);
  });

  it("builds the course ahead as the critter goes", () => {
    const run = newRun(newSave(), { seed: 8 });
    Object.assign(run, { phase: "flying", x: 380, y: 30, vx: 20, vy: 0 });
    update(run, 1 / 60);
    expect(run.builtTo).toBeGreaterThan(600);
    expect(run.things.some((t) => t.x > 400)).toBe(true);
  });

  it("puts the Giant Carrot at the goal", () => {
    const run = newRun(newSave(), { seed: 8 });
    Object.assign(run, { phase: "flying", x: GOAL - 200, y: 40, vx: 80, vy: 0 });
    let events = [];
    for (let i = 0; i < 400 && run.phase === "flying"; i++) events.push(...update(run, 1 / 60));
    expect(run.things.some((t) => t.kind === "carrot" && t.x === GOAL)).toBe(true);
    expect(events).toContain("goal");
  });
});

describe("cash and the shop", () => {
  it("pays for distance and coins, with a bonus for a new best", () => {
    const save = newSave();
    const run = newRun(save, { seed: 1 });
    run.x = 100;
    run.coins = 10;
    const first = settle(save, run);
    expect(first.total).toBe(40 + 10);
    expect(save.best).toBe(100);
    const run2 = newRun(save, { seed: 2 });
    run2.x = 200;
    const second = settle(save, run2);
    expect(second.record).toBe(true);
    expect(second.pay.record).toBe(25);
    expect(save.launches).toBe(2);
  });

  it("buys upgrades when there is cash, at rising prices, up to a cap", () => {
    const save = newSave();
    expect(canBuy(save, "cannon")).toBe(false);
    save.cash = 10000;
    const first = upgradeCost("cannon", 0);
    expect(buy(save, "cannon")).toBe(true);
    expect(save.cash).toBe(10000 - first);
    expect(upgradeCost("cannon", 1)).toBeGreaterThan(first);
    save.cash = 1e9;
    while (buy(save, "lucky"));
    expect(save.levels.lucky).toBe(5);
  });

  it("marks the goal the first time it is reached", () => {
    const save = newSave();
    const run = newRun(save, { seed: 1 });
    run.x = GOAL + 10;
    expect(settle(save, run).firstGoal).toBe(true);
    expect(save.reachedGoal).toBe(true);
    const again = newRun(save, { seed: 2 });
    again.x = GOAL + 20;
    expect(settle(save, again).firstGoal).toBe(false);
  });
});

describe("distance milestones", () => {
  const cross = (thing) => {
    const run = newRun(newSave(), { seed: 1 });
    Object.assign(run, { phase: "flying", x: 499.9, y: 0.1, vx: 40, vy: -20 });
    run.things = [{ kind: thing, x: 500, y: 0, w: 8 }];
    return [...Array(12)].flatMap(() => update(run, 1 / 60)).filter((e) => e === "milestone").length;
  };
  it("cheers exactly once, even when landing on something changes the speed", () => {
    expect(cross("mud")).toBe(1);
    expect(cross("spring")).toBe(1);
  });
});
