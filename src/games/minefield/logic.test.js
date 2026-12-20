import { describe, expect, it } from "vitest";
import { seededRandom } from "../../lib/gameLoop";
import { LEVELS, chord, flagsPlaced, layMines, minesLeft, neighbours, newBoard, reveal, toggleFlag, transposeBoard, transposeLevel, won } from "./logic";

// A board from a picture: * is a mine, . is empty
function fromRows(rows) {
  const cols = rows[0].length;
  const board = newBoard(rows.length, cols, 0);
  const cells = rows.join("").split("").map((ch) => ({ mine: ch === "*", open: false, flag: false, n: 0 }));
  const b = { ...board, cells, mines: cells.filter((c) => c.mine).length, laid: true };
  for (let i = 0; i < cells.length; i++) cells[i].n = neighbours(b, i).filter((j) => cells[j].mine).length;
  return b;
}
const shown = (b) => b.cells.map((c) => (c.open ? (c.mine ? "*" : String(c.n)) : c.flag ? "F" : "#")).join("");

describe("neighbours", () => {
  it("has 3 in a corner, 5 on an edge and 8 inside", () => {
    const b = newBoard(3, 3, 0);
    expect(neighbours(b, 0).sort()).toEqual([1, 3, 4]);
    expect(neighbours(b, 1)).toHaveLength(5);
    expect(neighbours(b, 4)).toHaveLength(8);
  });
});

describe("laying mines", () => {
  it("lays the right number and keeps the first click and its neighbours clear", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { rows, cols, mines } = LEVELS.hard;
      const b = layMines(newBoard(rows, cols, mines), 100, seededRandom(seed));
      expect(b.cells.filter((c) => c.mine)).toHaveLength(mines);
      for (const i of [100, ...neighbours(b, 100)]) expect(b.cells[i].mine).toBe(false);
    }
  });

  it("still keeps the first click safe on a crowded board", () => {
    const b = layMines(newBoard(3, 3, 8), 4, seededRandom(1));
    expect(b.cells[4].mine).toBe(false);
    expect(b.cells.filter((c) => c.mine)).toHaveLength(8);
  });

  it("counts the mines around every cell", () => {
    const b = fromRows(["*..", "...", "..*"]);
    expect(b.cells.map((c) => c.n)).toEqual([0, 1, 0, 1, 2, 1, 0, 1, 0]);
  });
});

describe("revealing", () => {
  it("always survives the first click and opens an area", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { rows, cols, mines } = LEVELS.medium;
      const b = reveal(newBoard(rows, cols, mines), 37, seededRandom(seed));
      expect(b.state).not.toBe("lost");
      expect(b.cells[37].n).toBe(0);
      expect(b.cells.filter((c) => c.open).length).toBeGreaterThan(1);
    }
  });

  it("spreads through zeros and stops at numbers", () => {
    const b = reveal(fromRows(["....", "....", "...*"]), 0);
    expect(shown(b)).toBe("0000" + "0011" + "001F"); // the win flags the last mine for you
    expect(b.state).toBe("won");
  });

  it("does not open flagged cells, even in a spread", () => {
    let b = fromRows(["....", "....", "...*"]);
    b = toggleFlag(b, 1);
    b = reveal(b, 0);
    expect(b.cells[1].open).toBe(false);
    expect(b.state).toBe("playing");
    expect(reveal(b, 1)).toBe(b); // a flagged cell can't be opened until unflagged
  });

  it("loses on a mine and remembers which one", () => {
    const b = reveal(fromRows(["*.", ".."]), 0);
    expect(b.state).toBe("lost");
    expect(b.exploded).toBe(0);
    expect(reveal(b, 3)).toBe(b); // nothing more happens
  });

  it("wins once every safe cell is open, and flags the mines", () => {
    let b = fromRows(["*.", ".."]);
    b = reveal(b, 1);
    b = reveal(b, 2);
    expect(b.state).toBe("playing");
    b = reveal(b, 3);
    expect(b.state).toBe("won");
    expect(won(b)).toBe(true);
    expect(b.cells[0].flag).toBe(true);
  });
});

describe("flags", () => {
  it("toggles on closed cells only and counts what's left", () => {
    let b = fromRows(["*.", ".."]);
    b = toggleFlag(b, 0);
    expect(flagsPlaced(b)).toBe(1);
    expect(minesLeft(b)).toBe(0);
    b = toggleFlag(b, 0);
    expect(minesLeft(b)).toBe(1);
    b = reveal(b, 3);
    expect(toggleFlag(b, 3)).toBe(b);
  });
});

describe("chording", () => {
  it("opens the rest of a number's neighbours once its flags are placed", () => {
    let b = fromRows(["*..", "...", "..."]);
    b = reveal(b, 4); // the middle, a 1
    expect(chord(b, 4)).toBe(b); // no flag yet: nothing happens
    b = toggleFlag(b, 0);
    b = chord(b, 4);
    expect(b.state).toBe("won");
  });

  it("sets off a mine when a flag is in the wrong place", () => {
    let b = fromRows(["*..", "...", "..."]);
    b = reveal(b, 4);
    b = toggleFlag(b, 2);
    b = chord(b, 4);
    expect(b.state).toBe("lost");
    expect(b.exploded).toBe(0);
  });
});

describe("levels", () => {
  it("transposes a wide level for tall screens", () => {
    expect(transposeLevel(LEVELS.hard)).toMatchObject({ rows: 30, cols: 16, mines: 99 });
  });
});

describe("transposeBoard", () => {
  it("turns the squares, their numbers and flags on their side", () => {
    let b = fromRows(["*...", "....", "..*."]);
    b = toggleFlag(reveal(b, 3), 0);
    const t = transposeBoard(b);
    expect([t.rows, t.cols]).toEqual([4, 3]);
    b.cells.forEach((cell, i) => expect(t.cells[(i % 4) * 3 + Math.floor(i / 4)]).toBe(cell));
    t.cells.forEach((cell, i) => {
      if (!cell.mine) expect(cell.n).toBe(neighbours(t, i).filter((j) => t.cells[j].mine).length);
    });
    expect(transposeBoard(t)).toEqual(b);
  });

  it("keeps track of the mine that went off", () => {
    const b = reveal(fromRows(["..*.", "...."]), 2);
    expect(b.state).toBe("lost");
    const t = transposeBoard(b);
    expect(t.cells[t.exploded]).toBe(b.cells[b.exploded]);
  });
});
