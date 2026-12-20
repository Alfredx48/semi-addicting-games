import { useEffect, useRef, useState } from "react";
import Segmented from "../../components/Segmented.jsx";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { playSound } from "../../lib/sound";
import { useStageShape } from "../../lib/stageShape";
import { load, save } from "../../lib/storage";
import { LEVELS, chord, minesLeft, newBoard, reveal, toggleFlag, transposeBoard, transposeLevel } from "./logic";
import "./minefield.css";

const LEVEL_OPTIONS = Object.entries(LEVELS).map(([value, l]) => ({
  value,
  label: l.label,
  title: `${l.cols}×${l.rows}, ${l.mines} mines`,
}));
const TOOLS = [
  { value: "dig", label: "⛏ Dig", title: "Tap opens a square" },
  { value: "flag", label: "⚑ Flag", title: "Tap places or removes a flag" },
];
const LONG_PRESS_MS = 380;
// The frame's record is the Medium time, the classic benchmark
const RECORD_LEVEL = "medium";

export const formatTime = (seconds) => `${seconds.toFixed(1)} s`;

// Hard is 30 wide; on a narrow screen it's turned on its side so squares stay tappable
function levelFor(key) {
  const level = LEVELS[key];
  const narrow = typeof window !== "undefined" && window.matchMedia?.("(max-width: 720px)").matches;
  return narrow && level.cols > level.rows ? transposeLevel(level) : level;
}

