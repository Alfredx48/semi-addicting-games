import { describe, expect, it } from "vitest";
import { bestMove, computerMove, result } from "./logic";

const b = (s) => [...s].map((c) => (c === "." ? null : c));

describe("tic-tac-toe logic", () => {
  it("finds rows, columns and diagonals", () => {
    expect(result(b("XXX......"))).toEqual({ winner: "X", line: [0, 1, 2] });
    expect(result(b("O..O..O.."))).toEqual({ winner: "O", line: [0, 3, 6] });
    expect(result(b("..X.X.X.."))).toEqual({ winner: "X", line: [2, 4, 6] });
  });

  it("calls a full board with no line a draw, and an empty board nothing", () => {
    expect(result(b("XOXXOOOXX"))).toEqual({ winner: "draw" });
    expect(result(b("........."))).toBeNull();
  });

  it("takes a win when one is available", () => {
    expect(bestMove(b("OO.XX...."), "O")).toBe(2);
  });

  it("blocks the opponent's win", () => {
    expect(bestMove(b("XX..O...."), "O")).toBe(2);
  });

  it("never loses on impossible, whatever the other side does", () => {
    // Play every possible line of play for X against the impossible computer as O.
    const explore = (board) => {
      const r = result(board);
      if (r) return expect(r.winner).not.toBe("X");
      for (let i = 0; i < 9; i++) {
        if (board[i]) continue;
        const next = [...board];
        next[i] = "X";
        if (!result(next)) next[computerMove(next, "O", "impossible")] = "O";
        explore(next);
      }
    };
    explore(Array(9).fill(null));
  });
});
