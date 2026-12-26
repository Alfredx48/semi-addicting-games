import { describe, expect, it } from "vitest";
import {
  BASE_HP,
  BOSSES,
  ENEMIES,
  EVOLVED,
  FREEZE_TIME,
  useItem,
  recommend,
  buyPerk,
  canEvolve,
  makeOffers,
  perkCost,
  reroll,
  runCoins,
  MAX_LEVEL,
  MAX_PASSIVES,
  MAX_WEAPONS,
  PASSIVES,
  RUN_LENGTH,
  WEAPONS,
  choose,
  formatClock,
  newRun,
  offerPool,
  pickKind,
  spawnEnemy,
  spawnRate,
  speedScale,
  hpScale,
  dmgScale,
  RINGS,
  stats,
  update,
  weaponStats,
  xpFor,
} from "./logic";

const still = { x: 0, y: 0 };
const step = (run, seconds, move = still, dt = 1 / 60) => {
  const events = [];
  for (let t = 0; t < seconds && !run.over && !run.offers; t += dt) events.push(...update(run, dt, move));
  return events;
};
// A run with nothing spawning, so a test controls every enemy
const quiet = (opts) => {
  const run = newRun({ seed: 7, ...opts });
  run.spawnDebt = -1e9;
  run.ringsDone = 99;
  return run;
};

describe("weapons and passives", () => {
  it("every weapon has five levels and a description for each", () => {
    for (const w of Object.values(WEAPONS)) {
      expect(w.levels).toHaveLength(MAX_LEVEL);
      for (const l of w.levels) expect(l.text).toBeTruthy();
    }
  });

  it("levels add up on top of the earlier ones", () => {
    expect(weaponStats("bolt", 1).count).toBe(1);
    expect(weaponStats("bolt", 2).count).toBe(2);
    expect(weaponStats("bolt", 3)).toMatchObject({ count: 2, dmg: 14 });
  });

  it("passives change the player's numbers", () => {
    const run = newRun({ seed: 1 });
    run.passives = { boots: 2, heart: 1, might: 3 };
    const s = stats(run);
    expect(s.speed).toBeCloseTo(68 * 1.2);
    expect(s.maxHp).toBe(BASE_HP + 20);
    expect(s.might).toBeCloseTo(1.45);
  });
});

describe("pacing", () => {
  it("each level needs more XP than the last", () => {
    for (let l = 1; l < 40; l++) expect(xpFor(l + 1)).toBeGreaterThan(xpFor(l));
    expect(xpFor(1)).toBe(3);
  });

  it("the night grows: more enemies, and tougher kinds arrive later", () => {
    expect(spawnRate(600)).toBeGreaterThan(spawnRate(60));
    const kinds = (t) => new Set(Array.from({ length: 200 }, (_, i) => pickKind(t, i / 200)));
    expect([...kinds(10)]).toEqual(["bat"]);
    expect(kinds(100).has("ghoul")).toBe(true);
    expect(kinds(100).has("brute")).toBe(false);
    expect(kinds(400).has("brute")).toBe(true);
  });

  it("the same seed plays out the same night", () => {
    const a = newRun({ seed: 42 });
    const b = newRun({ seed: 42 });
    step(a, 20, { x: 1, y: 0 });
    step(b, 20, { x: 1, y: 0 });
    expect(a.kills).toBe(b.kills);
    expect(a.enemies.map((e) => [e.kind, Math.round(e.x)])).toEqual(b.enemies.map((e) => [e.kind, Math.round(e.x)]));
  });

  it("a circle of enemies closes in at two minutes", () => {
    const run = newRun({ seed: 3 });
    run.spawnDebt = -1e9;
    run.time = 119.99;
    const events = update(run, 0.02, still);
    expect(events).toContain("ring");
    expect(run.enemies.length).toBeGreaterThanOrEqual(28);
  });
});

