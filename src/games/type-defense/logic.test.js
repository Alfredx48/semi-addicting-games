import { describe, expect, it } from "vitest";
import { BOSS_EVERY, CITY_HP, GROUND, WORDS, WORLD_W, accuracy, fallSpeed, newGame, release, spawnWord, typeKey, update, waveSize, wpm } from "./logic";

const typeWord = (game, text) => [...text].flatMap((ch) => typeKey(game, ch));
const quiet = () => {
  const game = newGame({ seed: 5 });
  game.wave = 1;
  game.toSpawn = 0;
  game.breakClock = 1e9;
  return game;
};

describe("word lists", () => {
  it("are lowercase letters only, with no repeats in a pool", () => {
    for (const pool of Object.values(WORDS)) {
      for (const w of pool) expect(w).toMatch(/^[a-z]+$/);
      expect(new Set(pool).size).toBe(pool.length);
    }
  });
});

describe("waves", () => {
  it("the first wave starts after a short pause and spawns its words over time", () => {
    const game = newGame({ seed: 1 });
    expect(update(game, 1)).toContain("wave");
    expect(game.wave).toBe(1);
    for (let i = 0; i < 60 * 30 && game.toSpawn > 0; i++) update(game, 1 / 60);
    expect(game.words.length + game.killed + (CITY_HP - game.city)).toBe(waveSize(1));
  });

  it("later waves are bigger and faster", () => {
    expect(waveSize(5)).toBeGreaterThan(waveSize(1));
    expect(fallSpeed(5)).toBeGreaterThan(fallSpeed(1));
  });

  it("every fifth wave brings a slow boss word", () => {
    const game = newGame({ seed: 2 });
    game.wave = BOSS_EVERY - 1;
    game.breakClock = 0;
    update(game, 0.01);
    expect(game.words.some((w) => w.boss)).toBe(true);
  });

  it("spawned words fit across the screen", () => {
    const game = quiet();
    for (let i = 0; i < 50; i++) {
      const w = spawnWord(game, { boss: i % 5 === 0 });
      const half = w.text.length * 1.1;
      expect(w.x - half).toBeGreaterThanOrEqual(0);
      expect(w.x + half).toBeLessThanOrEqual(WORLD_W);
    }
  });
});

describe("typing the word you mean", () => {
  it("moves to the other word when two start alike", () => {
    const game = quiet();
    const moon = spawnWord(game, { text: "moon" });
    moon.y = 60;
    spawnWord(game, { text: "mist", special: "freeze" });
    expect(typeWord(game, "mist")).toContain("freeze");
    expect(game.words).toEqual([moon]);
    expect(moon.typed).toBe(0);
    expect(game.mistakes).toBe(0);
  });

  it("finishes a word that only differs in its last letter", () => {
    const game = quiet();
    spawnWord(game, { text: "wing" }).y = 60;
    spawnWord(game, { text: "wind" });
    expect(typeWord(game, "wind")).toContain("kill");
    expect(game.words.map((w) => w.text)).toEqual(["wing"]);
  });

  it("a slip that locks the wrong word doesn't block the next one", () => {
    const game = quiet();
    spawnWord(game, { text: "comet" });
    spawnWord(game, { text: "moon" });
    typeKey(game, "c");
    expect(typeWord(game, "moon")).toContain("kill");
    expect(game.words.map((w) => w.text)).toEqual(["comet"]);
  });

  it("a single typo keeps the lock and its progress", () => {
    const game = quiet();
    spawnWord(game, { text: "comet" });
    spawnWord(game, { text: "owl" });
    typeWord(game, "cow");
    expect(game.target.text).toBe("comet");
    expect(typeWord(game, "met")).toContain("kill");
  });

  it("never puts a word on screen with one it begins", () => {
    for (let seed = 0; seed < 300; seed++) {
      const game = newGame({ seed });
      game.wave = 8;
      for (let i = 0; i < 12; i++) spawnWord(game);
      for (const a of game.words)
        for (const b of game.words) if (a !== b) expect(a.text.startsWith(b.text)).toBe(false);
    }
  });
});

