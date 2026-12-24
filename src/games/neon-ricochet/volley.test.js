import { describe, expect, it } from "vitest";
import { BASE, volleySize, levels, newBoard, launchVolley, tick, recall, guide, boosts } from "./volley";

describe("Brick Volley", () => {
  it("clears 15 distinct boards with legal shots", () => {
    expect(levels).toHaveLength(15);
    const layouts = new Set();
    levels.forEach((name, i) => {
      const g = newBoard(i);
      layouts.add(JSON.stringify(g.bricks.map((b) => [b.x, b.y])));
      const powers = ["storm", "bomb", "fire", "laser", "magnet", "multiball", "slow", "shield", "wide", "life"];
      for (let turn = 0; turn < 60 && g.phase !== "clear"; turn++) {
        const b = g.bricks.filter((b) => b.hp).at(-1);
        g.angle = Math.atan2(b.x - g.x, BASE - b.y);
        g.power = powers[turn] ?? null;
        launchVolley(g);
        for (let t = 0; t < 2160 && g.phase === "flight"; t++) tick(g);
        expect(g.phase).not.toBe("flight");
      }
      expect(g.phase, name).toBe("clear");
    });
    expect(layouts.size).toBe(15);
  });
  it("previews without damaging bricks, launches a train, and recalls", () => {
    const g = newBoard(0);
    const before = JSON.stringify(g);
    expect(guide(g).length).toBeGreaterThan(10);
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
  it("banks destroyed bricks for the next volley, including after recall", () => {
    const g = newBoard(0);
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

  it("caps the base count at 102 and resets it per board", () => {
    const g = newBoard(14);
    g.bricks.slice(0, 40).forEach((b) => (b.hp = 1));
    g.power = "storm";
    launchVolley(g);
    recall(g);
    expect(volleySize(g)).toBe(102);
    expect(volleySize(newBoard(14))).toBe(25);
  });

  it.each(Object.keys(boosts))("spends %s once per launch", (power) => {
    const g = newBoard(7);
    g.power = power;
    launchVolley(g);
    launchVolley(g);
    tick(g);
    expect(g.used).toEqual([power]);
    expect(g.balls.length).toBe(power === "multiball" ? 3 : 1);
    expect(g.shots).toBe(power === "life" ? 0 : 1);
    recall(g);
    expect(g.power).toBeNull();
  });
});