describe("moving and fighting", () => {
  it("moves at the player's speed and faces the way it moves", () => {
    const run = quiet();
    update(run, 0.5, { x: 0, y: -1 });
    expect(run.player.y).toBeCloseTo(-34);
    expect(run.player.fy).toBe(-1);
  });

  it("a diagonal stick is not faster than a straight one", () => {
    const run = quiet();
    update(run, 1, { x: 1, y: 1 });
    expect(Math.hypot(run.player.x, run.player.y)).toBeCloseTo(68);
  });

  it("the starting bolt kills a bat and leaves an XP gem", () => {
    const run = quiet();
    spawnEnemy(run, "bat", 60, 0);
    step(run, 1);
    expect(run.kills).toBe(1);
    expect(run.gems.length + run.xp).toBeGreaterThan(0);
  });

  it("gems inside the magnet fly to the player and turn into XP", () => {
    const run = quiet();
    run.gems.push({ x: 30, y: 0, v: 2, pull: false });
    const events = step(run, 0.5);
    expect(events).toContain("gem");
    expect(run.xp).toBe(2);
    run.gems.push({ x: 200, y: 0, v: 1, pull: false });
    step(run, 0.5);
    expect(run.gems).toHaveLength(1); // out of reach stays put
  });

  it("touching enemies hurts, and running out of health ends the run", () => {
    const run = quiet();
    run.weapons = {}; // unarmed
    const e = spawnEnemy(run, "brute", 3, 0);
    e.speed = 0;
    const events = step(run, 30);
    expect(events).toContain("hurt");
    expect(run.over).toBe("dead");
    expect(run.player.hp).toBe(0);
  });

  it("surviving until dawn wins", () => {
    const run = quiet();
    run.time = RUN_LENGTH - 0.01;
    expect(update(run, 0.02, still)).toContain("dawn");
    expect(run.over).toBe("dawn");
  });

  it("the halo burns enemies close by, and the orbit stars cut them", () => {
    const run = quiet();
    run.weapons = { halo: 1 };
    const near = spawnEnemy(run, "ghoul", 20, 0);
    near.speed = 0;
    step(run, 0.1);
    expect(near.hp).toBeLessThan(near.maxHp);

    const run2 = quiet();
    run2.weapons = { orbit: 1 };
    const ring = spawnEnemy(run2, "ghoul", 0, 36);
    ring.speed = 0;
    step(run2, 1);
    expect(ring.hp).toBeLessThan(ring.maxHp);
  });

  it("lightning only strikes what is on screen, and chains", () => {
    const run = quiet({ view: { hw: 100, hh: 60 } });
    run.weapons = { storm: 2 };
    const a = spawnEnemy(run, "ghoul", 50, 0);
    const b = spawnEnemy(run, "ghoul", 80, 0);
    const off = spawnEnemy(run, "ghoul", 300, 0);
    for (const e of [a, b, off]) e.speed = 0;
    const events = step(run, 0.05);
    expect(events).toContain("zap");
    expect(a.hp < a.maxHp && b.hp < b.maxHp).toBe(true);
    expect(off.hp).toBe(off.maxHp);
  });

  it("shards fly the way the player faces", () => {
    const run = quiet();
    run.weapons = { shards: 1 };
    run.player.fx = 0;
    run.player.fy = 1;
    update(run, 0.02, still);
    expect(run.shots.length).toBe(3);
    for (const s of run.shots) expect(s.vy).toBeGreaterThan(0);
  });

  it("enemies far behind are brought back in front", () => {
    const run = quiet();
    run.weapons = {};
    const e = spawnEnemy(run, "bat", -2000, 0);
    run.player.fx = 1;
    update(run, 0.02, still);
    expect(e.x).toBeGreaterThan(0);
  });

  it("wisps float through the crowd while others push apart", () => {
    const run = quiet();
    run.weapons = {};
    const a = spawnEnemy(run, "ghoul", 100, 100);
    const b = spawnEnemy(run, "ghoul", 101, 100);
    a.speed = b.speed = 0;
    step(run, 0.5);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(5);
  });
});

