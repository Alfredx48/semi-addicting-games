import { describe, expect, it } from "vitest";
import { ALL_WORDS, MAX_WRONG, dailyWord, gameStatus, pickWord, wrongGuesses } from "./logic";

describe("hangman logic", () => {
  it("is still playing until every letter is found", () => {
    expect(gameStatus("rebel", ["r", "e"])).toBe("playing");
    expect(gameStatus("rebel", ["r", "e", "b", "l"])).toBe("win");
  });

  it("loses on the sixth wrong guess", () => {
    const wrong = ["q", "z", "x", "v", "w"];
    expect(gameStatus("rebel", wrong)).toBe("playing");
    expect(wrongGuesses("rebel", [...wrong, "k"])).toHaveLength(MAX_WRONG);
    expect(gameStatus("rebel", [...wrong, "k"])).toBe("lose");
  });

  it("gives everyone the same daily word, and a different one tomorrow", () => {
    const today = new Date(2026, 11, 8);
    const tomorrow = new Date(2026, 11, 9);
    expect(dailyWord(today)).toBe(dailyWord(new Date(2026, 11, 8, 23, 59)));
    expect(dailyWord(today)).not.toBe(dailyWord(tomorrow));
    expect(ALL_WORDS).toContain(dailyWord(today));
  });

  it("never repeats the word it was told to avoid", () => {
    for (let i = 0; i < 50; i++) expect(pickWord("animals", Math.random, "narwhal")).not.toBe("narwhal");
  });

  it("only uses lowercase a-z words", () => {
    for (const w of ALL_WORDS) expect(w).toMatch(/^[a-z]+$/);
  });
});
