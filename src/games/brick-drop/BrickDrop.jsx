import { useCallback, useEffect, useRef, useState } from "react";
import Segmented from "../../components/Segmented.jsx";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import {
  COLS, HIDDEN, ROWS, dropDistance, hardDrop, hold, move, newGame, pieceCells, rotate, softDrop, tick,
} from "./logic";
import "./brick-drop.css";

const COLORS = {
  I: "#3df2ff", J: "#4d7cff", L: "#ff9f1c", O: "#ffd23f", S: "#4dff9e", T: "#b44dff", Z: "#ff4f6d", G: "#6b5b8a",
};
const VISIBLE = ROWS - HIDDEN;
const DAS_MS = 150; // how long an arrow is held before it starts repeating
const ARR_MS = 45; // repeat rate after that
const SOFT_MS = 40; // soft drop repeat

const MODES = [
  { value: "marathon", label: "Marathon", title: "Clear lines, level up, go as long as you can" },
  { value: "panic", label: "Panic", title: "Junk rows rise from the bottom, faster every level" },
];

// One brick: a bright face with a highlight and a darker edge
function brick(ctx, x, y, size, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "rgb(255 255 255 / 0.35)";
  ctx.fillRect(x, y, size, size * 0.16);
  ctx.fillRect(x, y, size * 0.16, size);
  ctx.fillStyle = "rgb(0 0 0 / 0.3)";
  ctx.fillRect(x, y + size * 0.84, size, size * 0.16);
  ctx.fillRect(x + size * 0.84, y, size * 0.16, size);
  ctx.globalAlpha = 1;
}

function drawBoard(canvas, s, flashRows) {
  const ctx = canvas.getContext("2d");
  const cell = canvas.width / COLS;
  ctx.fillStyle = "#0d0619";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgb(255 255 255 / 0.05)";
  ctx.lineWidth = 1;
  for (let x = 1; x < COLS; x++) {
    ctx.beginPath(); ctx.moveTo(x * cell, 0); ctx.lineTo(x * cell, canvas.height); ctx.stroke();
  }
  for (let y = 1; y < VISIBLE; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * cell); ctx.lineTo(canvas.width, y * cell); ctx.stroke();
  }
  // Panic mode: a red glow creeps up as the stack gets taller
  if (s.mode === "panic") {
    const top = s.board.findIndex((row) => row.some(Boolean));
    const danger = top === -1 ? 0 : Math.max(0, 1 - (top - HIDDEN) / 8);
    if (danger > 0) {
      const g = ctx.createLinearGradient(0, 0, 0, canvas.height * 0.5);
      g.addColorStop(0, `rgb(255 79 109 / ${0.35 * danger})`);
      g.addColorStop(1, "rgb(255 79 109 / 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }
  for (let y = HIDDEN; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const t = s.board[y][x];
      if (t) brick(ctx, x * cell, (y - HIDDEN) * cell, cell, COLORS[t]);
    }
  if (!s.over) {
    const a = s.active;
    const ghost = a.y + dropDistance(s.board, a);
    for (const [cx, cy] of pieceCells(a.type, a.rot)) {
      const gy = ghost + cy - HIDDEN;
      if (gy >= 0) {
        ctx.strokeStyle = COLORS[a.type];
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = Math.max(1.5, cell * 0.07);
        ctx.strokeRect((a.x + cx) * cell + 2, gy * cell + 2, cell - 4, cell - 4);
        ctx.globalAlpha = 1;
      }
    }
    for (const [cx, cy] of pieceCells(a.type, a.rot)) {
      const y = a.y + cy - HIDDEN;
      if (y >= 0) brick(ctx, (a.x + cx) * cell, y * cell, cell, COLORS[a.type]);
    }
  }
  if (flashRows) {
    ctx.fillStyle = "rgb(255 255 255 / 0.5)";
    ctx.fillRect(0, canvas.height - flashRows * cell, canvas.width, flashRows * cell);
  }
}

// Small preview of a piece, centred in its box
function MiniPiece({ type, dim }) {
  const ref = useRef(null);
  // 80 pixels is plenty in a window; the bigger panels in fullscreen need more to stay sharp
  const [px, setPx] = useState(80);
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const w = entry.target.clientWidth;
      setPx(w > 64 ? Math.round(w * Math.min(window.devicePixelRatio || 1, 2)) : 80);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const canvas = ref.current;
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d");
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    if (!type) return;
    const cells = pieceCells(type, 0);
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const w = Math.max(...xs) - Math.min(...xs) + 1;
    const h = Math.max(...ys) - Math.min(...ys) + 1;
    const cell = size / 4.6;
    const ox = (size - w * cell) / 2 - Math.min(...xs) * cell;
    const oy = (size - h * cell) / 2 - Math.min(...ys) * cell;
    for (const [x, y] of cells) brick(ctx, ox + x * cell, oy + y * cell, cell, COLORS[type], dim ? 0.35 : 1);
  }, [type, dim, px]);
  return <canvas ref={ref} width="80" height="80" className="bd-mini" aria-label={type ? `${type} piece` : "empty"} />;
}

