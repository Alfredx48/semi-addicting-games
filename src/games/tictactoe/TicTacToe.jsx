import { useEffect, useState } from "react";
import { load, save } from "../../lib/storage";
import { computerMove, result } from "./logic";
import "./tictactoe.css";

const EMPTY = Array(9).fill(null);

// Drawn marks: the display font's O looks like a zero, and text glyphs change
// the row height. These scale with the cell instead.
function Mark({ v }) {
  return (
    <svg className="mark" viewBox="0 0 100 100" aria-hidden="true">
      {v === "X" ? (
        <path d="M24 24 L76 76 M76 24 L24 76" />
      ) : (
        <circle cx="50" cy="50" r="27" />
      )}
    </svg>
  );
}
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

  const newRound = (first) => {
    setStarter(first);
    setBoard(EMPTY);
  };

  // Alternate who starts so the computer (or your friend) gets to go first too.
  const reset = () => newRound(starter === "X" ? "O" : "X");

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
      ? moves === 0 ? "Computer goes first this round…" : "Computer is thinking…"
      : opponent === "cpu"
        ? "Your turn (X)"
        : moves === 0 ? `${turn} goes first` : `${turn}'s turn`;

  return (
    <div className="ttt">
      <div className="game-row">
        <button className="btn small" aria-pressed={opponent === "cpu"} onClick={() => { setOpponent("cpu"); newRound("X"); }}>vs. Computer</button>
        <button className="btn small" aria-pressed={opponent === "friend"} onClick={() => { setOpponent("friend"); newRound("X"); }}>vs. a friend</button>
      </div>
      {opponent === "cpu" && (
        <div className="game-row">
          {LEVELS.map((l) => (
            <button key={l} className="btn small" aria-pressed={level === l} onClick={() => { setLevel(l); newRound("X"); }}>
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
            {v && <Mark v={v} />}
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