describe("levelling up", () => {
  it("enough XP stops the night and offers three different choices", () => {
    const run = quiet();
    run.xp = xpFor(1);
    const events = update(run, 0.02, still);
    expect(events).toContain("level");
    expect(run.offers).toHaveLength(3);
    expect(new Set(run.offers.map((o) => o.id)).size).toBe(3);
    const t = run.time;
    update(run, 1, { x: 1, y: 0 });
    expect(run.time).toBe(t); // paused while choosing
  });

  it("choosing applies the upgrade and carries on", () => {
    const run = quiet();
    run.xp = xpFor(1);
    update(run, 0.02, still);
    const pick = run.offers[0];
    choose(run, 0);
    expect(run.level).toBe(2);
    expect(run.offers).toBeNull();
    const owned = pick.kind === "weapon" ? run.weapons : run.passives;
    expect(owned[pick.id]).toBe(pick.level);
  });

  it("several levels at once are offered one after another", () => {
    const run = quiet();
    run.xp = xpFor(1) + xpFor(2);
    update(run, 0.02, still);
    choose(run, 0);
    expect(run.offers).toHaveLength(3);
    choose(run, 1);
    expect(run.level).toBe(3);
    expect(run.offers).toBeNull();
  });

  it("full slots only offer upgrades to what you own, and maxed items drop out", () => {
    const run = quiet();
    run.weapons = { bolt: 5, halo: 1, orbit: 1, storm: 1 };
    run.passives = { might: 1, regrow: 1, boots: 1, heart: 5 }; // no Haste, so the bolt can't evolve yet
    const pool = offerPool(run);
    expect(Object.keys(run.weapons)).toHaveLength(MAX_WEAPONS);
    expect(Object.keys(run.passives)).toHaveLength(MAX_PASSIVES);
    expect(pool.map((o) => o.id).sort()).toEqual(["boots", "halo", "might", "orbit", "regrow", "storm"]);
  });

  it("with everything maxed, a level offers a heal", () => {
    const run = quiet();
    run.weapons = Object.fromEntries(Object.keys(WEAPONS).slice(0, 4).map((id) => [id, EVOLVED]));
    run.passives = Object.fromEntries(Object.keys(PASSIVES).slice(0, 4).map((id) => [id, MAX_LEVEL]));
    run.player.hp = 10;
    run.xp = xpFor(1);
    update(run, 0.02, still);
    expect(run.offers).toEqual([{ kind: "heal", id: "heal", level: 0 }]);
    choose(run, 0);
    expect(run.player.hp).toBe(50);
  });
});

it("every enemy kind has the numbers the game needs", () => {
  for (const [kind, e] of Object.entries(ENEMIES))
    for (const k of ["r", "speed", "hp", "dmg", "xp"]) if (!(kind === "boss" && k === "xp")) expect(e[k]).toBeGreaterThan(0);
});

it("formats the clock as minutes and seconds", () => {
  expect(formatClock(0)).toBe("0:00");
  expect(formatClock(65.9)).toBe("1:05");
  expect(formatClock(900)).toBe("15:00");
});

describe("evolutions", () => {
  it("a maxed weapon with its partner passive offers an evolution, first on the cards", () => {
    const run = quiet();
    run.weapons = { bolt: MAX_LEVEL };
    run.passives = { haste: 1 };
    expect(canEvolve(run, "bolt")).toBe(true);
    const offers = makeOffers(run);
    expect(offers[0]).toEqual({ kind: "evolve", id: "bolt", level: EVOLVED });
    run.offers = offers;
    run.pendingLevels = 1;
    choose(run, 0);
    expect(run.weapons.bolt).toBe(EVOLVED);
    expect(canEvolve(run, "bolt")).toBe(false);
    expect(offerPool(run).some((o) => o.id === "bolt")).toBe(false);
  });

  it("needs both halves", () => {
    const run = quiet();
    run.weapons = { bolt: 4 };
    run.passives = { haste: 1 };
    expect(canEvolve(run, "bolt")).toBe(false);
    run.weapons = { bolt: MAX_LEVEL };
    run.passives = { might: 1 };
    expect(canEvolve(run, "bolt")).toBe(false);
  });

  it("every evolution is stronger than level 5 and names a real passive", () => {
    for (const [id, w] of Object.entries(WEAPONS)) {
      expect(PASSIVES[w.evolve.with]).toBeTruthy();
      expect(weaponStats(id, EVOLVED).dmg).toBeGreaterThan(weaponStats(id, MAX_LEVEL).dmg);
    }
  });

  it("Blizzard fires a full ring", () => {
    const run = quiet();
    run.weapons = { shards: EVOLVED };
    run.enemies = [];
    update(run, 0.02, still);
    const shards = run.shots.filter((b) => b.kind === "shard");
    expect(shards).toHaveLength(weaponStats("shards", EVOLVED).count);
    const angles = new Set(shards.map((b) => Math.round(Math.atan2(b.vy, b.vx) * 10)));
    expect(angles.size).toBe(shards.length);
  });

  it("Full Moon heals as it burns", () => {
    const run = quiet();
    run.weapons = { halo: EVOLVED };
    run.player.hp = 50;
    for (let i = 0; i < 6; i++) spawnEnemy(run, "brute", 30 + i, 30);
    update(run, 0.02, still);
    expect(run.player.hp).toBeGreaterThan(50);
  });
});

