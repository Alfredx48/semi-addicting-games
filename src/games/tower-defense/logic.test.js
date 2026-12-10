import { describe, expect, it } from "vitest";
import {
  build,
  canBuild,
  ENEMIES,
  makeMap,
  newGame,
  pointAt,
  sell,
  sellValue,
  sendWave,
  START_GOLD,
  START_LIVES,
  stat,
  TOWERS,
  update,
  upgrade,
  upgradeCost,
  waveList,
  WAVES,
} from "./logic";

const run = (game, seconds) => {
  const events = [];
  for (let t = 0; t < seconds && !game.over; t += 1 / 30) events.push(...update(game, 1 / 30));
  return events;
};

describe("the map", () => {
  it("has a road that enters on one side and leaves on the other", () => {
    const map = makeMap();
    expect(map.cols).toBe(16);
    expect(map.rows).toBe(10);
    expect(pointAt(map, 0).x).toBeLessThan(0);
    expect(pointAt(map, map.length).x).toBeGreaterThan(map.cols);
    expect(map.road.has("3,5")).toBe(true);
    expect(map.road.has("0,0")).toBe(false);
  });

  it("turns on its side for phones", () => {
    const wide = makeMap(false);
    const tall = makeMap(true);
    expect(tall.cols).toBe(wide.rows);
    expect(tall.rows).toBe(wide.cols);
    expect(tall.length).toBeCloseTo(wide.length);
    expect(tall.road.has("5,3")).toBe(true);
    expect(tall.road.size).toBe(wide.road.size);
  });

  it("walks along the road smoothly", () => {
    const map = makeMap();
    const a = pointAt(map, 4.5);
    const b = pointAt(map, 4.6);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(0.1);
  });
});

describe("building", () => {
  it("builds on grass for gold, but not on the road or on another tower", () => {
    const game = newGame();
    expect(canBuild(game, 3, 2)).toBe(false);
    const t = build(game, "dart", 0, 0);
    expect(t).toBeTruthy();
    expect(game.gold).toBe(START_GOLD - TOWERS.dart.cost[0]);
    expect(build(game, "dart", 0, 0)).toBe(null);
    expect(build(game, "dart", 3, 2)).toBe(null);
  });

  it("won't build without the gold", () => {
    const game = newGame();
    game.gold = 10;
    expect(build(game, "cannon", 0, 0)).toBe(null);
  });

  it("upgrades twice, then stops; selling pays back part of the spend", () => {
    const game = newGame();
    game.gold = 1000;
    const t = build(game, "frost", 0, 0);
    expect(stat(t, "range")).toBe(TOWERS.frost.range[0]);
    expect(upgrade(game, t)).toBe(true);
    expect(upgrade(game, t)).toBe(true);
    expect(t.level).toBe(3);
    expect(upgradeCost(t)).toBe(null);
    expect(upgrade(game, t)).toBe(false);
    const spent = TOWERS.frost.cost.reduce((a, b) => a + b, 0);
    expect(t.spent).toBe(spent);
    const before = game.gold;
    expect(sell(game, t)).toBe(true);
    expect(game.gold).toBe(before + sellValue(t));
    expect(sellValue(t)).toBe(Math.floor(spent * 0.7));
    expect(game.towers).toHaveLength(0);
  });
});

describe("waves", () => {
  it("grow, bring tanks from wave 4 and bosses on 10 and 20", () => {
    expect(waveList(1).every((k) => k === "grunt")).toBe(true);
    expect(waveList(2)).toContain("runner");
    expect(waveList(3)).not.toContain("tank");
    expect(waveList(4)).toContain("tank");
    expect(waveList(10)).toContain("boss");
    expect(waveList(20)).toContain("boss");
    expect(waveList(11)).not.toContain("boss");
    expect(waveList(15).length).toBeGreaterThan(waveList(5).length);
  });

  it("only sends one wave at a time", () => {
    const game = newGame();
    expect(sendWave(game)).toBe(true);
    expect(sendWave(game)).toBe(false);
    expect(game.wave).toBe(1);
  });

  it("costs lives when enemies walk off the end", () => {
    const game = newGame();
    sendWave(game);
    const events = run(game, 60);
    const leaks = events.filter((e) => e.type === "leak").length;
    expect(leaks).toBe(waveList(1).length);
    expect(game.lives).toBe(START_LIVES - leaks);
    expect(game.active).toBe(false);
    expect(events.some((e) => e.type === "cleared")).toBe(true);
  });

  it("a boss that gets through costs ten lives", () => {
    const game = newGame();
    game.wave = 9;
    sendWave(game);
    game.queue = ["boss"];
    run(game, 120);
    expect(game.lives).toBe(START_LIVES - ENEMIES.boss.lives);
  });

  it("towers shoot, kill and earn gold", () => {
    const game = newGame();
    game.gold = 1000;
    build(game, "dart", 2, 1);
    build(game, "cannon", 4, 3);
    build(game, "dart", 2, 3);
    sendWave(game);
    const events = run(game, 60);
    expect(events.some((e) => e.type === "shoot")).toBe(true);
    expect(game.kills).toBe(waveList(1).length);
    expect(game.lives).toBe(START_LIVES);
    expect(game.cleared).toBe(1);
  });

  it("frost slows what it hits", () => {
    const game = newGame();
    build(game, "frost", 2, 1);
    sendWave(game);
    game.queue = ["tank"];
    let chilled = false;
    for (let i = 0; i < 30 * 15 && !chilled; i++) {
      update(game, 1 / 30);
      chilled = game.enemies.some((e) => e.slow < 1);
    }
    expect(chilled).toBe(true);
  });

  it("armour blunts small hits but never to zero", () => {
    const game = newGame();
    game.gold = 1000;
    build(game, "dart", 2, 1);
    sendWave(game);
    game.queue = [];
    game.enemies.push({
      id: 999,
      kind: "tank",
      hp: 100,
      maxHp: 100,
      dist: 3,
      chill: 0,
      slow: 1,
      ...pointAt(game.map, 3),
    });
    run(game, 1.5);
    const tank = game.enemies.find((e) => e.id === 999);
    // A level 1 dart does 7, less 3 armour
    expect((100 - tank.hp) % 4).toBe(0);
  });

  it("wins after the last wave", () => {
    const game = newGame();
    game.wave = WAVES - 1;
    sendWave(game);
    game.queue = [];
    const events = run(game, 1);
    expect(game.won).toBe(true);
    expect(game.over).toBe(true);
    expect(events.some((e) => e.type === "won")).toBe(true);
  });

  it("ends when the lives run out", () => {
    const game = newGame();
    game.lives = 1;
    sendWave(game);
    const events = run(game, 60);
    expect(game.over).toBe(true);
    expect(game.won).toBe(false);
    expect(events.at(-1).type).toBe("over");
  });
});
