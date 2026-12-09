import { useEffect, useState } from "react";
import { load, save } from "../../lib/storage";
import { computerMove, result } from "./logic";
import "./tictactoe.css";

const EMPTY = Array(9).fill(null);
const LEVELS = ["easy", "medium", "impossible"];

export default function TicTacToe({ onScore }) {
  const [opponent, setOpponent] = useState("cpu"); // "cpu" | "friend"
  const [level, setLevel] = useState("medium");
  const [board, setBoard] = useState(EMPTY);
  const [starter, setStarter] = useState("X");
  const [tally, setTally] = useState(() => load("ttt:tally", { X: 0, O: 0, draw: 0 }));
  const [cpuWins, setCpuWins] = useState(() => load("ttt:cpuWins", 0));

  const moves = board.filter(Boolean).length;
  const turn = (moves % 2 === 0) === (starter === "X") ? "X" : "O";
  const outcome = result(board);
  const cpuTurn = opponent === "cpu" && turn === "O" && !outcome;

  const record = (next) => {
    const r = result(next);
    if (!r) return;
    const t = { ...tally, [r.winner]: tally[r.winner] + 1 };
    setTally(t);
    save("ttt:tally", t);
    if (opponent === "cpu" && r.winner === "X") {
      setCpuWins(cpuWins + 1);
      save("ttt:cpuWins", cpuWins + 1);
      onScore(cpuWins + 1);
    }
  };

  const play = (i, mark) => {
    if (board[i] || outcome) return;
    const next = [...board];
    next[i] = mark;
    setBoard(next);
    record(next);
  };

  // The computer "thinks" for a beat so it doesn't feel instant.
  useEffect(() => {
    if (!cpuTurn) return;
    const t = setTimeout(() => play(computerMove(board, "O", level), "O"), 450);
    return () => clearTimeout(t);
  });

  const reset = () => {
    // Alternate who starts so the computer gets to go first sometimes.
    setStarter((s) => (s === "X" ? "O" : "X"));
    setBoard(EMPTY);
  };

  const resetTally = () => {
    const t = { X: 0, O: 0, draw: 0 };
    setTally(t);
    save("ttt:tally", t);
  };

  const oName = opponent === "cpu" ? "Computer" : "O";
  const status = outcome
    ? outcome.winner === "draw"
      ? "It's a draw. Moral victory."
      : `${outcome.winner === "O" ? oName : opponent === "cpu" ? "You" : "X"} won!`
    : cpuTurn
      ? "Computer is thinking…"
      : opponent === "cpu"
        ? "Your turn (X)"
        : `${turn}'s turn`;

  return (
    <div className="ttt">
      <div className="game-row">
        <button className="btn small" aria-pressed={opponent === "cpu"} onClick={() => { setOpponent("cpu"); setBoard(EMPTY); }}>vs. Computer</button>
        <button className="btn small" aria-pressed={opponent === "friend"} onClick={() => { setOpponent("friend"); setBoard(EMPTY); }}>vs. a friend</button>
      </div>
      {opponent === "cpu" && (
        <div className="game-row">
          {LEVELS.map((l) => (
            <button key={l} className="btn small" aria-pressed={level === l} onClick={() => { setLevel(l); setBoard(EMPTY); }}>
              {l[0].toUpperCase() + l.slice(1)}
            </button>
          ))}
        </div>
      )}

      <div className="hud">
        <div><span>{opponent === "cpu" ? "You " : "X "}</span>{tally.X}</div>
        <div><span>Draws </span>{tally.draw}</div>
        <div><span>{oName} </span>{tally.O}</div>
      </div>

      <p className={`banner${outcome ? (outcome.winner === "O" && opponent === "cpu" ? " lose" : " win") : ""}`} role="status">
        {status}
      </p>

      <div className="ttt-board" role="grid" aria-label="Board">
        {board.map((v, i) => (
          <button
            key={i}
            className={`ttt-cell${outcome?.line?.includes(i) ? " won" : ""}${v ? ` ${v}` : ""}`}
            aria-label={v ? `Square ${i + 1}, ${v}` : `Square ${i + 1}, empty`}
            disabled={Boolean(v) || Boolean(outcome) || cpuTurn}
            onClick={() => play(i, turn)}
          >
            {v && <span className="mark">{v}</span>}
          </button>
        ))}
      </div>

      <div className="game-row">
        <button className="btn primary" onClick={reset}>{outcome ? "Play again" : "Restart"}</button>
        <button className="btn small" onClick={resetTally}>Reset score</button>
      </div>
    </div>
  );
}
