import { useEffect, useRef, useState } from "react";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { fitCanvas, useFrameLoop, usePauseOnHide } from "../../lib/gameLoop";
import { useOneButton } from "../../lib/oneButton";
import { playSound } from "../../lib/sound";
import { load, save as store } from "../../lib/storage";
import {
  buy,
  canBuy,
  CANNON_Y,
  distance,
  fire,
  GOAL,
  newRun,
  newSave,
  settle,
  SWEET,
  update,
  upgradeCost,
  UPGRADES,
} from "./logic";
import "./critter-launch.css";

const SOUNDS = {
  bounce: "tick",
  spring: "flip",
  bird: "match",
  coin: "gem",
  mud: "miss",
  cactus: "hurt",
  milestone: "level",
  goal: "win",
  carrot: "pop",
};

function loadSave() {
  const fresh = newSave();
  const saved = load("critter-save", null);
  if (!saved) return fresh;
  return { ...fresh, ...saved, levels: { ...fresh.levels, ...saved.levels } };
}

// ---- drawing ----

function drawCritter(ctx, levels, run, now) {
  const tilt = run.phase === "flying" ? Math.atan2(-run.vy, Math.max(run.vx, 0.1)) * 0.8 : 0;
  const spin = run.phase === "flying" && run.y > 1 ? now / 300 : 0;
  ctx.save();
  ctx.rotate(tilt);
  if (levels.wings > 0 && run.phase === "flying" && run.y > 0.5) {
    const flap = Math.sin(now / 90) * (run.vy < 0 ? 0.15 : 0.5);
    ctx.fillStyle = "rgb(255 255 255 / 0.85)";
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.rotate(side * (0.5 + flap));
      ctx.beginPath();
      ctx.ellipse(-0.6, side * -1.2, 1.6 + levels.wings * 0.12, 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  if (run.thrusting) {
    const len = 1.6 + Math.random() * 1.2;
    const g = ctx.createLinearGradient(-1, 0, -1 - len, 0);
    g.addColorStop(0, "#fff3a0");
    g.addColorStop(0.5, "#ff9b3d");
    g.addColorStop(1, "rgb(255 80 40 / 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-0.9, -0.45);
    ctx.lineTo(-1 - len, 0);
    ctx.lineTo(-0.9, 0.45);
    ctx.fill();
  }
  if (levels.rocket > 0) {
    ctx.fillStyle = "#c33";
    ctx.fillRect(-1.3, 0.1, 0.9, 0.6);
  }
  ctx.rotate(spin * 0.15);
  // Body, ears and face: the cream hamster from the game's tile
  ctx.fillStyle = "#ffd9a8";
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.3, 1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-0.85, -0.8, 0.4, 0, Math.PI * 2);
  ctx.arc(0.85, -0.8, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffb3a0";
  ctx.beginPath();
  ctx.arc(-0.85, -0.8, 0.2, 0, Math.PI * 2);
  ctx.arc(0.85, -0.8, 0.2, 0, Math.PI * 2);
  ctx.fill();
  if (levels.helmet > 0) {
    ctx.fillStyle = "#4d7cff";
    ctx.beginPath();
    ctx.ellipse(0, -0.35, 1.15, 0.75, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.fillStyle = "#2a1a10";
  ctx.beginPath();
  ctx.arc(0.25, -0.1, 0.16, 0, Math.PI * 2);
  ctx.arc(0.75, -0.1, 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#2a1a10";
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.arc(0.5, 0.25, 0.2, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.restore();
}

function drawThing(ctx, t, now, grow) {
  if (t.gone) return;
  if (t.kind === "spring") {
    ctx.strokeStyle = "#555";
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(t.x + (i % 2 ? 0.9 : -0.9), -i * 0.22);
    ctx.stroke();
    ctx.fillStyle = "#ff4f6d";
    ctx.fillRect(t.x - t.w / 2, -1.6, t.w, 0.45);
  } else if (t.kind === "mud") {
    ctx.fillStyle = "#6b4423";
    ctx.beginPath();
    ctx.ellipse(t.x, -0.05, t.w / 2, 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8a5a30";
    ctx.beginPath();
    ctx.ellipse(t.x - 1, -0.15, 1, 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.kind === "cactus") {
    ctx.fillStyle = t.hit ? "#5d8a3a" : "#2f9e44";
    ctx.beginPath();
    ctx.roundRect(t.x - 0.45, -t.h, 0.9, t.h, 0.45);
    ctx.roundRect(t.x - 1.4, -2.6, 0.6, 1.4, 0.3);
    ctx.roundRect(t.x + 0.8, -3, 0.6, 1.4, 0.3);
    ctx.fill();
    ctx.fillRect(t.x - 1.4, -1.5, 1, 0.5);
    ctx.fillRect(t.x + 0.4, -1.9, 1, 0.5);
  } else if (t.kind === "bird") {
    ctx.save();
    ctx.translate(t.x, -t.y);
    ctx.scale(grow, grow);
    ctx.translate(-t.x, t.y);
    const flap = Math.sin(now / 110 + t.x) * 0.8;
    ctx.fillStyle = "#3d5afe";
    ctx.beginPath();
    ctx.ellipse(t.x, -t.y, 1.1, 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(t.x - 0.3, -t.y);
    ctx.lineTo(t.x + 0.6, -t.y - 1.4 * flap);
    ctx.lineTo(t.x + 0.9, -t.y);
    ctx.fill();
    ctx.fillStyle = "#ffb347";
    ctx.beginPath();
    ctx.moveTo(t.x - 1, -t.y - 0.2);
    ctx.lineTo(t.x - 1.7, -t.y);
    ctx.lineTo(t.x - 1, -t.y + 0.2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(t.x - 0.5, -t.y - 0.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (t.kind === "coin") {
    const squash = Math.abs(Math.cos(now / 250 + t.x));
    ctx.fillStyle = "#ffd23f";
    ctx.strokeStyle = "#c99a00";
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.ellipse(t.x, -t.y, t.r * Math.max(0.2, squash), t.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (t.kind === "carrot") {
    ctx.fillStyle = "#ff8a1f";
    ctx.beginPath();
    ctx.moveTo(t.x - 3, -1);
    ctx.lineTo(t.x + 3, -1);
    ctx.lineTo(t.x, -16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2f9e44";
    for (const a of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.ellipse(t.x + a * 3, -18, 0.8, 3, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function draw(ctx, w, h, run, levels, f, now) {
  const camX = f.camX;
  const ppm = f.ppm; // pixels per metre
  const groundY = h * 0.86;
  const sx = (x) => (x - camX) * ppm + w * 0.3;

  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, "#5ab0ff");
  sky.addColorStop(1, "#c9ecff");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sun and clouds, far away so they barely move
  ctx.fillStyle = "#fff6c2";
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.16, Math.min(w, h) * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgb(255 255 255 / 0.85)";
  for (let i = 0; i < 6; i++) {
    const span = w + 240;
    const cx = ((((i * 337 - camX * 2.2) % span) + span) % span) - 120;
    const cy = h * (0.12 + ((i * 0.13) % 0.35));
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy - 9, 28, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Two rows of hills
  for (const [speed, color, height] of [
    [1.2, "#9ed98a", 0.24],
    [3.5, "#6fc35a", 0.14],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    for (let x = 0; x <= w + 10; x += 10) {
      const wx = x + camX * speed;
      ctx.lineTo(x, groundY - h * height * (0.55 + 0.25 * Math.sin(wx / 140) + 0.2 * Math.sin(wx / 57)));
    }
    ctx.lineTo(w, groundY);
    ctx.fill();
  }

  // World space: metres, with y flipped so up is up
  ctx.save();
  ctx.translate(w * 0.3 - camX * ppm, groundY);
  ctx.scale(ppm, ppm);
  const left = camX - (w * 0.3) / ppm - 5;
  const right = camX + (w * 0.7) / ppm + 5;

  // Ground
  ctx.fillStyle = "#4caf50";
  ctx.fillRect(left, 0, right - left, 0.8);
  ctx.fillStyle = "#8d6e4a";
  ctx.fillRect(left, 0.8, right - left, (h - groundY) / ppm);

  // Distance posts
  const step = ppm < 4 ? 100 : 50;
  ctx.textAlign = "center";
  for (let m = Math.max(50, Math.ceil(left / step) * step); m < right; m += step) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(m - 0.15, -2.4, 0.3, 2.4);
    ctx.save();
    ctx.scale(1 / ppm, 1 / ppm);
    ctx.font = `700 12px ui-monospace, monospace`;
    ctx.fillStyle = "#2b3a1f";
    ctx.fillText(`${m}`, m * ppm, -2.8 * ppm);
    ctx.restore();
  }

  for (const t of run.things) if (t.x > left && t.x < right) drawThing(ctx, t, now, Math.max(1, 7 / ppm));

  // Trail
  for (const p of f.trail) {
    ctx.fillStyle = `rgb(255 255 255 / ${p.life * 0.6})`;
    ctx.beginPath();
    ctx.arc(p.x, -p.y, 0.35 + (1 - p.life) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cannon
  if (left < 8) {
    const a = (run.angle * Math.PI) / 180;
    if (run.phase === "aim") {
      // The sweet spot, as a gold wedge
      ctx.fillStyle = "rgb(255 210 63 / 0.35)";
      ctx.beginPath();
      ctx.moveTo(0, -CANNON_Y);
      ctx.arc(0, -CANNON_Y, 9, (-SWEET[1] * Math.PI) / 180, (-SWEET[0] * Math.PI) / 180);
      ctx.fill();
      ctx.setLineDash([0.5, 0.6]);
      ctx.strokeStyle = "rgb(255 255 255 / 0.8)";
      ctx.lineWidth = 0.15;
      ctx.beginPath();
      ctx.moveTo(0, -CANNON_Y);
      ctx.lineTo(Math.cos(a) * 12, -CANNON_Y - Math.sin(a) * 12);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.translate(0, -CANNON_Y);
    ctx.rotate(-a);
    ctx.fillStyle = "#37474f";
    ctx.beginPath();
    ctx.roundRect(-1, -0.9, 5, 1.8, 0.5);
    ctx.fill();
    ctx.fillStyle = "#263238";
    ctx.fillRect(3.6, -1.05, 0.7, 2.1);
    ctx.restore();
    ctx.fillStyle = "#795548";
    ctx.beginPath();
    ctx.arc(0, -1, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#5d4037";
    ctx.fillRect(-1.8, -0.6, 3.6, 0.6);
  }

  // The critter (it sits in the barrel while aiming)
  ctx.save();
  if (run.phase === "aim") {
    const a = (run.angle * Math.PI) / 180;
    ctx.translate(Math.cos(a) * 4.4, -CANNON_Y - Math.sin(a) * 4.4);
  } else ctx.translate(run.x, -run.y - 1);
  const grow = Math.max(1, 9 / ppm); // stays big enough to see when zoomed far out
  ctx.scale(grow, grow);
  drawCritter(ctx, levels, run, now);
  ctx.restore();
  ctx.restore();

  // Height marker when the critter is above the top of the screen
  const topY = groundY - (run.y + 1) * ppm;
  if (topY < 0) {
    ctx.fillStyle = "rgb(0 0 0 / 0.45)";
    ctx.beginPath();
    ctx.roundRect(sx(run.x) - 30, 6, 60, 22, 8);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 12px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillText(`↑ ${Math.round(run.y)} m`, sx(run.x), 21);
  }
}

// ---- the screen ----

export default function CritterLaunch({ onScore }) {
  const canvasRef = useRef(null);
  const boardRef = useRef(null);
  const [save, setSave] = useState(loadSave);
  const saveRef = useRef(save);
  saveRef.current = save;
  const runRef = useRef(newRun(save));
  const holding = useRef(false);
  const fx = useRef({ camX: 8, ppm: 20, trail: [], trailClock: 0 });
  const [phase, setPhase] = useState("aim"); // aim | flying | paused | done
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [live, setLive] = useState({ d: 0, h: 0, fuel: 1, coins: 0 });
  const [result, setResult] = useState(null);
  const doneAt = useRef(0);
  const [confirmReset, setConfirmReset] = useState(false);

  const commit = (next) => {
    setSave(next);
    store("critter-save", next);
  };

  // Buy an upgrade; the waiting run picks up the new stats right away
  const buyUpgrade = (id) => {
    const next = structuredClone(saveRef.current);
    if (!buy(next, id)) return;
    commit(next);
    playSound("match");
    if (runRef.current.phase === "aim") runRef.current = newRun(next);
  };

  const nextLaunch = () => {
    runRef.current = newRun(saveRef.current);
    fx.current = { ...fx.current, trail: [] };
    setResult(null);
    setLive({ d: 0, h: 0, fuel: 1, coins: 0 });
    setPhase("aim");
  };

  const land = () => {
    const next = structuredClone(saveRef.current);
    const res = settle(next, runRef.current);
    commit(next);
    setResult(res);
    doneAt.current = performance.now();
    setPhase("done");
    if (res.firstGoal) {
      confetti();
      playSound("win");
    } else playSound(res.record ? "level" : "place");
    if (res.d > 0) onScore?.(res.d);
  };

  useOneButton(boardRef, {
    onDown: () => {
      holding.current = true;
      const p = phaseRef.current;
      if (p === "aim") {
        if (fire(runRef.current)) {
          playSound(runRef.current.sweet ? "zap" : "pop");
          setPhase("flying");
        }
      } else if (p === "paused") setPhase("flying");
      else if (p === "done" && performance.now() - doneAt.current > 700) nextLaunch();
    },
    onUp: () => {
      holding.current = false;
    },
  });

  useEffect(() => {
    const onKey = (e) => {
      if ((e.key === "p" || e.key === "P" || e.key === "Escape") && !e.target.closest?.("input,textarea")) {
        setPhase((p) => (p === "flying" ? "paused" : p === "paused" ? "flying" : p));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  usePauseOnHide(() => setPhase((p) => (p === "flying" ? "paused" : p)));

  useFrameLoop((dt, now) => {
    const run = runRef.current;
    const f = fx.current;
    if (phase === "aim" || phase === "flying") {
      const events = update(run, dt, holding.current);
      for (const e of events) {
        if (e === "stop") land();
        else if (SOUNDS[e]) playSound(SOUNDS[e]);
        if (e === "cactus" && navigator.vibrate) navigator.vibrate(40);
      }
    }
    if (phase === "flying") {
      f.trailClock -= dt;
      if (f.trailClock <= 0 && run.y > 0.5) {
        f.trail.push({ x: run.x, y: run.y + 1, life: 1 });
        f.trailClock = 0.03;
      }
    }
    for (const p of f.trail) p.life -= dt * 1.4;
    f.trail = f.trail.filter((p) => p.life > 0);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    // Zoom out as the critter climbs, and ease the camera after it
    // (zooming out is quick so the critter never leaves the top; zooming back in is gentle)
    const wantPpm = Math.min(w / 34, (h * 0.72) / Math.max(16, run.y + 6));
    f.ppm += (wantPpm - f.ppm) * Math.min(1, dt * (wantPpm < f.ppm ? 10 : 2));
    const wantX = run.phase === "aim" ? 8 : run.x;
    f.camX += (wantX - f.camX) * Math.min(1, dt * 8);
    draw(ctx, w, h, run, saveRef.current.levels, f, now);

    if (phase === "flying") {
      const d = distance(run);
      const hgt = Math.round(run.y);
      const fuel = run.stats.fuel ? run.fuel / run.stats.fuel : 0;
      setLive((l) =>
        l.d === d && l.h === hgt && Math.abs(l.fuel - fuel) < 0.02 && l.coins === run.coins
          ? l
          : { d, h: hgt, fuel, coins: run.coins },
      );
    }
  });

  const levels = save.levels;
  const run = runRef.current;
  const goalShare = Math.min(1, (phase === "done" && result ? result.d : live.d) / GOAL);

  return (
    <div className={`cl ${phase}`}>
      <div className="fs-top">
      <div className="game-row">
        <button
          className="btn small"
          onClick={() => setPhase((p) => (p === "flying" ? "paused" : "flying"))}
          disabled={phase !== "flying" && phase !== "paused"}
        >
          {phase === "paused" ? "Resume" : "Pause"}
        </button>
        <SoundToggle />
      </div>
      <div className="cl-hud">
        <div>
          <span>Distance</span>
          {live.d.toLocaleString()} m
        </div>
        <div>
          <span>Height</span>
          {live.h} m
        </div>
        <div>
          <span>Best</span>
          {save.best.toLocaleString()} m
        </div>
        <div className="cl-cash">
          <span>Cash</span>${save.cash.toLocaleString()}
        </div>
      </div>
      </div>
      <div className="cl-goal" aria-label={`${Math.round(goalShare * 100)}% of the way to the Giant Carrot`}>
        <div style={{ width: `${Math.min(1, save.best / GOAL) * 100}%` }} className="best" />
        <div style={{ width: `${goalShare * 100}%` }} />
        <span>🥕 {GOAL.toLocaleString()} m</span>
      </div>
      <div className="cl-board" ref={boardRef}>
        <canvas ref={canvasRef} aria-label="Critter Launch: a hamster flies from a cannon over the hills" />
        {levels.rocket > 0 && phase === "flying" && (
          <div className="cl-fuel" aria-label="Rocket fuel">
            <div style={{ width: `${live.fuel * 100}%` }} />
          </div>
        )}
        {phase === "aim" && (
          <p className="cl-hint">
            {save.launches === 0 ? "Press Space or tap to fire. Aim for the gold wedge." : "Fire!"}
            {levels.rocket > 0 && save.launches < 6 && " Hold in the air for rocket."}
          </p>
        )}
        {phase === "paused" && (
          <div className="cl-overlay fs-grow">
            <p className="banner">Paused</p>
            <button className="btn primary" onClick={() => setPhase("flying")}>
              Resume
            </button>
          </div>
        )}
        {phase === "done" && result && (
          <div className="cl-overlay cl-result fs-grow">
            <p className="banner">{result.firstGoal ? "The Giant Carrot!" : `${result.d.toLocaleString()} m`}</p>
            {result.firstGoal && (
              <p className="cl-sub">You flew {result.d.toLocaleString()} m and reached it. Keep going for distance.</p>
            )}
            <ul className="cl-pay">
              <li>
                Distance <b>+${result.pay.distance}</b>
              </li>
              {result.pay.coins > 0 && (
                <li>
                  Coins <b>+${result.pay.coins}</b>
                </li>
              )}
              {result.pay.record > 0 && (
                <li>
                  New best <b>+${result.pay.record}</b>
                </li>
              )}
            </ul>
            {/* Spend the takings right here, without scrolling to the shop */}
            <div className="cl-quick" role="group" aria-label={`Upgrades: $${save.cash.toLocaleString()} to spend`}>
              <p>
                <b>${save.cash.toLocaleString()}</b> to spend
              </p>
              {UPGRADES.map((u) => {
                const level = levels[u.id];
                const maxed = level >= u.max;
                const cost = upgradeCost(u.id, level);
                return (
                  <button key={u.id} className="cl-q" disabled={maxed || !canBuy(save, u.id)} onClick={() => buyUpgrade(u.id)} title={u.about}>
                    <strong>{u.label}</strong>
                    <span className="cl-pips" aria-label={`Level ${level} of ${u.max}`}>
                      {Array.from({ length: u.max }, (_, i) => (
                        <i key={i} className={i < level ? "on" : ""} />
                      ))}
                    </span>
                    <em>{maxed ? "Maxed" : `$${cost.toLocaleString()}`}</em>
                  </button>
                );
              })}
            </div>
            <button className="btn primary" onClick={nextLaunch}>
              Launch again
            </button>
          </div>
        )}
      </div>

      <section className="cl-shop" aria-label="Upgrades">
        <h3>
          Upgrades <span>${save.cash.toLocaleString()} to spend</span>
        </h3>
        <ul>
          {UPGRADES.map((u) => {
            const level = levels[u.id];
            const maxed = level >= u.max;
            const cost = upgradeCost(u.id, level);
            const busy = phase === "flying" || phase === "paused";
            return (
              <li key={u.id}>
                <div>
                  <strong>{u.label}</strong>
                  <span>{u.about}</span>
                  <span className="cl-pips" aria-label={`Level ${level} of ${u.max}`}>
                    {Array.from({ length: u.max }, (_, i) => (
                      <i key={i} className={i < level ? "on" : ""} />
                    ))}
                  </span>
                </div>
                <button
                  className="btn small"
                  disabled={maxed || busy || !canBuy(save, u.id)}
                  onClick={() => buyUpgrade(u.id)}
                >
                  {maxed ? "Maxed" : `$${cost.toLocaleString()}`}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="cl-foot">
          Launch {save.launches + (phase === "done" ? 0 : 1)}
          {" · "}
          {confirmReset ? (
            <>
              Start over and lose every upgrade?{" "}
              <button
                className="cl-link"
                onClick={() => {
                  commit(newSave());
                  saveRef.current = newSave();
                  setConfirmReset(false);
                  nextLaunch();
                }}
              >
                Yes, start over
              </button>{" "}
              <button className="cl-link" onClick={() => setConfirmReset(false)}>
                No
              </button>
            </>
          ) : (
            <button className="cl-link" onClick={() => setConfirmReset(true)}>
              Start over
            </button>
          )}
        </p>
      </section>
    </div>
  );
}
