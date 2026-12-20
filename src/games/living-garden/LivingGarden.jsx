import { useEffect, useRef, useState } from "react";
import Segmented from "../../components/Segmented.jsx";
import { fitCanvas, useFrameLoop } from "../../lib/gameLoop";
import { load, save } from "../../lib/storage";
import { cloneBoard, fingerprint, newBoard, nextGeneration, population, seedPattern, setCell, stamp } from "./life";
import "./living-garden.css";

const PATTERN_NAMES = {
  garden: "Little garden",
  gliders: "Travelling gliders",
  pulsar: "Pulsar",
  gun: "Glider gun",
  rpentomino: "R-pentomino",
  random: "Wild growth",
};
const SPEEDS = [
  { value: 450, label: "Slow" },
  { value: 180, label: "Normal" },
  { value: 60, label: "Fast" },
];
const TOOLS = [
  { value: "plant", label: "Plant", title: "Click or drag to plant; start on a plant to pull them up" },
  { value: "weed", label: "Weed", title: "Click or drag to clear cells" },
  { value: "glider", label: "Glider", title: "Click to drop a glider" },
];
const HISTORY = 40;
const PETALS = ["#ff7eb6", "#c99bff", "#ffd23f", "#ff9b5e", "#7fdcff"];

// A narrow screen gets a taller board, so cells stay big enough to tap
const boardSize = (width) => (width < 560 ? { rows: 40, cols: 26 } : { rows: 30, cols: 50 });