describe("bosses", () => {
  const toBoss = (run, i = 0) => {
    run.time = BOSSES[i].t - 0.01;
    run.bossesDone = i;
    run.ringsDone = 5;
    return update(run, 0.02, still);
  };

  it("arrive on time with their own health", () => {
    const run = quiet();
    const events = toBoss(run);
    expect(events).toContain("boss");
    expect(run.boss).toBeTruthy();
    expect(run.boss.name).toBe(BOSSES[0].name);
    expect(run.boss.maxHp).toBe(BOSSES[0].hp);
    expect(run.bossesDone).toBe(1);
  });

  it("drop a chest that pays a level and coins", () => {
    const run = quiet();
    toBoss(run);
    const boss = run.boss;
    boss.hp = 1;
    boss.x = run.player.x + 30;
    boss.y = run.player.y;
    run.weapons = { halo: 1 };
    run.player.hp = 1e6;
    const events = [];
    for (let i = 0; i < 20 && run.boss; i++) events.push(...update(run, 0.05, still));
    expect(events).toContain("bossdown");
    expect(run.chests).toHaveLength(1);
    run.chests[0].x = run.player.x;
    run.chests[0].y = run.player.y;
    const before = run.pendingLevels;
    const got = update(run, 0.02, still);
    expect(got).toContain("chest");
    expect(run.coins).toBe(BOSSES[0].coins);
    expect(run.pendingLevels + (run.level - 1)).toBeGreaterThan(before);
  });

  it("barely get pushed around", () => {
    const run = quiet();
    toBoss(run);
    const boss = run.boss;
    const before = { x: boss.x, y: boss.y };
    boss.kx = 0;
    boss.ky = 0;
    // A shot straight into it
    run.shots.push({ kind: "bolt", x: boss.x - 5, y: boss.y, vx: 200, vy: 0, dmg: 1, pierce: 1, life: 1, r: 3, hit: [] });
    update(run, 0.01, still);
    expect(Math.abs(boss.kx)).toBeLessThan(1);
    expect(Math.hypot(boss.x - before.x, boss.y - before.y)).toBeLessThan(5);
  });
});

describe("coins and perks", () => {
  it("perks raise the player's numbers", () => {
    const base = stats(newRun({ seed: 1 }));
    const run = newRun({ seed: 1, perks: { vigor: 2, power: 1, swift: 1, reach: 1 } });
    const s = stats(run);
    expect(s.maxHp).toBe(base.maxHp + 20);
    expect(run.player.hp).toBe(s.maxHp);
    expect(s.might).toBeCloseTo(base.might * 1.05);
    expect(s.speed).toBeGreaterThan(base.speed);
    expect(s.magnet).toBeGreaterThan(base.magnet);
  });

  it("buys perks with coins, at rising prices, up to a cap", () => {
    const bank = { coins: 1000, perks: {} };
    expect(buyPerk(bank, "vigor")).toBe(true);
    expect(bank.coins).toBe(1000 - perkCost("vigor", 0));
    expect(perkCost("vigor", 1)).toBeGreaterThan(perkCost("vigor", 0));
    bank.coins = 1e6;
    while (buyPerk(bank, "revive"));
    expect(bank.perks.revive).toBe(1);
    expect(buyPerk({ coins: 0, perks: {} }, "greed")).toBe(false);
  });

  it("rerolls swap the cards, while they last", () => {
    const run = newRun({ seed: 3, perks: { reroll: 1 } });
    run.offers = makeOffers(run);
    expect(reroll(run)).toBe(true);
    expect(run.rerolls).toBe(0);
    expect(reroll(run)).toBe(false);
  });

  it("Second Life gets you back up once", () => {
    const run = newRun({ seed: 3, perks: { revive: 1 } });
    run.player.hp = -1;
    spawnEnemy(run, "bat", 5, 0);
    const events = update(run, 0.02, still);
    expect(events).toContain("revive");
    expect(run.over).toBe(null);
    expect(run.player.hp).toBeGreaterThan(0);
    expect(run.enemies.filter((e) => e.kind === "bat")).toHaveLength(0);
    run.player.hp = -1;
    update(run, 0.02, still);
    expect(run.over).toBe("dead");
  });

  it("a run pays its coins, more for dawn and with Greed", () => {
    const run = newRun({ seed: 1 });
    run.coins = 10;
    run.time = 300;
    run.over = "dead";
    expect(runCoins(run)).toBe(10 + 15);
    run.over = "dawn";
    expect(runCoins(run)).toBe(10 + 15 + 60);
    run.perks.greed = 2;
    expect(runCoins(run)).toBe(Math.round(85 * 1.3));
  });
});