export default function Minefield({ onScore }) {
  const [levelKey, setLevelKey] = useState(() => (LEVELS[load("mines-level", "easy")] ? load("mines-level", "easy") : "easy"));
  const [board, setBoard] = useState(() => {
    const l = levelFor(levelKey);
    return newBoard(l.rows, l.cols, l.mines);
  });
  const [tool, setTool] = useState("dig");
  const [focus, setFocus] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [bests, setBests] = useState(() => load("mines-best", {}));
  const [newBest, setNewBest] = useState(false);
  const gridRef = useRef(null);
  const press = useRef({ timer: 0, fired: false });

  // In fullscreen the board lies down or stands up to match the screen, mid-game too
  const shape = useStageShape(gridRef);
  useEffect(() => {
    if (!shape || board.rows === board.cols || board.rows > board.cols === (shape === "tall")) return;
    setBoard(transposeBoard(board));
    setFocus(0);
  }, [shape, board]);

  const playing = board.state === "playing";
  const started = board.laid;

  // The clock runs from the first square opened until the game ends
  useEffect(() => {
    if (!started || !playing) return;
    const id = setInterval(() => setElapsed((performance.now() - startedAt) / 1000), 100);
    return () => clearInterval(id);
  }, [started, playing, startedAt]);

  const restart = (key = levelKey) => {
    const l = levelFor(key);
    setBoard(newBoard(l.rows, l.cols, l.mines));
    setElapsed(0);
    setNewBest(false);
    setFocus(0);
  };

  const changeLevel = (key) => {
    setLevelKey(key);
    save("mines-level", key);
    restart(key);
  };

  const settle = (before, after) => {
    if (after === before) return;
    if (!before.laid && after.laid) setStartedAt(performance.now());
    if (after.state === "lost") {
      playSound("lose");
      if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
    } else if (after.state === "won") {
      const time = before.laid ? (performance.now() - startedAt) / 1000 : 0.1;
      const rounded = Math.max(0.1, Math.round(time * 10) / 10);
      setElapsed(rounded);
      playSound("win");
      const rect = gridRef.current?.getBoundingClientRect();
      confetti(rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 3 } : {});
      const prev = bests[levelKey];
      if (prev == null || rounded < prev) {
        const next = { ...bests, [levelKey]: rounded };
        setBests(next);
        save("mines-best", next);
        setNewBest(true);
      }
      if (levelKey === RECORD_LEVEL) onScore?.(rounded);
    } else {
      const opened = after.cells.filter((c) => c.open).length - before.cells.filter((c) => c.open).length;
      if (opened > 1) playSound("flip");
      else if (opened === 1) playSound("place");
    }
    setBoard(after);
  };

  const open = (i) => {
    const cell = board.cells[i];
    if (cell.open) settle(board, chord(board, i));
    else if (!cell.flag) settle(board, reveal(board, i));
  };
  const flag = (i) => {
    if (!playing || board.cells[i].open) return;
    playSound("tick");
    setBoard(toggleFlag(board, i));
  };
  const act = (i, asFlag) => {
    setFocus(i);
    if (asFlag) flag(i);
    else open(i);
  };

  const indexOf = (e) => {
    const el = e.target.closest?.("[data-i]");
    return el ? Number(el.dataset.i) : -1;
  };

  // Mouse: left opens, right flags. Touch: tap uses the tool, a long press flags.
  const onClick = (e) => {
    const i = indexOf(e);
    if (i < 0) return;
    if (press.current.fired) {
      press.current.fired = false;
      return;
    }
    act(i, tool === "flag" && !board.cells[i].open);
  };
  const onContextMenu = (e) => {
    const i = indexOf(e);
    if (i < 0) return;
    e.preventDefault();
    clearTimeout(press.current.timer);
    if (press.current.fired) return; // the long press already flagged it
    act(i, true);
  };
  const onPointerDown = (e) => {
    const i = indexOf(e);
    press.current.fired = false;
    if (i < 0 || e.pointerType === "mouse") return;
    clearTimeout(press.current.timer);
    press.current.timer = setTimeout(() => {
      press.current.fired = true;
      if (navigator.vibrate) navigator.vibrate(15);
      act(i, tool !== "flag"); // in flag mode a long press digs instead
    }, LONG_PRESS_MS);
  };
  const cancelPress = () => clearTimeout(press.current.timer);

  // Keyboard: arrows move, Space or Enter opens, F flags. One square is tabbable at a time.
  const onKeyDown = (e) => {
    const { rows, cols } = board;
    const r = Math.floor(focus / cols);
    const c = focus % cols;
    const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dr, dc] = moves[e.key];
      const next = Math.min(rows - 1, Math.max(0, r + dr)) * cols + Math.min(cols - 1, Math.max(0, c + dc));
      setFocus(next);
      gridRef.current?.querySelector(`[data-i="${next}"]`)?.focus();
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      flag(focus);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      open(focus);
    }
  };

  const shownTime = board.state === "won" ? elapsed : started ? elapsed : 0;
  const best = bests[levelKey];
  const over = board.state !== "playing";

  const label = (cell, i) => {
    const pos = `Row ${Math.floor(i / board.cols) + 1}, column ${(i % board.cols) + 1}`;
    if (cell.open) return `${pos}: ${cell.mine ? "mine" : cell.n ? cell.n : "empty"}`;
    if (over && cell.mine) return `${pos}: mine${cell.flag ? ", flagged" : ""}`;
    if (over && cell.flag) return `${pos}: wrong flag`;
    return `${pos}: ${cell.flag ? "flagged" : "hidden"}`;
  };

  return (
    <div className="mf fs-wide">
      <div className="fs-side">
      <div className="game-row">
        <Segmented label="Board" options={LEVEL_OPTIONS} value={levelKey} onChange={changeLevel} />
        <Segmented label="Tap to" options={TOOLS} value={tool} onChange={setTool} />
        <SoundToggle />
      </div>

      <div className="mf-hud">
        <div><span>Mines</span>{minesLeft(board)}</div>
        <div><span>Time</span>{formatTime(shownTime)}</div>
        <div><span>Best</span>{best == null ? "—" : formatTime(best)}</div>
        <button className="btn small" onClick={() => restart()}>New board</button>
      </div>

      <p className={`mf-status${board.state === "won" ? " won" : board.state === "lost" ? " lost" : ""}`} aria-live="polite">
        {board.state === "won"
          ? `Cleared in ${formatTime(elapsed)}${newBest ? " · New best!" : ""}`
          : board.state === "lost"
            ? "Boom. Every mine is shown; ✕ marks a wrong flag."
            : started
              ? "Numbers count the mines touching a square."
              : "Your first square is always safe."}
      </p>

      </div>

      <div className="fs-fit">
      <div className="mf-wrap" style={{ "--cols": board.cols, "--rows": board.rows }}>
        <div
          ref={gridRef}
          className={`mf-grid${over ? " over" : ""}`}
          role="group"
          aria-label={`Minefield, ${board.rows} rows by ${board.cols} columns`}
          onClick={onClick}
          onContextMenu={onContextMenu}
          onPointerDown={onPointerDown}
          onPointerUp={cancelPress}
          onPointerLeave={cancelPress}
          onPointerCancel={cancelPress}
          onKeyDown={onKeyDown}
        >
          {board.cells.map((cell, i) => {
            const wrongFlag = over && cell.flag && !cell.mine;
            const showMine = (cell.open && cell.mine) || (board.state === "lost" && cell.mine && !cell.flag);
            const classes = [
              "mf-cell",
              cell.open ? "open" : "closed",
              cell.open && cell.n ? `n${cell.n}` : "",
              i === board.exploded ? "boom" : "",
              wrongFlag ? "wrong" : "",
            ].filter(Boolean).join(" ");
            return (
              <button
                key={i}
                type="button"
                data-i={i}
                className={classes}
                tabIndex={i === focus ? 0 : -1}
                aria-label={label(cell, i)}
                onFocus={() => setFocus(i)}
              >
                {wrongFlag ? "✕" : cell.flag ? <Flag /> : showMine ? <Mine /> : cell.open && cell.n ? cell.n : ""}
              </button>
            );
          })}
        </div>
      </div>
      </div>
      <p className="mf-help">
        Right-click or long-press to flag. Click a number whose flags are all placed to open the rest around it.
        Keyboard: arrows, Space to open, F to flag.
      </p>
    </div>
  );
}

function Flag() {
  return (
    <svg viewBox="0 0 20 20" className="mf-icon" aria-hidden="true">
      <path d="M6 3v14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M7 3.5l9 3.5-9 3.5z" fill="#ff4f6d" />
    </svg>
  );
}

function Mine() {
  return (
    <svg viewBox="0 0 20 20" className="mf-icon" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M10 2.5v15M2.5 10h15M4.7 4.7l10.6 10.6M15.3 4.7L4.7 15.3" />
      </g>
      <circle cx="10" cy="10" r="5" fill="currentColor" />
      <circle cx="8.2" cy="8.2" r="1.4" fill="#fff" opacity="0.8" />
    </svg>
  );
}