function draw(ctx, w, h, board, fade, cursor, showCursor) {
  const cell = Math.min(w / board.cols, h / board.rows);
  const ox = (w - cell * board.cols) / 2;
  const oy = (h - cell * board.rows) / 2;
  ctx.fillStyle = "#16241c";
  ctx.fillRect(0, 0, w, h);
  // Soil rows
  ctx.fillStyle = "#1b2c22";
  for (let r = 0; r < board.rows; r += 2) ctx.fillRect(ox, oy + r * cell, cell * board.cols, cell);
  for (let i = 0; i < board.cells.length; i++) {
    const r = Math.floor(i / board.cols);
    const c = i % board.cols;
    const x = ox + c * cell + cell / 2;
    const y = oy + r * cell + cell / 2;
    if (!board.cells[i]) {
      // Where something just died, the ground stays dark for a moment
      if (fade[i] > 0.02) {
        ctx.fillStyle = `rgb(80 60 40 / ${fade[i] * 0.3})`;
        ctx.fillRect(x - cell * 0.35, y - cell * 0.35, cell * 0.7, cell * 0.7);
      }
      continue;
    }
    const age = board.age[i];
    if (age === 0) {
      // A sprout
      ctx.fillStyle = "#9dff7a";
      ctx.beginPath();
      ctx.arc(x, y, cell * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else if (age < 6) {
      ctx.fillStyle = "#4fcf6a";
      ctx.beginPath();
      ctx.ellipse(x - cell * 0.12, y, cell * 0.3, cell * 0.18, -0.6, 0, Math.PI * 2);
      ctx.ellipse(x + cell * 0.12, y, cell * 0.3, cell * 0.18, 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Older cells flower, each spot with its own colour
      const petal = PETALS[(r * 7 + c * 13) % PETALS.length];
      const big = age < 20 ? 0.26 : 0.34;
      ctx.fillStyle = "#2f8f4a";
      ctx.fillRect(x - cell * 0.45, y - cell * 0.45, cell * 0.9, cell * 0.9);
      ctx.fillStyle = petal;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * cell * 0.17, y + Math.sin(a) * cell * 0.17, cell * big * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#fff3b0";
      ctx.beginPath();
      ctx.arc(x, y, cell * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (showCursor) {
    ctx.strokeStyle = "#3df2ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + cursor.c * cell + 1, oy + cursor.r * cell + 1, cell - 2, cell - 2);
  }
  return { cell, ox, oy };
}

export default function LivingGarden() {
  const canvasRef = useRef(null);
  const layout = useRef({ cell: 10, ox: 0, oy: 0 });
  const size = useRef(boardSize(typeof window === "undefined" ? 1000 : window.innerWidth));
  const [pattern, setPattern] = useState(() => load("garden-pattern", "garden"));
  const boardRef = useRef(null);
  if (!boardRef.current) boardRef.current = seedPattern(newBoard(size.current.rows, size.current.cols), pattern);
  const fade = useRef(new Float32Array(size.current.rows * size.current.cols));
  const history = useRef([]);
  const seen = useRef(new Map()); // fingerprint -> generation, for spotting repeats
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(() => load("garden-speed", 180));
  const [tool, setTool] = useState("plant");
  const [wrap, setWrap] = useState(pattern !== "gun");
  const [stats, setStats] = useState(() => ({ gen: 0, alive: population(boardRef.current), peak: population(boardRef.current), note: "" }));
  const [cursor, setCursor] = useState({ r: Math.floor(size.current.rows / 2), c: Math.floor(size.current.cols / 2) });
  const [focused, setFocused] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const paint = useRef(null); // the value a drag is painting, while the pointer is down
  const sinceStep = useRef(0);
  const gen = useRef(0);

  const refresh = (note) => {
    const alive = population(boardRef.current);
    setStats((s) => ({ gen: gen.current, alive, peak: Math.max(s.peak, alive), note: note ?? s.note }));
    setCanUndo(history.current.length > 0);
  };

  const remember = () => {
    history.current.push({ board: cloneBoard(boardRef.current), gen: gen.current });
    if (history.current.length > HISTORY) history.current.shift();
  };

  const advance = () => {
    remember();
    const before = boardRef.current;
    const next = nextGeneration(before, { wrap });
    for (let i = 0; i < next.cells.length; i++) fade.current[i] = before.cells[i] && !next.cells[i] ? 1 : fade.current[i] * 0.8;
    boardRef.current = next;
    gen.current++;
    const alive = population(next);
    let note = "";
    if (!alive) note = "The garden is empty. Plant something, or undo.";
    else {
      const print = fingerprint(next);
      const was = seen.current.get(print);
      if (was != null) {
        const period = gen.current - was;
        note = period === 1 ? `Settled into a still life at generation ${was}.` : `Repeating every ${period} generations.`;
      }
      seen.current.set(print, gen.current);
      if (seen.current.size > 120) seen.current.delete(seen.current.keys().next().value);
    }
    if (!alive || (note && note.startsWith("Settled"))) setRunning(false);
    refresh(note);
  };

  const resetTracking = () => {
    seen.current = new Map();
    fade.current.fill(0);
  };

  const seed = (name = pattern) => {
    remember();
    setRunning(false);
    seedPattern(boardRef.current, name);
    gen.current = 0;
    resetTracking();
    setStats({ gen: 0, alive: population(boardRef.current), peak: population(boardRef.current), note: "" });
    setCanUndo(true);
  };

  const clear = () => {
    remember();
    setRunning(false);
    boardRef.current = newBoard(size.current.rows, size.current.cols);
    gen.current = 0;
    resetTracking();
    setStats({ gen: 0, alive: 0, peak: 0, note: "A fresh bed. Plant some cells." });
    setCanUndo(true);
  };

  const undo = () => {
    const prev = history.current.pop();
    if (!prev) return;
    setRunning(false);
    boardRef.current = prev.board;
    gen.current = prev.gen;
    resetTracking();
    refresh("");
  };

  // Editing changes the garden, so any repeat seen so far no longer counts
  const edited = () => {
    seen.current = new Map();
    refresh("");
  };

  const cellAt = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const { cell, ox, oy } = layout.current;
    const c = Math.floor((e.clientX - rect.left - ox) / cell);
    const r = Math.floor((e.clientY - rect.top - oy) / cell);
    const b = boardRef.current;
    return r >= 0 && c >= 0 && r < b.rows && c < b.cols ? { r, c } : null;
  };

  const onPointerDown = (e) => {
    if (e.button > 0) return;
    const at = cellAt(e);
    if (!at) return;
    remember();
    const b = boardRef.current;
    setCursor(at);
    if (tool === "glider") {
      stamp(b, "glider", at.r, at.c);
      edited();
      return;
    }
    paint.current = tool === "weed" ? 0 : b.cells[at.r * b.cols + at.c] ? 0 : 1;
    setCell(b, at.r, at.c, paint.current);
    canvasRef.current.setPointerCapture?.(e.pointerId);
    edited();
  };
  const onPointerMove = (e) => {
    if (paint.current == null) return;
    const at = cellAt(e);
    if (!at) return;
    const b = boardRef.current;
    if (b.cells[at.r * b.cols + at.c] !== paint.current) {
      setCell(b, at.r, at.c, paint.current);
      edited();
    }
  };
  const onPointerUp = () => {
    paint.current = null;
  };

  const onKeyDown = (e) => {
    const b = boardRef.current;
    const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dr, dc] = moves[e.key];
      setCursor((cur) => ({ r: (cur.r + dr + b.rows) % b.rows, c: (cur.c + dc + b.cols) % b.cols }));
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      remember();
      if (tool === "glider") stamp(b, "glider", cursor.r, cursor.c);
      else setCell(b, cursor.r, cursor.c, tool === "weed" ? 0 : !b.cells[cursor.r * b.cols + cursor.c]);
      edited();
    }
  };

  // Global shortcuts: P grows or pauses, S steps
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input,textarea,select") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "p" || e.key === "P") setRunning((r) => !r);
      else if (e.key === "s" || e.key === "S") {
        setRunning(false);
        advanceRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  useFrameLoop((dt) => {
    if (running) {
      sinceStep.current += dt * 1000;
      if (sinceStep.current >= speed) {
        sinceStep.current = 0;
        advance();
      }
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    layout.current = draw(ctx, w, h, boardRef.current, fade.current, cursor, focused);
  });

  const b = boardRef.current;

  return (
    <div className="lg fs-stack">
      <div className="fs-side">
      <div className="game-row">
        <button className="btn primary" aria-pressed={running} onClick={() => setRunning((r) => !r)} disabled={!stats.alive && !running}>
          {running ? "Pause" : "Grow"}
        </button>
        <button className="btn small" onClick={() => { setRunning(false); advance(); }} disabled={running}>Step</button>
        <button className="btn small" onClick={undo} disabled={!canUndo}>Undo</button>
        <button className="btn small" onClick={clear}>Clear</button>
      </div>

      <div className="game-row">
        <label className="lg-select">
          <span>Seed</span>
          <select
            value={pattern}
            onChange={(e) => {
              setPattern(e.target.value);
              save("garden-pattern", e.target.value);
              if (e.target.value === "gun") setWrap(false); // its gliders would loop round and wreck it
              seed(e.target.value);
            }}
          >
            {Object.entries(PATTERN_NAMES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <button className="btn small" onClick={() => seed()} title="Plant this seed again">Replant</button>
        <Segmented label="Speed" options={SPEEDS} value={speed} onChange={(v) => { setSpeed(v); save("garden-speed", v); }} />
      </div>

      <div className="game-row">
        <Segmented label="Tool" options={TOOLS} value={tool} onChange={setTool} />
        <label className="lg-check">
          <input type="checkbox" checked={wrap} onChange={(e) => { setWrap(e.target.checked); edited(); }} />
          Wrap around the edges
        </label>
      </div>

      </div>

      <div className="fs-fit">
      <div className="lg-board" style={{ "--shape": b.cols / b.rows }}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="application"
          aria-label={`Garden, ${b.cols} by ${b.rows}. Arrow keys move, Space plants or clears. Row ${cursor.r + 1}, column ${cursor.c + 1}: ${b.cells[cursor.r * b.cols + cursor.c] ? "alive" : "empty"}.`}
          style={{ aspectRatio: `${b.cols} / ${b.rows}` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </div>

      </div>

      <div className="fs-side">
      <div className="lg-readout" aria-live="polite">
        <div><span>Generation</span>{stats.gen}</div>
        <div><span>Alive</span>{stats.alive}</div>
        <div><span>Peak</span>{stats.peak}</div>
      </div>
      <p className="lg-note" role="status">{stats.note || (running ? "Growing…" : "Paused. Plant cells, then press Grow.")}</p>
      </div>
    </div>
  );
}
