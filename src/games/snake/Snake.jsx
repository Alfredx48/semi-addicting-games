import { useCallback, useEffect, useRef, useState } from "react";
import Segmented from "../../components/Segmented.jsx";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import { POWERS, SIZE, newGame, step, tickMs, turn } from "./logic";
import "./snake.css";

const KEYS = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
};
const MODES = [
  { value: "walls", label: "Walls", title: "Hitting the edge ends the game" },
  { value: "wrap", label: "Wrap", title: "No walls: leave one side, come back on the other" },
];
const BOARD_BG = "#120a24"; // neon needs the dark board in both themes

const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

function drawPower(ctx, p, cell, now) {
  const cx = (p.x + 0.5) * cell;
  const cy = (p.y + 0.5) * cell;
  const r = cell * 0.42;
  const color = POWERS[p.kind].color;
  // Blink when it's about to disappear
  if (p.ttl < 15 && Math.floor(now / 150) % 2) return;
  const pulse = 1 + Math.sin(now / 160) * 0.08;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pulse, pulse);
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#1c1033";
  ctx.strokeStyle = color;
  ctx.lineWidth = cell * 0.1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = cell * 0.08;
  ctx.lineCap = "round";
  if (p.kind === "slow") {
    // clock
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.55);
    ctx.moveTo(0, 0); ctx.lineTo(r * 0.4, 0);
    ctx.stroke();
  } else if (p.kind === "ghost") {
    const w = r * 0.55;
    ctx.beginPath();
    ctx.arc(0, -r * 0.1, w, Math.PI, 0);
    ctx.lineTo(w, r * 0.5);
    ctx.lineTo(w / 2, r * 0.3);
    ctx.lineTo(0, r * 0.5);
    ctx.lineTo(-w / 2, r * 0.3);
    ctx.lineTo(-w, r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#1c1033";
    ctx.beginPath();
    ctx.arc(-w * 0.35, -r * 0.15, r * 0.1, 0, Math.PI * 2);
    ctx.arc(w * 0.35, -r * 0.15, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === "double") {
    ctx.font = `${Math.round(r * 0.95)}px Bungee, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("x2", 0, r * 0.05);
  } else {
    // shrink: scissors
    ctx.beginPath();
    ctx.arc(-r * 0.3, r * 0.3, r * 0.17, 0, Math.PI * 2);
    ctx.moveTo(r * 0.47, r * 0.3);
    ctx.arc(r * 0.3, r * 0.3, r * 0.17, 0, Math.PI * 2);
    ctx.moveTo(-r * 0.2, r * 0.15); ctx.lineTo(r * 0.4, -r * 0.5);
    ctx.moveTo(r * 0.2, r * 0.15); ctx.lineTo(-r * 0.4, -r * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

// The body as points in cell units. Between moves the head slides into its new
// cell and the tail slides out of its old one (t runs 0 to 1 over a move), so
// the snake glides at the screen's frame rate instead of hopping cell to cell.
function bodyPoints(game, t, prevTail) {
  const sn = game.snake;
  const pts = sn.map((c, i) => ({ x: c.x, y: c.y, cut: i > 0 && !adjacent(c, sn[i - 1]) }));
  if (t >= 1 || sn.length < 2) return pts;
  if (adjacent(sn[0], sn[1])) {
    pts[0] = { x: sn[1].x + (sn[0].x - sn[1].x) * t, y: sn[1].y + (sn[0].y - sn[1].y) * t, cut: false };
  }
  const last = sn.at(-1);
  if (prevTail && adjacent(prevTail, last)) {
    pts.push({ x: prevTail.x + (last.x - prevTail.x) * t, y: prevTail.y + (last.y - prevTail.y) * t, cut: false });
  }
  return pts;
}

function draw(ctx, game, px, now, flash, t = 1, prevTail = null) {
  const cell = px / SIZE;
  ctx.clearRect(0, 0, px, px);
  ctx.fillStyle = BOARD_BG;
  ctx.fillRect(0, 0, px, px);
  // Faint dot grid
  ctx.fillStyle = "rgb(255 255 255 / 0.07)";
  for (let y = 1; y < SIZE; y++) for (let x = 1; x < SIZE; x++) ctx.fillRect(x * cell - 1, y * cell - 1, 2, 2);
  // Wrap mode: dashed edges say "there's no wall here"
  if (game.mode === "wrap") {
    ctx.strokeStyle = "rgb(61 242 255 / 0.35)";
    ctx.setLineDash([cell * 0.4, cell * 0.4]);
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, px - 2, px - 2);
    ctx.setLineDash([]);
  }

  if (game.portals) {
    game.portals.forEach((p) => {
      ctx.save();
      ctx.translate((p.x + 0.5) * cell, (p.y + 0.5) * cell);
      ctx.rotate(now / 400);
      ctx.shadowColor = "#3df2ff";
      ctx.shadowBlur = 18;
      ctx.strokeStyle = "#3df2ff";
      ctx.lineWidth = cell * 0.14;
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.38, 0, Math.PI * 1.5);
      ctx.stroke();
      ctx.restore();
    });
  }

  const f = game.food;
  const bob = Math.sin(now / 200) * cell * 0.04;
  ctx.shadowColor = f.gold ? "#ffd23f" : "#ff4f6d";
  ctx.shadowBlur = 18;
  ctx.fillStyle = f.gold ? "#ffd23f" : "#ff4f6d";
  ctx.beginPath();
  ctx.arc((f.x + 0.5) * cell, (f.y + 0.5) * cell + bob, cell * (f.gold ? 0.4 : 0.32), 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  if (game.power) drawPower(ctx, game.power, cell, now);

  // The body: one thick glowing line through the segment centres, broken where it
  // jumps (wrap edges, portals). Ghost mode makes it see-through.
  const ghost = game.effects.ghost > 0;
  const pts = bodyPoints(game, t, prevTail);
  const n = pts.length;
  ctx.globalAlpha = ghost ? 0.45 : 1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const dbl = game.effects.double > 0;
  const trace = () => {
    ctx.beginPath();
    pts.forEach((c, i) => {
      const x = (c.x + 0.5) * cell;
      const y = (c.y + 0.5) * cell;
      if (i === 0 || c.cut) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  };
  // One glow pass along the whole body, then the colours on top without glow
  ctx.lineWidth = cell * 0.78;
  ctx.strokeStyle = dbl ? "#b45cff" : "#2bdc6b";
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 14;
  trace();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = cell * 0.66;
  for (let i = n - 1; i > 0; i--) {
    const a = pts[i];
    const b = pts[i - 1];
    const k = i / n;
    ctx.strokeStyle = dbl ? `hsl(${280 - k * 40} 100% ${70 - k * 18}%)` : `hsl(${140 - k * 60} 100% ${64 - k * 18}%)`;
    ctx.beginPath();
    ctx.moveTo((a.x + 0.5) * cell, (a.y + 0.5) * cell);
    if (!a.cut) ctx.lineTo((b.x + 0.5) * cell, (b.y + 0.5) * cell);
    else ctx.lineTo((a.x + 0.5) * cell + 0.01, (a.y + 0.5) * cell);
    ctx.stroke();
  }
  // Head with eyes that look where it's going
  const h = pts[0];
  const hx = (h.x + 0.5) * cell;
  const hy = (h.y + 0.5) * cell;
  const headColor = flash ? "#ff4f6d" : dbl ? "#e2b6ff" : "#b6ff9e";
  ctx.shadowColor = headColor;
  ctx.shadowBlur = 22;
  ctx.fillStyle = headColor;
  ctx.beginPath();
  ctx.arc(hx, hy, cell * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  const { x: dx, y: dy } = game.dir;
  const side = { x: -dy, y: dx };
  ctx.fillStyle = BOARD_BG;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(hx + dx * cell * 0.16 + side.x * s * cell * 0.2, hy + dy * cell * 0.16 + side.y * s * cell * 0.2, cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export default function Snake({ onScore }) {
  const canvasRef = useRef(null);
  const [mode, setMode] = useState(() => load("snake-mode", "walls"));
  const gameRef = useRef(newGame({ mode }));
  const [phase, setPhase] = useState("ready"); // ready | running | paused | over
  const [hud, setHud] = useState({ score: 0, length: 3, effects: gameRef.current.effects, portals: false });
  const [best, setBest] = useState(() => load("snake-best", {}));
  const [popups, setPopups] = useState([]);
  const flashRef = useRef(0);
  const motionRef = useRef({ at: 0, ms: 1, prevTail: null });
  const phaseRef = useRef(phase);
  phaseRef.current = phase; // the last move, for gliding between cells
  const wrapRef = useRef(null);

  const syncHud = (g) =>
    setHud((h) =>
      h.score === g.score && h.length === g.snake.length && h.portals === Boolean(g.portals) &&
      Object.keys(g.effects).every((k) => (h.effects[k] > 0) === (g.effects[k] > 0) && (g.effects[k] === 0 || Math.abs(h.effects[k] - g.effects[k]) < 3))
        ? h
        : { score: g.score, length: g.snake.length, effects: g.effects, portals: Boolean(g.portals) },
    );

  const start = (m = mode) => {
    gameRef.current = newGame({ mode: m });
    syncHud(gameRef.current);
    setPopups([]);
    setPhase("running");
    // On phones, bring the board and d-pad into view together
    const top = wrapRef.current?.getBoundingClientRect().top;
    const header = document.querySelector(".site-header")?.getBoundingClientRect().height ?? 0;
    if (top !== undefined && (top < header || top > header + 140) && matchMedia("(pointer: coarse)").matches) {
      window.scrollTo({ top: window.scrollY + top - header - 8, behavior: "smooth" });
    }
  };

  const steer = useCallback(
    (dir) => {
      if (phase === "ready" || phase === "over") start();
      gameRef.current = turn(gameRef.current, dir);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, mode],
  );

  const popup = (text, color, at) => {
    const key = Math.random();
    setPopups((p) => [...p.slice(-4), { key, text, color, x: at.x, y: at.y }]);
    setTimeout(() => setPopups((p) => p.filter((q) => q.key !== key)), 900);
  };

  // Sounds and pop-ups for whatever the last move did
  const react = (g) => {
    for (const e of g.events) {
      if (e === "eat") playSound("match");
      else if (e === "gold") playSound("win");
      else if (e === "portal") playSound("pop");
      else if (e === "portals") {
        playSound("flip");
        popup("Portals open!", "#3df2ff", g.snake[0]);
      } else if (e.startsWith("power:")) {
        const kind = e.slice(6);
        playSound("pop");
        popup(POWERS[kind].label, POWERS[kind].color, g.snake[0]);
      } else if (e.startsWith("end:")) playSound("tick");
    }
    if (g.events.includes("eat") || g.events.includes("gold")) popup(`+${g.lastGain}`, g.events.includes("gold") ? "#ffd23f" : "#4dff9e", g.snake[0]);
  };

  // Game loop: a timer per move (so speed can change), and a separate animation frame for drawing
  useEffect(() => {
    if (phase !== "running") return;
    let timer;
    const tick = () => {
      const prevTail = gameRef.current.snake.at(-1);
      const g = step(gameRef.current);
      gameRef.current = g;
      motionRef.current = { at: performance.now(), ms: tickMs(g), prevTail: g.alive ? prevTail : null };
      syncHud(g);
      if (!g.alive) {
        playSound("lose");
        flashRef.current = performance.now();
        if (navigator.vibrate) navigator.vibrate(120);
        setPhase("over");
        return;
      }
      react(g);
      timer = setTimeout(tick, tickMs(g));
    };
    timer = setTimeout(tick, tickMs(gameRef.current));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    let raf;
    const frame = (now) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const px = Math.round(canvas.clientWidth * devicePixelRatio);
        if (canvas.width !== px) canvas.width = canvas.height = px;
        const m = motionRef.current;
        const t = phaseRef.current === "running" ? Math.min(1, (now - m.at) / m.ms) : 1;
        draw(canvas.getContext("2d"), gameRef.current, px, now, now - flashRef.current < 400, t, m.prevTail);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Record the score once per game
  useEffect(() => {
    if (phase !== "over") return;
    const g = gameRef.current;
    const prev = best[g.mode] ?? 0;
    if (g.score > prev) {
      const next = { ...best, [g.mode]: g.score };
      setBest(next);
      save("snake-best", next);
      if (prev > 0) confetti();
    }
    onScore?.(g.score);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input,textarea,select")) return;
      if (KEYS[e.key]) {
        if (e.key.startsWith("Arrow") && e.target.closest?.(".segmented")) return; // arrows pick a mode there
        e.preventDefault();
        steer(KEYS[e.key]);
      } else if (e.key === " " || e.key === "p" || e.key === "P") {
        e.preventDefault();
        if (phase === "ready" || phase === "over") start();
        else setPhase((p) => (p === "running" ? "paused" : "running"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steer, phase]);

  // Switching tabs pauses
  useEffect(() => {
    const onHide = () => document.hidden && setPhase((p) => (p === "running" ? "paused" : p));
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // Swipe to steer on touch screens
  const touch = useRef(null);
  const onTouchStart = (e) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    if (!touch.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.current.x;
    const dy = t.clientY - touch.current.y;
    touch.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  const changeMode = (m) => {
    setMode(m);
    save("snake-mode", m);
    gameRef.current = newGame({ mode: m });
    syncHud(gameRef.current);
    setPhase("ready");
  };

  const pad = (dir, label) => (
    <button
      className={`sn-pad-btn ${dir}`}
      aria-label={dir}
      onPointerDown={(e) => {
        e.preventDefault();
        steer(dir);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );

  const g = gameRef.current;
  const active = Object.entries(hud.effects).filter(([, v]) => v > 0);

  return (
    <div className="sn fs-wide">
      <div className="fs-side">
      <div className="game-row">
        <Segmented label="Mode" options={MODES} value={mode} onChange={changeMode} disabled={phase === "running"} />
        <button
          className="btn small"
          onClick={() => setPhase((p) => (p === "running" ? "paused" : "running"))}
          disabled={phase !== "running" && phase !== "paused"}
        >
          {phase === "paused" ? "Resume" : "Pause"}
        </button>
        <SoundToggle />
      </div>

      <div className="sn-hud" ref={wrapRef}>
        <div><span>Score</span>{hud.score}</div>
        <div><span>Length</span>{hud.length}</div>
        <div><span>Best</span>{best[mode] ?? 0}</div>
      </div>

      <div className="sn-effects" aria-live="polite">
        {active.length === 0 && <span className="sn-hint">{hud.portals ? "Portals are open" : "Power-ups appear once you've scored 3"}</span>}
        {active.map(([k, v]) => (
          <span key={k} className="sn-effect" style={{ "--c": POWERS[k].color, "--pct": `${(v / POWERS[k].moves) * 100}%` }}>
            {POWERS[k].label}
          </span>
        ))}
      </div>

      </div>

      <div className="fs-fit">
      <div className="sn-board">
        <canvas ref={canvasRef} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} aria-label="Snake board" />
        {popups.map((p) => (
          <span
            key={p.key}
            className="sn-pop"
            style={{ left: `${((p.x + 0.5) / SIZE) * 100}%`, top: `${((p.y + 0.5) / SIZE) * 100}%`, color: p.color }}
          >
            {p.text}
          </span>
        ))}
        {phase !== "running" && (
          <div className="sn-overlay fs-grow">
            <p className={`banner${phase === "over" ? " lose" : ""}`}>
              {phase === "over" ? `Game over · ${g.score}` : phase === "paused" ? "Paused" : "Neon Snake"}
            </p>
            {phase === "over" && g.score > 0 && g.score >= (best[g.mode] ?? 0) && <p className="sn-best">New best!</p>}
            <button className="btn primary" onClick={() => (phase === "paused" ? setPhase("running") : start())}>
              {phase === "paused" ? "Resume" : phase === "over" ? "Play again" : "Start"}
            </button>
            <p className="sn-keys">Arrows / WASD / swipe · Space pauses</p>
            {phase === "ready" && (
              <ul className="sn-legend">
                {Object.entries(POWERS).map(([k, p]) => (
                  <li key={k} style={{ color: p.color }}>{p.label}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      </div>

      <div className="sn-pad" aria-label="Direction pad">
        {pad("up", "▲")}
        {pad("left", "◀")}
        {pad("right", "▶")}
        {pad("down", "▼")}
      </div>
    </div>
  );
}
