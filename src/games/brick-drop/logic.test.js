import { describe, expect, it } from "vitest";
import {
  COLS, ROWS, LOCK_DELAY_MS, addGarbage, dropDistance, emptyBoard, fits, gravityMs, hardDrop, hold, lock,
  move, newBag, newGame, pieceCells, rotate, seededRandom, softDrop, tick,
} from "./logic";

const game = (overrides = {}) => ({ ...newGame({ seed: 1 }), ...overrides });
const piece = (type, x, y, rot = 0) => ({ type, rot, x, y, lockMs: 0, resets: 0 });
// A board with the bottom `n` rows full except column `gap`
function stacked(n, gap = 0) {
  const board = emptyBoard();
  for (let y = ROWS - n; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (x !== gap) board[y][x] = "G";
  return board;
}

describe("brick drop pieces", () => {
  it("returns to the same cells after four rotations", () => {
    for (const t of ["I", "J", "L", "S", "T", "Z"]) expect(pieceCells(t, 4)).toEqual(pieceCells(t, 0));
  });

  it("deals every piece once per bag", () => {
    const bag = newBag(seededRandom(7));
    expect([...bag].sort()).toEqual(["I", "J", "L", "O", "S", "T", "Z"]);
  });

  it("deals the same pieces for the same seed", () => {
    expect(newGame({ seed: 5 }).queue).toEqual(newGame({ seed: 5 }).queue);
  });
});

describe("moving and rotating", () => {
  it("stops at the walls", () => {
    let s = game({ active: piece("O", 0, 5) });
    s = move(s, -1);
    expect(s.active.x).toBe(0);
    s = game({ active: piece("O", COLS - 2, 5) });
    expect(move(s, 1).active.x).toBe(COLS - 2);
  });

  it("kicks a T off the right wall when rotating", () => {
    // T pointing left, flush with the right wall: rotating would poke outside without a kick
    const s = game({ active: piece("T", COLS - 2, 5, 3) });
    expect(fits(s.board, "T", 0, COLS - 2, 5)).toBe(false);
    const r = rotate(s, 1);
    expect(r.active.rot).toBe(0);
    expect(fits(r.board, r.active.type, r.active.rot, r.active.x, r.active.y)).toBe(true);
  });

  it("kicks an upright I away from the left wall", () => {
    const s = game({ active: piece("I", -2, 5, 1) });
    const r = rotate(s, 1);
    expect(r.active.rot).toBe(2);
    expect(fits(r.board, "I", 2, r.active.x, r.active.y)).toBe(true);
  });

  it("does not rotate the O", () => {
    const s = game({ active: piece("O", 4, 5) });
    expect(rotate(s, 1)).toBe(s);
  });
});

describe("dropping, locking and clearing", () => {
  it("hard drop falls all the way and scores 2 per row", () => {
    const s = game({ active: piece("O", 4, 0) });
    const d = dropDistance(s.board, s.active);
    expect(d).toBe(ROWS - 2);
    const after = hardDrop(s);
    expect(after.score).toBe(d * 2);
    expect(after.board[ROWS - 1][4]).toBe("O");
    expect(after.pieces).toBe(1);
  });

  it("soft drop moves one row and scores 1", () => {
    const s = game({ active: piece("T", 3, 2) });
    const after = softDrop(s);
    expect(after.active.y).toBe(3);
    expect(after.score).toBe(1);
  });

  it("clears four rows with an I and scores a Quad", () => {
    const s = game({ board: stacked(4, 9), active: piece("I", 7, ROWS - 4, 1), level: 1 });
    const after = lock(s);
    expect(after.lines).toBe(4);
    expect(after.lastClear.label).toBe("All clear!");
    expect(after.score).toBe(800 + 1000);
    expect(after.board.every((row) => row.every((c) => !c))).toBe(true);
  });

  it("pays more for back-to-back quads and combos", () => {
    const base = game({ board: stacked(4, 9), active: piece("I", 7, ROWS - 4, 1), backToBack: true, combo: 0 });
    // stack one extra junk row on top so it isn't an all clear
    base.board[ROWS - 5][0] = "G";
    const after = lock(base);
    // 800 × 1.5 for back-to-back, plus 50 × combo 1
    expect(after.lastClear.points).toBe(1200 + 50);
  });

  it("levels up every 10 lines", () => {
    const s = game({ board: stacked(1, 0), active: piece("I", -2, ROWS - 4, 1), lines: 9 }); // upright I fills column 0
    expect(lock(s).level).toBe(2);
  });
});

describe("hold", () => {
  it("swaps once per piece", () => {
    const s = game();
    const first = s.active.type;
    const held = hold(s);
    expect(held.hold).toBe(first);
    expect(held.canHold).toBe(false);
    expect(hold(held)).toBe(held);
    const back = hold({ ...held, canHold: true });
    expect(back.active.type).toBe(first);
  });
});

describe("time", () => {
  it("gravity pulls the piece down one row per interval", () => {
    const s = game({ active: piece("T", 3, 2), level: 1 });
    expect(tick(s, gravityMs(1) + 1).active.y).toBe(3);
  });

  it("locks a grounded piece after the lock delay, not before", () => {
    const s = game({ active: piece("O", 4, ROWS - 2) });
    expect(tick(s, LOCK_DELAY_MS - 1).pieces).toBe(0);
    expect(tick(tick(s, LOCK_DELAY_MS - 1), 1).pieces).toBe(1);
  });

  it("panic mode pushes a junk row with one gap", () => {
    const s = game({ mode: "panic", active: piece("T", 3, 2) });
    const after = addGarbage(s);
    expect(after.board[ROWS - 1].filter(Boolean)).toHaveLength(COLS - 1);
  });

  it("ends the game when a new piece has nowhere to go", () => {
    const board = emptyBoard();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (x !== 0 || y < 4) board[y][x] = y < 4 && x > 2 && x < 7 ? "G" : board[y][x];
    const s = game({ board, active: piece("O", 0, ROWS - 2) });
    expect(lock(s).over).toBe(true);
  });
});

describe("holding with the stack at the top", () => {
  it("ends the game when the held piece has no room to come in", () => {
    const board = emptyBoard();
    board[2][4] = "G";
    const next = hold(game({ board, active: piece("I", 3, 0), hold: "T" }));
    expect(next.active.type).toBe("T");
    expect(next.over).toBe(true);
  });
});
