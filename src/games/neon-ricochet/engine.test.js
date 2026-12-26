import { describe, expect, it } from "vitest";
import { advanceRun, aim, chooseUpgrade, createRun, HEIGHT, launch, LEVELS, MODES, pulse, SHIPS, UPGRADES, WIDTH } from "./engine";

const run60 = (run, seconds, direction = 0) => {
  const events = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...advanceRun(run, 1 / 60, direction));
  return events;
};

describe("Neon Ricochet engine", () => {
  it("every sector layout is eight columns wide", () => {
    expect(LEVELS).toHaveLength(12);
    for (const level of LEVELS) for (const row of level.layout) expect(row).toHaveLength(8);
  });

  it("starts ready with the ship's lives and the ball on the paddle", () => {
    const run = createRun({ ship: "bulwark" });
    expect(run.phase).toBe("ready");
    expect(run.lives).toBe(SHIPS.bulwark.lives);
    expect(run.balls[0].held).toBe(true);
    expect(run.bricks.length).toBeGreaterThan(0);
  });

  it("unknown ships and modes fall back to the defaults", () => {
    const run = createRun({ ship: "zeppelin", mode: "chaos" });
    expect(run.ship).toBe("courier");
    expect(run.mode).toBe("campaign");
  });

  it("boss rush is gentler than meeting the same boss in the campaign", () => {
    for (const ship of Object.keys(SHIPS)) {
      const campaign = createRun({ ship }), rush = createRun({ ship, mode: "bossrush" });
      expect(rush.lives).toBe(campaign.lives + 1);
      expect(rush.boss.hp).toBe(15);
      expect(rush.boss.maxHp).toBe(rush.boss.hp);
    }
  });
  it("boss rush goes straight to the guardians", () => {
    const run = createRun({ mode: "bossrush" });
    expect(run.sector).toBe(MODES.bossrush.route[0]);
    expect(run.boss?.name).toBe("Prism Warden");
  });

  it("aiming moves the paddle but keeps it inside the arena", () => {
    const run = createRun();
    aim(run, -500);
    run60(run, 1);
    expect(run.paddle.x - run.paddle.width / 2).toBeGreaterThanOrEqual(0);
    aim(run, 600);
    run60(run, 1);
    expect(run.paddle.x).toBeCloseTo(600, 0);
    expect(run.balls[0].x).toBeCloseTo(run.paddle.x, 0); // the held ball rides along
  });

  it("launching sends the ball up and it breaks bricks", () => {
    const run = createRun();
    launch(run);
    expect(run.phase).toBe("playing");
    expect(run.balls[0].vy).toBeLessThan(0);
    const events = run60(run, 3);
    expect(events).toContain("hit");
    expect(run.score).toBeGreaterThan(0);
  });

  it("missing the ball costs a life and the last life ends the run", () => {
    const run = createRun({ ship: "interceptor" });
    launch(run);
    const ball = run.balls[0];
    ball.x = 20;
    ball.y = HEIGHT - 20;
    ball.vx = 0;
    ball.vy = 400;
    run.paddle.x = run.paddle.target = WIDTH - 100;
    expect(run60(run, 0.5)).toContain("lost");
    expect(run.lives).toBe(SHIPS.interceptor.lives - 1);
    launch(run);
    Object.assign(run.balls[0], { x: 20, y: HEIGHT - 20, vx: 0, vy: 400 });
    run.paddle.x = run.paddle.target = WIDTH - 100;
    expect(run60(run, 0.5)).toContain("over");
    expect(run.phase).toBe("over");
  });

  it("the Nova Pulse needs a full reactor and damages every brick", () => {
    const run = createRun();
    launch(run);
    expect(pulse(run)).toBe(false);
    run.energy = 100;
    expect(pulse(run)).toBe(true);
    expect(run.energy).toBe(0);
    expect(run.pulses).toBe(1);
    // Sector 1 is all one-hit glass, so the pulse clears it and the next sector loads
    expect(run.destroyed).toBe(LEVELS[0].layout.join("").replace(/\./g, "").length);
    expect(run.sector).toBe(2);
  });

  it("clearing a sector moves on, and every second sector offers a draft of upgrades", () => {
    const run = createRun();
    launch(run);
    for (const b of run.bricks) b.hp = 0;
    expect(run60(run, 0.05)).toContain("sector");
    expect(run.sector).toBe(2);
    expect(run.phase).toBe("ready");
    launch(run);
    for (const b of run.bricks) b.hp = 0;
    run60(run, 0.05);
    expect(run.phase).toBe("upgrade");
    expect(run.offers).toHaveLength(3);
    const pick = run.offers[0];
    expect(chooseUpgrade(run, "not-a-perk")).toBe(false);
    expect(chooseUpgrade(run, pick)).toBe(true);
    expect(run.upgrades[pick]).toBe(1);
    expect(run.phase).toBe("ready");
    expect(Object.keys(UPGRADES)).toContain(pick);
  });

  it("winning the last stage ends the run as won", () => {
    const run = createRun({ mode: "bossrush" });
    run.stage = run.stageTotal;
    launch(run);
    for (const b of run.bricks) b.hp = 0;
    run.boss.hp = 0;
    expect(run60(run, 0.05)).toContain("won");
    expect(run.phase).toBe("won");
  });
});
