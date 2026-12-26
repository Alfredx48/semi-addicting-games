import { describe, expect, it } from "vitest";
import {
  ARMORY_COST,
  buyArmory,
  buyPerk,
  perkCost,
  SPECS,
  specialize,
  starsFor,
  build,
  canBuild,
  ENEMIES,
  hpScale,
  makeMap,
  newGame,
  pointAt,
  sell,
  sellValue,
  sendWave,
  START_GOLD,
  START_LIVES,
  stat,
  turnGame,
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

const freeTile = (game) => {
  for (let c = 0; c < game.map.cols; c++) for (let r = 0; r < game.map.rows; r++) if (canBuild(game, c, r)) return { c, r };
};
const maxed = (game, kind) => {
  const { c, r } = freeTile(game);
  const t = build(game, kind, c, r);
  upgrade(game, t);
  upgrade(game, t);
  return t;
};

describe("specialisations", () => {
  it("open up only at level 3, cost gold and change the tower's numbers", () => {
    const game = newGame();
    game.gold = 5000;
    const { c, r } = freeTile(game);
    const t = build(game, "dart", c, r);
    expect(specialize(game, t, "sniper")).toBe(false);
    upgrade(game, t);
    upgrade(game, t);
    expect(upgradeCost(t)).toBe(null);
    const gold = game.gold;
    expect(specialize(game, t, "sniper")).toBe(true);
    expect(game.gold).toBe(gold - SPECS.dart.sniper.cost);
    expect(t.level).toBe(4);
    expect(stat(t, "range")).toBe(SPECS.dart.sniper.range);
    expect(stat(t, "damage")).toBe(SPECS.dart.sniper.damage);
    expect(specialize(game, t, "gatling")).toBe(false);
    expect(sellValue(t)).toBe(Math.floor(t.spent * 0.7));
  });

  it("a Sniper's shots ignore armour", () => {
    const game = newGame();
    game.gold = 5000;
    const t = maxed(game, "dart");
    specialize(game, t, "sniper");
    game.enemies.push({ id: 999, kind: "tank", hp: 1000, maxHp: 1000, dist: 1, chill: 0, slow: 1, frozen: 0, shred: 0, x: t.c + 0.5, y: t.r + 1.5 });
    run(game, 0.5);
    const tank = game.enemies.find((e) => e.id === 999);
    expect(1000 - tank.hp).toBe(SPECS.dart.sniper.damage);
  });

  it("a Blizzard chills everything in range at once", () => {
    const game = newGame();
    game.gold = 5000;
    const t = maxed(game, "frost");
    specialize(game, t, "blizzard");
    for (let i = 0; i < 4; i++)
      game.enemies.push({ id: 900 + i, kind: "grunt", hp: 500, maxHp: 500, dist: 1, chill: 0, slow: 1, frozen: 0, shred: 0, x: t.c + 0.5 + (i % 2) * 0.8, y: t.r + 0.5 + Math.floor(i / 2) * 0.8 });
    update(game, 1 / 30);
    expect(game.enemies.filter((e) => e.id >= 900).every((e) => e.slow < 1)).toBe(true);
  });

  it("Deep Freeze stops an enemy in its tracks", () => {
    const game = newGame();
    game.gold = 5000;
    const t = maxed(game, "frost");
    specialize(game, t, "deepfreeze");
    game.enemies.push({ id: 999, kind: "grunt", hp: 5000, maxHp: 5000, dist: 0, chill: 0, slow: 1, frozen: 0, shred: 0, ...pointAt(game.map, 0) });
    const e = game.enemies[0];
    Object.assign(e, { x: t.c + 0.5, y: t.r + 1 });
    run(game, 0.3);
    expect(e.frozen).toBeGreaterThan(0);
    const d = e.dist;
    update(game, 0.1);
    expect(e.dist).toBe(d);
  });

  it("an Armour Breaker strips armour so other towers hit harder", () => {
    const game = newGame();
    game.gold = 5000;
    const t = maxed(game, "cannon");
    specialize(game, t, "breaker");
    game.enemies.push({ id: 999, kind: "tank", hp: 5000, maxHp: 5000, dist: 1, chill: 0, slow: 1, frozen: 0, shred: 0, x: t.c + 0.5, y: t.r + 1.5 });
    run(game, 1);
    expect(game.enemies[0].shred).toBeGreaterThan(0);
  });
});

describe("the armory", () => {
  it("raises damage for every tower of a kind, three times at most", () => {
    const game = newGame();
    game.gold = 5000;
    const { c, r } = freeTile(game);
    const t = build(game, "cannon", c, r);
    const before = stat(t, "damage", game);
    expect(buyArmory(game, "cannon")).toBe(true);
    expect(stat(t, "damage", game)).toBeCloseTo(before * 1.15);
    expect(buyArmory(game, "cannon")).toBe(true);
    expect(buyArmory(game, "cannon")).toBe(true);
    expect(buyArmory(game, "cannon")).toBe(false);
    expect(game.gold).toBe(5000 - TOWERS.cannon.cost[0] - ARMORY_COST.reduce((a, b) => a + b));
  });

  it("costs gold you have", () => {
    const game = newGame();
    game.gold = 50;
    expect(buyArmory(game, "dart")).toBe(false);
    expect(game.armory.dart).toBe(0);
  });
});

describe("the workshop", () => {
  it("sells perks for stars that change new games", () => {
    const bank = { stars: 100, perks: {} };
    expect(buyPerk(bank, "purse")).toBe(true);
    expect(buyPerk(bank, "walls")).toBe(true);
    expect(buyPerk(bank, "dart")).toBe(true);
    const game = newGame({ perks: bank.perks });
    expect(game.gold).toBe(START_GOLD + 25);
    expect(game.lives).toBe(START_LIVES + 3);
    const { c, r } = freeTile(game);
    const t = build(game, "dart", c, r);
    expect(stat(t, "damage", game)).toBeCloseTo(TOWERS.dart.damage[0] * 1.1);
    expect(stat(t, "range", game)).toBeCloseTo(TOWERS.dart.range[0] * 1.05);
  });

  it("stops at the top level and when stars run out", () => {
    const bank = { stars: 1000, perks: {} };
    for (let i = 0; i < 3; i++) expect(buyPerk(bank, "frost")).toBe(true);
    expect(buyPerk(bank, "frost")).toBe(false);
    expect(perkCost("frost", 3)).toBe(null);
    const poor = { stars: 2, perks: {} };
    expect(buyPerk(poor, "dart")).toBe(false);
  });

  it("pays a star a wave and a bonus for a win", () => {
    const game = newGame();
    game.cleared = 7;
    expect(starsFor(game)).toBe(7);
    game.cleared = WAVES;
    game.won = true;
    game.lives = 3;
    expect(starsFor(game)).toBe(WAVES + 10);
    game.lives = game.startLives;
    expect(starsFor(game)).toBe(WAVES + 15);
  });
});

describe("turning the map for a rotated screen", () => {
  const play = (turnAt) => {
    const game = newGame();
    build(game, "dart", 4, 4);
    build(game, "dart", 6, 5);
    sendWave(game);
    for (let i = 0; i < 1500; i++) {
      if (turnAt.includes(i)) turnGame(game);
      update(game, 1 / 60);
    }
    return game;
  };

  it("keeps every tower off the road and every enemy on it", () => {
    const game = play([400]);
    expect([game.map.cols, game.map.rows]).toEqual([10, 16]);
    expect(game.towers.map((t) => [t.c, t.r])).toEqual([[4, 4], [5, 6]]);
    for (const t of game.towers) expect(game.map.road.has(`${t.c},${t.r}`)).toBe(false);
    for (const e of game.enemies) {
      const on = pointAt(game.map, e.dist);
      expect(e.x).toBeCloseTo(on.x);
      expect(e.y).toBeCloseTo(on.y);
    }
  });

  it("doesn't change how the fight goes", () => {
    const summary = (g) => [g.kills, g.gold, g.lives, g.enemies.map((e) => [e.kind, Math.round(e.hp), e.dist.toFixed(3)])];
    expect(summary(play([300, 700]))).toEqual(summary(play([])));
    expect(summary(play([450]))).toEqual(summary(play([])));
  });
});

describe("late waves", () => {
  it("toughen faster from wave 7, and never step back", () => {
    for (let w = 2; w <= WAVES; w++) expect(hpScale(w)).toBeGreaterThan(hpScale(w - 1));
    expect(hpScale(6)).toBeCloseTo(1 + 0.2 * 5 + 0.017 * 25);
    expect(hpScale(20) - hpScale(19)).toBeGreaterThan(2 * (hpScale(6) - hpScale(5)));
  });
});
