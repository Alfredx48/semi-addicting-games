import { useRef, useState } from "react";
import Segmented from "../../components/Segmented.jsx";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { fitCanvas, todaySeed, useFrameLoop, usePauseOnHide } from "../../lib/gameLoop";
import { useOneButton } from "../../lib/oneButton";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import { FLYER_R, FLYER_X, GEMS_FOR_SHIELD, VIEW_H, VIEW_W, metres, newRun, update } from "./logic";
import "./cave-flyer.css";

const MODES = [
  { value: "endless", label: "Endless", title: "A new cave every run" },
  { value: "daily", label: "Daily cave", title: "Everyone flies the same cave today" },
];
const RESTART_DELAY_MS = 600; // so a held button at the moment of the crash doesn't restart at once

// Where the cave goes on the canvas. In a window the canvas is the cave's own shape.
// In fullscreen it can be any shape, and the view ahead of the flyer always ends at
// VIEW_W, so a wide screen gives no earlier warning: the extra width shows the cave
// behind, and extra height shows more rock.
const MIN_BEHIND = 14; // the least to show behind the flyer, on a tall screen
function layout(w, h, full) {
  if (!full) return { s: w / VIEW_W, ox: 0, oy: 0, u: 1 };
  const s = Math.min(h / VIEW_H, w / (VIEW_W - FLYER_X + MIN_BEHIND));
  // u scales the line widths and sparks, which are set in pixels
  return { s, ox: w - VIEW_W * s, oy: (h - VIEW_H * s) / 2, u: Math.max(1, s / 4.75) };
}