export default function BrickDrop({ onScore }) {
  const [mode, setMode] = useState(() => load("brick-mode", "marathon"));
  const [phase, setPhase] = useState("ready"); // ready | running | paused | over
  const [view, setView] = useState(() => newGame({ mode }));
  const [best, setBest] = useState(() => load("brick-best", {}));
  const [toast, setToast] = useState(null);
  const stateRef = useRef(view);
  const canvasRef = useRef(null);
  const flashRef = useRef(0);
  const keys = useRef({}); // held arrows: { left: {since, last}, ... }

  // All game changes go through here, so the loop, the keys and the buttons agree
  const apply = useCallback((fn) => {
    const before = stateRef.current;
    const after = fn(before);
    if (after === before) return false;
    stateRef.current = after;
    if (after.pieces !== before.pieces) {
      if (after.lastClear) {
        flashRef.current = 120;
        const c = after.lastClear;
        playSound(c.lines === 4 || c.label === "All clear!" ? "win" : "match");
        setToast({ ...c, key: Math.random() });
      } else playSound("place");
    }
    if (after.over && !before.over) {
      playSound("lose");
      setPhase("over");
    }
    // The canvas reads stateRef directly every frame; React only re-renders when a panel changes
    const panelsChanged =
      after.score !== before.score || after.lines !== before.lines || after.level !== before.level ||
      after.hold !== before.hold || after.canHold !== before.canHold || after.queue !== before.queue || after.over !== before.over;
    if (panelsChanged) setView(after);
    return true;
  }, []);

  const hudRef = useRef(null);
  const start = (m = mode) => {
    stateRef.current = newGame({ mode: m });
    setView(stateRef.current);
    setToast(null);
    setPhase("running");
    // On short screens, bring the score, board and buttons into view together, just under the sticky header
    const hud = hudRef.current?.getBoundingClientRect();
    const header = document.querySelector(".site-header")?.getBoundingClientRect().height ?? 0;
    if (hud && (hud.top < header || hud.top > header + 120)) {
      window.scrollTo({ top: window.scrollY + hud.top - header - 8, behavior: "smooth" });
    }
  };

  // Record the result once per finished game
  useEffect(() => {
    if (phase !== "over") return;
    const s = stateRef.current;
    const prev = best[s.mode] ?? 0;
    if (s.score > prev) {
      const next = { ...best, [s.mode]: s.score };
      setBest(next);
      save("brick-best", next);
      if (prev > 0) confetti();
    }
    onScore?.(s.score);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // The loop: gravity, held keys, drawing
  useEffect(() => {
    let raf;
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (phase === "running") {
        for (const [dir, k] of Object.entries(keys.current)) {
          if (!k) continue;
          const held = now - k.since;
          if (dir === "down") {
            if (now - k.last >= SOFT_MS) {
              k.last = now;
              apply(softDrop);
            }
          } else if (held >= DAS_MS && now - k.last >= ARR_MS) {
            k.last = now;
            apply((s) => move(s, dir === "left" ? -1 : 1));
          }
        }
        apply((s) => tick(s, dt));
      }
      const canvas = canvasRef.current;
      if (canvas) {
        const px = Math.round(canvas.clientWidth * devicePixelRatio);
        if (canvas.width !== px) {
          canvas.width = px;
          canvas.height = Math.round((px / COLS) * VISIBLE);
        }
        flashRef.current = Math.max(0, flashRef.current - dt);
        drawBoard(canvas, stateRef.current, flashRef.current > 0 ? stateRef.current.lastClear?.lines : 0);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, apply]);

  const press = useCallback(
    (action) => {
      if (phase !== "running") return;
      if (action === "left" || action === "right") {
        if (apply((s) => move(s, action === "left" ? -1 : 1))) playSound("tick");
        keys.current[action] = { since: performance.now(), last: performance.now() };
      } else if (action === "down") {
        apply(softDrop);
        keys.current.down = { since: performance.now(), last: performance.now() };
      } else if (action === "cw" || action === "ccw") {
        if (apply((s) => rotate(s, action === "cw" ? 1 : -1))) playSound("flip");
      } else if (action === "drop") apply(hardDrop);
      else if (action === "hold") {
        if (apply(hold)) playSound("pop");
      }
    },
    [phase, apply],
  );
  const release = (action) => {
    keys.current[action] = null;
  };

  useEffect(() => {
    const map = {
      ArrowLeft: "left", ArrowRight: "right", ArrowDown: "down", ArrowUp: "cw", x: "cw", X: "cw",
      z: "ccw", Z: "ccw", " ": "drop", c: "hold", C: "hold", Shift: "hold",
    };
    const down = (e) => {
      if (e.target.closest?.("input,textarea,select")) return;
      const action = map[e.key];
      if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        e.preventDefault();
        setPhase((p) => (p === "running" ? "paused" : p === "paused" ? "running" : p));
        return;
      }
      if (!action) return;
      e.preventDefault();
      if (e.repeat) return; // the loop handles held keys
      if (phase === "ready" || phase === "over") {
        if (action === "drop") start();
        return;
      }
      press(action);
    };
    const up = (e) => {
      const action = map[e.key];
      if (action) release(action);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [press, phase]);

  // Switching tabs pauses
  useEffect(() => {
    const onHide = () => document.hidden && setPhase((p) => (p === "running" ? "paused" : p));
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // Touch on the board: tap rotates, drag sideways moves, drag down pulls the
  // piece down with your finger (a soft drop as fast as you like), flick down drops
  const touch = useRef(null);
  const onPointerDown = (e) => {
    if (e.pointerType === "mouse") return;
    touch.current = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, pulled: 0, piece: stateRef.current.pieces };
  };
  const onPointerMove = (e) => {
    const t = touch.current;
    if (!t || phase !== "running") return;
    // The piece landed under the finger: leave the next one alone until it lifts
    if (stateRef.current.pieces !== t.piece) return;
    const cell = canvasRef.current.clientWidth / COLS;
    const steps = Math.trunc((e.clientX - t.x) / cell);
    if (steps !== t.moved) {
      const dir = steps > t.moved ? 1 : -1;
      for (let i = t.moved; i !== steps; i += dir) apply((s) => move(s, dir));
      t.moved = steps;
    }
    // Rows pulled so far; a slightly shorter step than a cell so it keeps up with the finger
    const rows = Math.max(0, Math.trunc((e.clientY - t.y) / (cell * 0.8)));
    while (t.pulled < rows && stateRef.current.pieces === t.piece) {
      apply(softDrop);
      t.pulled++;
    }
  };
  const onPointerUp = (e) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    if (phase !== "running") return;
    const dy = e.clientY - t.y;
    const dt = performance.now() - t.t;
    if (stateRef.current.pieces !== t.piece) return;
    if (dy > 60 && dy / dt > 0.9) apply(hardDrop);
    else if (Math.abs(e.clientX - t.x) < 10 && Math.abs(dy) < 10) press("cw");
  };

  const changeMode = (m) => {
    setMode(m);
    save("brick-mode", m);
    stateRef.current = newGame({ mode: m });
    setView(stateRef.current);
    setPhase("ready");
  };

  const s = view;
  const Hold = (
    <div className="bd-panel">
      <span className="bd-label">Hold</span>
      <MiniPiece type={s.hold} dim={!s.canHold} />
    </div>
  );
  const Next = (
    <div className="bd-panel bd-next">
      <span className="bd-label">Next</span>
      {s.queue.slice(0, 3).map((t, i) => (
        <MiniPiece key={`${i}${t}`} type={t} />
      ))}
    </div>
  );

  // Buttons repeat while held, like the arrow keys
  const btn = (action, label, aria) => (
    <button
      className={`bd-btn${label.length > 1 ? " word" : ""}`}
      aria-label={aria}
      onPointerDown={(e) => {
        e.preventDefault();
        press(action);
      }}
      onPointerUp={() => release(action)}
      onPointerLeave={() => release(action)}
      onPointerCancel={() => release(action)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );

  return (
    <div className="bd fs-wide">
      <div className="fs-side">
      <div className="game-row">
        <Segmented label="Mode" options={MODES} value={mode} onChange={changeMode} />
        <button
          className="btn small"
          onClick={() => setPhase((p) => (p === "running" ? "paused" : "running"))}
          disabled={phase !== "running" && phase !== "paused"}
        >
          {phase === "paused" ? "Resume" : "Pause"}
        </button>
        <SoundToggle />
      </div>

      <div className="bd-hud" ref={hudRef} aria-live="off">
        <div><span>Score</span>{s.score.toLocaleString()}</div>
        <div><span>Lines</span>{s.lines}</div>
        <div><span>Level</span>{s.level}</div>
        <div><span>Best</span>{(best[mode] ?? 0).toLocaleString()}</div>
      </div>

      </div>

      <div className="fs-fit">
      <div className="bd-play">
        <div className="bd-side bd-left">{Hold}</div>
        <div className="bd-well">
          <canvas
            ref={canvasRef}
            className="bd-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            aria-label="Brick Drop board"
          />
          {toast && phase === "running" && (
            <div key={toast.key} className="bd-toast" aria-live="polite">
              <strong>{toast.label}</strong>
              {toast.combo > 0 && <span>Combo ×{toast.combo}</span>}
              {toast.backToBack && <span>Back to back!</span>}
              <span>+{toast.points.toLocaleString()}</span>
            </div>
          )}
          {phase !== "running" && (
            <div className="bd-overlay fs-grow">
              {phase === "over" ? (
                <>
                  <p className="banner lose">Game over</p>
                  <p>
                    {s.score.toLocaleString()} points · {s.lines} lines · level {s.level}
                  </p>
                  {s.score > 0 && s.score >= (best[s.mode] ?? 0) && <p className="bd-best">New best!</p>}
                </>
              ) : phase === "paused" ? (
                <p className="banner">Paused</p>
              ) : (
                <>
                  <p className="banner">{mode === "panic" ? "Panic mode" : "Brick Drop"}</p>
                  <p>{mode === "panic" ? "Junk rows rise from below. Keep the stack down." : "Clear lines. Level up. Don't top out."}</p>
                </>
              )}
              <button className="btn primary" onClick={() => (phase === "paused" ? setPhase("running") : start())}>
                {phase === "paused" ? "Resume" : phase === "over" ? "Play again" : "Start"}
              </button>
              <p className="bd-keys">← → move · ↑ / X rotate · Z rotate back · ↓ soft drop · Space hard drop · C hold · P pause</p>
            </div>
          )}
        </div>
        <div className="bd-side bd-right">{Next}</div>
      </div>

      </div>

      <div className="bd-touch" aria-label="Touch controls">
        {btn("hold", "Hold", "Hold")}
        {btn("ccw", "⟲", "Rotate back")}
        {btn("left", "◀", "Move left")}
        {btn("down", "▼", "Soft drop")}
        {btn("right", "▶", "Move right")}
        {btn("cw", "⟳", "Rotate")}
        {btn("drop", "⤓", "Hard drop")}
      </div>
    </div>
  );
}