describe("field drops", () => {
  it("a Lodestone pulls in every gem and coin on the field", () => {
    const run = newRun({ seed: 3 });
    const gems = [{ x: 400, y: 0, v: 1, pull: false }, { x: -300, y: 200, v: 1, pull: false }];
    const coin = { x: 0, y: 500, v: 1 };
    run.gems.push(...gems);
    run.coinDrops.push(coin);
    run.items.push({ kind: "magnet", x: 2, y: 0 });
    update(run, 1 / 60);
    expect(run.items).toHaveLength(0);
    expect(gems.every((g) => g.pull)).toBe(true);
    const left = () => gems.some((g) => run.gems.includes(g)) || run.coinDrops.includes(coin);
    for (let i = 0; i < 600 && left(); i++) {
      update(run, 1 / 60);
      if (run.offers) choose(run, 0);
    }
    expect(left()).toBe(false);
    expect(run.coins).toBeGreaterThan(0);
  });

  it("a Flare kills everything on screen but only scorches a boss", () => {
    const run = newRun({ seed: 4 });
    spawnEnemy(run, "bat", 50, 0);
    spawnEnemy(run, "ghoul", -60, 40);
    const far = spawnEnemy(run, "bat", 2000, 0);
    const boss = spawnEnemy(run, "boss", 0, 80);
    boss.hp = boss.maxHp = 1000;
    const events = [];
    useItem(run, "flare", events);
    expect(run.enemies).toContain(far);
    expect(run.enemies).toContain(boss);
    expect(run.enemies).toHaveLength(2);
    expect(boss.hp).toBeLessThan(boss.maxHp);
    expect(run.kills).toBe(2);
    expect(events).toContain("flare");
  });

  it("an Hourglass freezes the swarm so it neither moves nor bites", () => {
    const run = newRun({ seed: 5 });
    run.items.push({ kind: "hourglass", x: 0, y: 1 });
    const e = spawnEnemy(run, "ghoul", 3, 0);
    update(run, 1 / 60);
    expect(run.frozen).toBeGreaterThan(FREEZE_TIME - 0.1);
    const x = e.x;
    const hp = run.player.hp;
    for (let i = 0; i < 60; i++) update(run, 1 / 60);
    expect(e.x).toBe(x);
    expect(run.player.hp).toBeGreaterThanOrEqual(hp);
    for (let i = 0; i < 60 * FREEZE_TIME; i++) update(run, 1 / 60);
    expect(run.frozen).toBe(0);
  });

  it("bosses drop a Lodestone beside their chest", () => {
    const run = newRun({ seed: 6 });
    const boss = spawnEnemy(run, "boss", 0, 200);
    boss.maxHp = 1000;
    boss.hp = 1;
    boss.reward = 25;
    run.view = { hw: 1000, hh: 1000 };
    useItem(run, "flare", []);
    expect(run.chests).toHaveLength(1);
    expect(run.items.some((it) => it.kind === "magnet")).toBe(true);
  });
});

describe("recommended pick", () => {
  it("always recommends an evolution", () => {
    const run = newRun({ seed: 7 });
    const offers = [{ kind: "passive", id: "might", level: 1 }, { kind: "evolve", id: "bolt", level: EVOLVED }, { kind: "weapon", id: "halo", level: 1 }];
    expect(recommend(run, offers).index).toBe(1);
  });

  it("recommends the partner passive for a weapon you have levelled", () => {
    const run = newRun({ seed: 8 });
    run.weapons = { bolt: 4, halo: 1, orbit: 1 };
    const offers = [{ kind: "passive", id: "might", level: 1 }, { kind: "passive", id: "haste", level: 1 }, { kind: "weapon", id: "storm", level: 1 }];
    const tip = recommend(run, offers);
    expect(tip.index).toBe(1);
    expect(tip.why).toMatch(/Firefly Swarm/);
  });

  it("wants a second weapon early on", () => {
    const run = newRun({ seed: 9 });
    const offers = [{ kind: "passive", id: "boots", level: 1 }, { kind: "weapon", id: "orbit", level: 1 }, { kind: "weapon", id: "bolt", level: 2 }];
    expect(recommend(run, offers).index).toBe(1);
  });

  it("asks for health when you are nearly dead", () => {
    const run = newRun({ seed: 10 });
    run.weapons = { bolt: 2, halo: 2, orbit: 2 };
    run.player.hp = 10;
    const offers = [{ kind: "passive", id: "boots", level: 1 }, { kind: "passive", id: "regrow", level: 1 }, { kind: "weapon", id: "orbit", level: 3 }];
    expect(recommend(run, offers).index).toBe(1);
  });

  it("gives a reason for every offer it can be shown", () => {
    const run = newRun({ seed: 11 });
    for (let i = 0; i < 200; i++) {
      run.pendingLevels = 1;
      run.offers = makeOffers(run);
      const tip = recommend(run);
      expect(tip.why.length).toBeGreaterThan(5);
      choose(run, tip.index);
    }
  });
});

