import { describe, expect, it } from "vitest";
import {
  BASE,
  volleySize,
  maxBallsAt,
  startAt,
  levels,
  newBoard,
  launchVolley,
  tick,
  recall,
  guide,
  boosts,
} from "./volley";

import { styles } from "./cosmetics";
import { isUnlocked, starsFor, starsInReach, targets, validStyle } from "./unlocks";

describe("volley goals", () => {
  it("sets three tightening goals per level and awards a star for each one met", () => {
    expect(targets).toHaveLength(levels.length);
    for (const [a, b, c] of targets) expect(a > b && b > c).toBe(true);
    expect([null, 9, 8, 6, 5, 1].map((n) => starsFor(0, n))).toEqual([0, 0, 1, 2, 3, 3]);
  });

  it("unlocks the ball, aim line and trail in order, and drops locked or bad saved styles", () => {
    const best = Array(15).fill(null);
    best[2] = targets[2][1];
    expect(["ball", "aim", "trail"].map((slot) => isUnlocked(slot, 3, best))).toEqual([true, true, false]);
    expect(validStyle({ ball: 3, aim: 3, trail: 3 }, best)).toEqual({ ball: 3, aim: 3, trail: 0 });
    expect(validStyle({ ball: 99, aim: "x" }, best)).toEqual({ ball: 0, aim: 0, trail: 0 });
    expect(validStyle(null, best)).toEqual({ ball: 0, aim: 0, trail: 0 });
  });

  it("keeps a star in reach until the shot that misses it", () => {
    const g = { ...newBoard(0), shots: 4 };
    expect(starsInReach(g)).toBe(3);
    g.shots = 5;
    expect(starsInReach(g)).toBe(2);
    g.phase = "flight";
    expect(starsInReach(g)).toBe(3);
  });

  it("gives every level a full set", () => {
    expect(styles).toHaveLength(16);
    expect(new Set(styles.flatMap((s) => [s.ball, s.aim, s.trail])).size).toBe(48);
  });
});