describe("typing", () => {
  it("the first letter locks onto a word, and finishing it scores", () => {
    const game = quiet();
    spawnWord(game, { text: "comet" });
    expect(typeKey(game, "c")).toEqual(["hit"]);
    expect(game.target.text).toBe("comet");
    const events = typeWord(game, "omet");
    expect(events).toContain("kill");
    expect(game.words).toHaveLength(0);
    expect(game.score).toBeGreaterThan(0);
    expect(game.target).toBeNull();
  });

  it("locks onto the lowest of two words with the same first letter", () => {
    const game = quiet();
    const high = spawnWord(game, { text: "moss" });
    const low = spawnWord(game, { text: "moon" });
    high.y = 10;
    low.y = 60;
    typeKey(game, "m");
    expect(game.target).toBe(low);
  });

  it("a wrong letter is a miss and breaks the combo, but keeps the lock", () => {
    const game = quiet();
    spawnWord(game, { text: "owl" });
    spawnWord(game, { text: "fig" });
    typeWord(game, "fig");
    expect(game.combo).toBe(1);
    typeKey(game, "o");
    expect(typeKey(game, "x")).toEqual(["miss"]);
    expect(game.combo).toBe(0);
    expect(game.target.text).toBe("owl");
    expect(typeWord(game, "wl")).toContain("kill");
  });

  it("a letter that matches nothing is a miss", () => {
    const game = quiet();
    spawnWord(game, { text: "owl" });
    expect(typeKey(game, "z")).toEqual(["miss"]);
    expect(game.target).toBeNull();
    expect(typeKey(game, "Shift")).toEqual([]);
  });

  it("releasing lets go of the word and resets it", () => {
    const game = quiet();
    spawnWord(game, { text: "lynx" });
    typeWord(game, "ly");
    release(game);
    expect(game.target).toBeNull();
    expect(game.words[0].typed).toBe(0);
  });

  it("counts accuracy and words a minute", () => {
    const game = quiet();
    spawnWord(game, { text: "anchor" });
    typeWord(game, "anchor");
    typeKey(game, "q");
    expect(accuracy(game)).toBe(86);
    game.time = 60;
    expect(wpm(game)).toBe(1);
  });
});

describe("the city", () => {
  it("a word that lands damages the city, and the last block ends the game", () => {
    const game = quiet();
    game.city = 2;
    const a = spawnWord(game, { text: "ash" });
    a.y = GROUND - 0.1;
    expect(update(game, 0.1)).toContain("crash");
    expect(game.city).toBe(1);
    const b = spawnWord(game, { text: "bay" });
    b.y = GROUND - 0.1;
    expect(update(game, 0.1)).toContain("over");
    expect(game.over).toBe(true);
    expect(typeKey(game, "b")).toEqual([]);
  });

  it("a bomb word clears the screen, freeze slows the storm, repair fixes the city", () => {
    const game = quiet();
    spawnWord(game, { text: "bolt", special: "bomb" });
    spawnWord(game, { text: "dune" });
    spawnWord(game, { text: "kelp" });
    expect(typeWord(game, "bolt")).toContain("bomb");
    expect(game.words).toHaveLength(0);
    expect(game.killed).toBe(3);

    const w = spawnWord(game, { text: "fern", special: "freeze" });
    typeWord(game, "fern");
    const slow = spawnWord(game, { text: "salt" });
    const y = slow.y;
    update(game, 1);
    expect(slow.y - y).toBeCloseTo(slow.speed * 0.3);
    expect(w).toBeTruthy();

    game.city = 3;
    spawnWord(game, { text: "pine", special: "repair" });
    expect(typeWord(game, "pine")).toContain("repair");
    expect(game.city).toBe(4);
  });
});
