import { describe, expect, it } from "vitest";
import { PATTERNS, SHAPES, cloneBoard, fingerprint, newBoard, nextGeneration, population, seedPattern, setCell, stamp } from "./life";

const alive = (board) => {
  const out = [];
  board.cells.forEach((c, i) => c && out.push([Math.floor(i / board.cols), i % board.cols]));
  return out;
};
const withCells = (rows, cols, points) => {
  const b = newBoard(rows, cols);
  for (const [r, c] of points) setCell(b, r, c, true);
  return b;
};

describe("living garden", () => {
  it("keeps an empty board empty", () => expect(population(nextGeneration(newBoard(10, 10)))).toBe(0));

  it("a block stays put and grows older", () => {
    const block = withCells(8, 8, [[3, 3], [3, 4], [4, 3], [4, 4]]);
    const next = nextGeneration(block);
    expect(alive(next)).toEqual(alive(block));
    expect(next.age[3 * 8 + 3]).toBe(1);
    expect(nextGeneration(next).age[3 * 8 + 3]).toBe(2);
  });

  it("a blinker flips between across and down, and newborns start at age 0", () => {
    const across = withCells(9, 9, [[4, 3], [4, 4], [4, 5]]);
    const down = nextGeneration(across);
    expect(alive(down)).toEqual([[3, 4], [4, 4], [5, 4]]);
    expect(down.age[3 * 9 + 4]).toBe(0);
    expect(down.age[4 * 9 + 4]).toBe(1);
    expect(alive(nextGeneration(down))).toEqual(alive(across));
  });

  it("wraps neighbours across the edges, unless wrapping is off", () => {
    const edge = withCells(6, 6, [[0, 5], [0, 0], [0, 1]]);
    expect(alive(nextGeneration(edge))).toEqual([[0, 0], [1, 0], [5, 0]]);
    expect(alive(nextGeneration(edge, { wrap: false }))).toEqual([]); // the pair starves without its far neighbour
  });

  it("a glider comes back to its shape four generations later, one step over", () => {
    let b = newBoard(12, 12);
    stamp(b, "glider", 2, 2);
    const start = alive(b);
    for (let i = 0; i < 4; i++) b = nextGeneration(b);
    expect(alive(b)).toEqual(start.map(([r, c]) => [r + 1, c + 1]));
  });

  it("the glider gun keeps growing", () => {
    let b = newBoard(80, 100);
    seedPattern(b, "gun");
    expect(population(b)).toBe(SHAPES.gun.length);
    for (let i = 0; i < 120; i++) b = nextGeneration(b, { wrap: false });
    expect(population(b)).toBeGreaterThan(SHAPES.gun.length + 10);
  });

  it("on a narrow board the gun is laid on its side so it fits", () => {
    const b = seedPattern(newBoard(40, 26), "gun");
    expect(population(b)).toBe(SHAPES.gun.length);
    expect(alive(b).every(([, c]) => c < 12)).toBe(true);
  });

  it("every pattern seeds cells on the board", () => {
    for (const name of PATTERNS) {
      const b = seedPattern(newBoard(28, 44), name, { random: () => 0.1 });
      expect(population(b)).toBeGreaterThan(0);
      expect(b.cells.length).toBe(28 * 44);
    }
  });

  it("the fingerprint matches equal gardens and tells different ones apart", () => {
    const a = seedPattern(newBoard(20, 20), "rpentomino");
    expect(fingerprint(cloneBoard(a))).toBe(fingerprint(a));
    expect(fingerprint(nextGeneration(a))).not.toBe(fingerprint(a));
  });

  it("cells outside the board are ignored", () => {
    const b = newBoard(4, 4);
    setCell(b, -1, 2, true);
    setCell(b, 2, 9, true);
    expect(population(b)).toBe(0);
  });
});