describe("Brick Volley", () => {
  it("makes bricks tougher as levels allow more balls", () => {
    const range = (index) => {
      const hp = newBoard(index).bricks.map((b) => b.hp);
      return [Math.min(...hp), Math.max(...hp)];
    };
    expect(range(0)).toEqual([20, 40]);
    expect(range(7)).toEqual([186, 620]);
    expect(range(14)).toEqual([880, 3168]);
  });

  it("clears 15 distinct boards with legal shots", { timeout: 60000 }, () => {
    expect(levels).toHaveLength(15);
    const layouts = new Set();
    levels.forEach((name, i) => {
      const g = newBoard(i);
      layouts.add(JSON.stringify(g.bricks.map((b) => [b.x, b.y])));
      const powers = [
        "storm",
        "bomb",
        "fire",
        "laser",
        "phase",
        "multiball",
        "snowball",
        "splitter",
        "giant",
        "extra",
      ];
      for (let turn = 0; turn < 500 && g.phase !== "clear"; turn++) {
        const b = g.bricks.filter((b) => b.hp).at(-1);
        g.angle = Math.atan2(b.x - g.x, BASE - b.y);
        g.power = powers[turn] ?? null;
        launchVolley(g);
        for (let t = 0; t < 3000 && g.phase === "flight"; t++) tick(g);
        expect(g.phase).not.toBe("flight");
      }
      expect(g.phase, name).toBe("clear");
    });
    expect(layouts.size).toBe(15);
  });
  it("previews without damaging bricks, launches a train, and recalls", () => {
    const g = newBoard(0);
    const before = JSON.stringify(g);
    expect(guide(g)[0].length).toBeGreaterThan(10);
    expect(JSON.stringify(g)).toBe(before);
    launchVolley(g);
    for (let i = 0; i < 145; i++) tick(g);
    expect(g.sent).toBe(25);
    const landing = g.landing ?? g.x;
    recall(g);
    expect(g.balls).toHaveLength(0);
    expect(g.x).toBe(landing);
    expect(g.shots).toBe(1);
  });
  it.each([null, ...Object.keys(boosts)])("matches live trajectories with %s", (power) => {
    const g = newBoard(0);
    g.power = power;
    g.x = 35;
    g.angle = -0.48;
    g.bricks.forEach((b) => (b.hp = 6));
    const paths = guide(g);
    expect(paths).toHaveLength(power === "multiball" ? 3 : 1);
    launchVolley(g);
    tick(g);
    const leads = [...g.balls];
    const actual = leads.map(() => []);
    for (let i = 0; i < 300 && g.phase === "flight"; ) {
      leads.forEach((p, j) => {
        if (g.balls.includes(p)) actual[j].push([p.x, p.y]);
      });
      i++;
      tick(g);
    }
    expect(paths).toEqual(actual);
  });

  it("queues a free boost on breaks 1 and 9 and saves it when another is chosen", () => {
    const g = newBoard(0);
    g.bricks.slice(0, 9).forEach((b) => (b.hp = 1));
    g.power = "storm";
    launchVolley(g);
    recall(g);
    expect(g.rewards).toEqual(["fire", "multiball"]);
    expect(g.power).toBe("fire");
    g.power = "giant";
    launchVolley(g);
    recall(g);
    expect(g.power).toBe("fire");
    guide(g);
    launchVolley(g);
    recall(g);
    expect(g.power).toBe("multiball");
    expect(g.used).toEqual(["storm", "giant"]);
  });

  it("banks destroyed bricks for the next volley, including after recall", () => {
    const g = newBoard(0);
    g.bricks[0].hp = 2;
    g.power = "storm";
    guide(g);
    expect(g.ballCount).toBe(25);
    launchVolley(g);
    const broken = g.bricks.filter((b) => !b.hp).length;
    expect(broken).toBeGreaterThan(0);
    expect(g.launchCount).toBe(25);
    expect(g.ballCount).toBe(25 + 2 * broken);
    recall(g);
    const bank = g.ballCount;
    g.power = "multiball";
    expect(volleySize(g)).toBe(bank * 3);
    launchVolley(g);
    for (let i = 0; i < 6 * bank; i++) tick(g);
    expect(g.sent).toBe(bank);
    recall(g);
    expect(volleySize(g)).toBe(g.ballCount);
  });

  it("adds Extra Balls to this shot and the rest of the level, even past the cap", () => {
    const g = newBoard(3);
    g.ballCount = 102;
    g.power = "extra";
    expect(volleySize(g)).toBe(122);
    launchVolley(g);
    expect([g.launchCount, g.ballCount, g.shots]).toEqual([122, 122, 1]);
    recall(g);
    expect(volleySize(g)).toBe(122);
  });

  it("sends Phase Shot through the bricks to strike from the ceiling", () => {
    const g = newBoard(3);
    g.power = "phase";
    g.angle = 0;
    const total = () => g.bricks.reduce((sum, b) => sum + b.hp, 0);
    const before = total();
    launchVolley(g);
    while (g.balls[0]?.ghost !== false) {
      expect(total()).toBe(before);
      tick(g);
    }
    expect(g.balls[0].y).toBeLessThan(10);
    for (let i = 0; i < 60; i++) tick(g);
    expect(total()).toBeLessThan(before);
  });

  it("splits each Splitter ball into at most four, and grows Snowball with its damage", () => {
    const play = (power) => {
      const g = newBoard(14);
      g.power = power;
      launchVolley(g);
      const seen = new Set();
      while (g.phase === "flight") {
        tick(g);
        g.balls.forEach((p) => seen.add(p));
      }
      return [...seen];
    };
    const split = play("splitter");
    expect(split.length).toBeGreaterThan(startAt(14));
    expect(split.length).toBeLessThanOrEqual(startAt(14) * 4);
    const snow = play("snowball");
    expect(Math.max(...snow.map((p) => p.radius))).toBeLessThanOrEqual(9);
    expect(snow.some((p) => p.hits > 1 && p.radius > 5)).toBe(true);
  });

  it("raises the ball limit by 60 a level from level 6, and resets the count per board", () => {
    expect(levels.map((_, i) => maxBallsAt(i))).toEqual([
      102, 102, 102, 102, 102, 162, 222, 282, 342, 402, 462, 522, 582, 642, 702,
    ]);
    for (const index of [4, 5, 14]) {
      const g = newBoard(index);
      g.bricks.slice(0, 40).forEach((b) => (b.hp = 1));
      g.power = "storm";
      launchVolley(g);
      recall(g);
      expect(volleySize(g)).toBe(maxBallsAt(index));
      expect(volleySize(newBoard(index))).toBe(startAt(index));
    }
  });

  it("launches a full bank of 702 balls in under seven seconds", () => {
    const g = newBoard(14);
    g.ballCount = 702;
    launchVolley(g);
    let ticks = 0;
    while (g.phase === "flight" && g.sent < 702) {
      tick(g);
      ticks++;
    }
    expect(g.sent).toBe(702);
    expect(ticks).toBeLessThan(7 * 180);
  });

  it.each(Object.keys(boosts))("spends %s once per launch", (power) => {
    const g = newBoard(7);
    g.power = power;
    launchVolley(g);
    launchVolley(g);
    tick(g);
    expect(g.used).toEqual([power]);
    expect(g.balls.length).toBe(power === "multiball" ? 3 : 1);
    expect(g.shots).toBe(1);
    recall(g);
    expect(g.power).toBe(power === "laser" ? "fire" : null);
  });
});