function draw(ctx, w, h, run, fx, now, full) {
  const { s, ox, oy, u } = layout(w, h, full);
  // Night-blue cave air
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#0d1330");
  sky.addColorStop(1, "#1b0d33");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Glints in the far rock, scrolling slower than the cave for depth
  ctx.fillStyle = "rgb(140 200 255 / 0.35)";
  const tiles = full ? Math.ceil(w / s / VIEW_W) : 1; // the pattern repeats across a wide screen
  for (let i = 0; i < 40 * tiles; i++) {
    const span = VIEW_W * tiles;
    const px = ((i * 53.7 - run.distance * 0.3) % span + span) % span;
    const py = (i * 37.3) % VIEW_H;
    const r = (i % 3 === 0 ? 1.2 : 0.7) * u;
    ctx.fillRect(px * s, oy + py * s, r, r);
  }

  const x0 = run.distance;
  const sx = (x) => ox + (x - x0) * s;
  const sy = (y) => oy + y * s;
  const visible = run.cols.filter((c) => c.x >= x0 - 8 - ox / s && c.x <= x0 + VIEW_W + 8);
  // Before the cave's first column there is nothing to show, so it carries on level
  if (visible.length && sx(visible[0].x) > 0) visible.unshift({ ...visible[0], x: x0 - 8 - ox / s });
  if (visible.length > 1) {
    const rock = ctx.createLinearGradient(0, 0, 0, h);
    rock.addColorStop(0, "#3a1f6e");
    rock.addColorStop(0.5, "#1f3c6e");
    rock.addColorStop(1, "#3a1f6e");
    for (const edge of ["top", "bottom"]) {
      ctx.beginPath();
      ctx.moveTo(sx(visible[0].x), edge === "top" ? 0 : h);
      for (const c of visible) ctx.lineTo(sx(c.x), sy(c[edge]));
      ctx.lineTo(sx(visible.at(-1).x), edge === "top" ? 0 : h);
      ctx.closePath();
      ctx.fillStyle = rock;
      ctx.fill();
      // A glowing crystal edge
      ctx.beginPath();
      visible.forEach((c, i) => (i ? ctx.lineTo(sx(c.x), sy(c[edge])) : ctx.moveTo(sx(c.x), sy(c[edge]))));
      ctx.strokeStyle = "#5ef0ff";
      ctx.lineWidth = 2 * u;
      ctx.shadowColor = "#5ef0ff";
      ctx.shadowBlur = 10 * u;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  // Crystal spikes
  for (const spike of run.spikes) {
    const c = run.cols.find((col) => col.x >= spike.x) ?? run.cols.at(-1);
    const left = sx(spike.x);
    const right = sx(spike.x + spike.w);
    const mid = (left + right) / 2;
    const base = sy(spike.from === "top" ? c.top - 2 : c.bottom + 2);
    const tip = sy(spike.from === "top" ? c.top + spike.len : c.bottom - spike.len);
    ctx.beginPath();
    ctx.moveTo(left, base);
    ctx.lineTo(mid, tip);
    ctx.lineTo(right, base);
    ctx.closePath();
    ctx.fillStyle = "#ff5fa8";
    ctx.shadowColor = "#ff5fa8";
    ctx.shadowBlur = 12 * u;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Gems: spinning diamonds
  for (const gem of run.gems) {
    if (gem.taken) continue;
    const gx = sx(gem.x);
    const gy = sy(gem.y);
    const spin = Math.abs(Math.sin(now / 300 + gem.x));
    const r = 2.4 * s;
    ctx.beginPath();
    ctx.moveTo(gx, gy - r);
    ctx.lineTo(gx + r * (0.35 + spin * 0.4), gy);
    ctx.lineTo(gx, gy + r);
    ctx.lineTo(gx - r * (0.35 + spin * 0.4), gy);
    ctx.closePath();
    ctx.fillStyle = "#ffe066";
    ctx.shadowColor = "#ffe066";
    ctx.shadowBlur = 14 * u;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // The trail, oldest first, fading out
  fx.trail.forEach((p, i) => {
    const t = i / fx.trail.length;
    ctx.fillStyle = `rgb(255 210 90 / ${t * 0.5})`;
    ctx.beginPath();
    ctx.arc(sx(p.x), sy(p.y), FLYER_R * s * t * 0.7, 0, Math.PI * 2);
    ctx.fill();
  });

  // The flyer: a little glowing firefly, nose tilted with its climb
  if (run.alive) {
    const px = sx(x0 + FLYER_X);
    const py = sy(run.y);
    const blink = run.grace > 0 && Math.floor(now / 90) % 2;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.max(-0.6, Math.min(0.6, run.vy / 160)));
    ctx.globalAlpha = blink ? 0.35 : 1;
    // Wings, flapping
    const flap = Math.sin(now / 40) * 0.5 + 0.5;
    ctx.fillStyle = "rgb(200 240 255 / 0.65)";
    ctx.beginPath();
    ctx.ellipse(-FLYER_R * 0.2 * s, -FLYER_R * 0.9 * s, FLYER_R * 0.9 * s, FLYER_R * (0.3 + flap * 0.4) * s, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd23f";
    ctx.shadowColor = "#ffd23f";
    ctx.shadowBlur = 18 * u;
    ctx.beginPath();
    ctx.ellipse(0, 0, FLYER_R * 1.25 * s, FLYER_R * 0.85 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#1b0d33";
    ctx.beginPath();
    ctx.arc(FLYER_R * 0.55 * s, -FLYER_R * 0.15 * s, FLYER_R * 0.22 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (run.shield) {
      ctx.strokeStyle = `rgb(94 240 255 / ${0.55 + Math.sin(now / 150) * 0.25})`;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.arc(px, py, FLYER_R * 2.1 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Sparks from a crash or a broken shield
  for (const p of fx.sparks) {
    ctx.fillStyle = `hsl(${p.hue} 100% 65% / ${p.life})`;
    ctx.fillRect(sx(p.x) - 1.5 * u, sy(p.y) - 1.5 * u, 3 * u, 3 * u);
  }
}

export default function CaveFlyer({ onScore }) {
  const canvasRef = useRef(null);
  const boardRef = useRef(null);
  const [mode, setMode] = useState(() => load("cave-mode", "endless"));
  const [phase, setPhase] = useState("ready"); // ready | flying | paused | over
  const [hud, setHud] = useState({ metres: 0, gems: 0, held: 0, shield: false });
  const [best, setBest] = useState(() => load("cave-best", { endless: 0, daily: { seed: 0, best: 0 } }));
  const [newBest, setNewBest] = useState(false);
  const runRef = useRef(newRun({ seed: mode === "daily" ? todaySeed() : undefined }));
  const holding = useRef(false);
  const fx = useRef({ trail: [], sparks: [] });
  const crashedAt = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const bestFor = (m) => (m === "daily" ? (best.daily.seed === todaySeed() ? best.daily.best : 0) : best.endless);

  const reset = (m = mode) => {
    runRef.current = newRun({ seed: m === "daily" ? todaySeed() : undefined });
    fx.current = { trail: [], sparks: [] };
    setHud({ metres: 0, gems: 0, held: 0, shield: false });
    setNewBest(false);
  };

  const start = () => {
    reset();
    setPhase("flying");
  };

  const burst = (x, y, count, hue) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 20 + Math.random() * 50;
      fx.current.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, hue: hue + Math.random() * 40 });
    }
  };

  const finish = (run) => {
    const m = metres(run.distance);
    playSound("lose");
    if (navigator.vibrate) navigator.vibrate(100);
    crashedAt.current = performance.now();
    const prev = bestFor(mode);
    if (m > prev) {
      const next = mode === "daily" ? { ...best, daily: { seed: todaySeed(), best: m } } : { ...best, endless: m };
      setBest(next);
      save("cave-best", next);
      setNewBest(true);
      if (prev > 0) {
        playSound("win");
        confetti();
      }
    }
    onScore?.(m);
    setPhase("over");
  };

  useOneButton(boardRef, {
    wholeStage: true,
    onDown: () => {
      holding.current = true;
      const p = phaseRef.current;
      if (p === "ready") start();
      else if (p === "paused") setPhase("flying");
      else if (p === "over" && performance.now() - crashedAt.current > RESTART_DELAY_MS) start();
    },
    onUp: () => {
      holding.current = false;
    },
  });

  usePauseOnHide(() => setPhase((p) => (p === "flying" ? "paused" : p)));

  useFrameLoop((dt, now) => {
    const run = runRef.current;
    const f = fx.current;
    if (phase === "flying") {
      const events = update(run, dt, holding.current);
      f.trail.push({ x: run.distance + FLYER_X - 2, y: run.y });
      if (f.trail.length > 18) f.trail.shift();
      for (const e of events) {
        if (e === "gem") playSound("pop");
        else if (e === "shield") playSound("match");
        else if (e === "save") {
          playSound("flip");
          burst(run.distance + FLYER_X, run.y, 24, 170);
        } else if (e === "crash") burst(run.distance + FLYER_X, run.y, 40, 20);
      }
      const m = metres(run.distance);
      setHud((h) =>
        h.metres === m && h.gems === run.gemsTotal && h.shield === run.shield && h.held === run.gemsHeld
          ? h
          : { metres: m, gems: run.gemsTotal, held: run.gemsHeld, shield: run.shield },
      );
      // Report once: the screen catches up with the crash a frame or two later
      if (!run.alive && !run.reported) {
        run.reported = true;
        finish(run);
      }
    }
    // Sparks keep falling after a crash
    for (const p of f.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 80 * dt;
      p.life -= dt * 1.4;
    }
    f.sparks = f.sparks.filter((p) => p.life > 0);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    draw(ctx, w, h, run, f, now, !!canvas.closest(".frame.full"));
  });

  const changeMode = (m) => {
    setMode(m);
    save("cave-mode", m);
    reset(m);
    setPhase("ready");
  };

  const shownBest = bestFor(mode);

  return (
    <div className="cf">
      <div className="fs-top">
      <div className="game-row">
        <Segmented label="Mode" options={MODES} value={mode} onChange={changeMode} disabled={phase === "flying"} />
        <button
          className="btn small"
          onClick={() => setPhase((p) => (p === "flying" ? "paused" : "flying"))}
          disabled={phase !== "flying" && phase !== "paused"}
        >
          {phase === "paused" ? "Resume" : "Pause"}
        </button>
        <SoundToggle />
      </div>

      <div className="cf-hud">
        <div><span>Distance</span>{hud.metres} m</div>
        <div><span>Best</span>{shownBest} m</div>
        <div className="cf-gems" title={`Every ${GEMS_FOR_SHIELD} gems make a shield`}>
          <span>Shield</span>
          {hud.shield ? (
            <strong className="cf-shield-on">Ready</strong>
          ) : (
            <span className="cf-pips" aria-label={`${hud.held} of ${GEMS_FOR_SHIELD} gems`}>
              {Array.from({ length: GEMS_FOR_SHIELD }, (_, i) => <i key={i} className={i < hud.held ? "on" : undefined} />)}
            </span>
          )}
        </div>
      </div>
      </div>

      <div className="cf-board" ref={boardRef}>
        <canvas ref={canvasRef} aria-label="Cave Flyer" />
        {phase !== "flying" && (
          <div className="cf-overlay fs-grow">
            <p className={`banner${phase === "over" ? " lose" : ""}`}>
              {phase === "over" ? `Crashed at ${hud.metres} m` : phase === "paused" ? "Paused" : mode === "daily" ? "Daily cave" : "Cave Flyer"}
            </p>
            {phase === "over" && newBest && hud.metres > 0 && <p className="cf-best">New best!</p>}
            {phase === "over" && hud.gems > 0 && <p className="cf-sub">{hud.gems} gem{hud.gems === 1 ? "" : "s"} collected</p>}
            <p className="cf-keys">
              {phase === "paused" ? "Press or tap to carry on" : "Hold Space, click or touch to climb. Let go to fall."}
            </p>
            <p className="cf-cta">{phase === "over" ? "Press again to retry" : phase === "ready" ? "Press to start" : ""}</p>
          </div>
        )}
      </div>
    </div>
  );
}