describe("a field that shows more than the rules' view (fullscreen)", () => {
  const view = { hw: 180, hh: 112.5 };
  const onScreen = (run, sight, e) =>
    Math.abs(e.x - run.player.x) < sight.hw + e.r && Math.abs(e.y - run.player.y) < sight.hh + e.r;

  // Runs for a while and returns every enemy that appeared, or was moved, inside the screen
  const popIns = (sight, seconds) => {
    const run = newRun({ seed: 5, view });
    run.sight = sight;
    const last = new Map();
    const seen = [];
    let spawned = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
      run.player.hp = 1e9;
      if (run.offers) choose(run, 0);
      update(run, 1 / 60, { x: 1, y: 0 });
      for (const e of run.enemies) {
        const was = last.get(e);
        if (!was) spawned++;
        const jumped = was && Math.hypot(e.x - was.x, e.y - was.y) > 60;
        if ((!was || jumped) && onScreen(run, sight, e)) seen.push(e.kind);
        last.set(e, { x: e.x, y: e.y });
      }
    }
    return { seen, spawned };
  };

  it.each([
    ["a wide desktop", { hw: 299, hh: 160 }],
    ["a phone on its side", { hw: 273, hh: 112.5 }],
    ["a phone upright", { hw: 112.5, hh: 228 }],
  ])("never drops an enemy in on screen: %s", (_, sight) => {
    const { seen, spawned } = popIns(sight, 200);
    expect(spawned).toBeGreaterThan(100);
    expect(seen).toEqual([]);
  });

  it("brings them in to the usual distance quickly, where the fight is the same", () => {
    const run = newRun({ seed: 5, view });
    run.sight = { hw: 299, hh: 160 };
    const ring = Math.hypot(view.hw, view.hh) + 16;
    while (!run.enemies.length) update(run, 1 / 60, still);
    const e = run.enemies[0];
    step(run, 1);
    expect(e.hp <= 0 || Math.hypot(e.x - run.player.x, e.y - run.player.y) <= ring + 1).toBe(true);
  });

  it("changes nothing when the screen shows only the view", () => {
    const play = (sight) => {
      const run = newRun({ seed: 9, view });
      run.sight = sight;
      for (let t = 0; t < 40; t += 1 / 60) {
        if (run.offers) choose(run, 0);
        update(run, 1 / 60, still);
      }
      return { kills: run.kills, hp: run.player.hp, enemies: run.enemies.map((e) => [e.kind, e.x, e.y]) };
    };
    expect(play({ hw: 100, hh: 60 })).toEqual(play(null));
  });
});

describe("the late night", () => {
  it("leaves the first four minutes alone, then climbs faster", () => {
    for (const f of [spawnRate, hpScale, dmgScale, speedScale]) {
      expect(f(240) - f(120)).toBeCloseTo(f(120) - f(0));
      expect(f(900) - f(780)).toBeGreaterThan(f(240) - f(120));
    }
    expect(speedScale(240)).toBe(1);
  });

  it("closes rings of enemies weak enough to break out of", () => {
    const run = quiet();
    run.time = RINGS[4] - 0.001;
    run.ringsDone = 4;
    run.bossesDone = BOSSES.length;
    update(run, 0.002);
    expect(run.enemies.length).toBeGreaterThan(40);
    for (const e of run.enemies) expect(e.maxHp).toBeLessThan(ENEMIES[e.kind].hp * hpScale(run.time) * 0.5);
  });
});
