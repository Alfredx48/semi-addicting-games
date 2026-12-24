import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { load, save } from "../../lib/storage";
import { clamp } from "./engine";
import {
  W,
  H,
  BASE,
  MAX_BALLS,
  volleySize,
  levels,
  boosts,
  icons,
  newBoard,
  guide,
  launchVolley,
  recall,
  tick,
} from "./volley";

function paint(ctx, g) {
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const bg = ctx.createRadialGradient(210, 210, 20, 210, 210, 360);
  bg.addColorStop(0, "#211645");
  bg.addColorStop(1, "#060b20");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 4 ? "#ffffff26" : "#86caff80";
    ctx.fillRect((i * 173) % W, (i * i * 13) % H, 1.4, 1.4);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 13px system-ui";
  for (const b of g.bricks) {
    if (!b.hp) continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const hue = 185 + Math.round((100 * b.hp) / b.max);
    ctx.beginPath();
    ctx.roundRect(-12, -12, 24, 24, 4);
    ctx.fillStyle = b.flash ? "#fc9861" : "hsl(" + hue + " 65% 42%)";
    ctx.fill();
    ctx.strokeStyle = "hsl(" + hue + " 98% 75%)";
    ctx.stroke();
    ctx.rotate(-b.angle);
    ctx.fillStyle = "white";
    ctx.fillText(b.hp, 0, 0, 21);
    ctx.restore();
  }
  function dot(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }
  const gold = "#ffda68";
  ctx.fillStyle = g.power === "shield" ? "#66ffff" : "#425080";
  ctx.fillRect(0, BASE + 6, W, 2);
  if (g.phase === "aim") {
    guide(g).forEach((path, stream) => {
      const color = stream ? icons.multiball.color : gold;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(g.x, BASE);
      for (const [x, y] of path) ctx.lineTo(x, y);
      ctx.stroke();
      path.forEach(([x, y], i) => {
        if (i % 4 !== 0) return;
        ctx.globalAlpha = 1 - i / 425;
        dot(x, y, stream ? 1.8 : 2.5, color);
      });
      ctx.restore();
    });
    dot(g.x, BASE, 8, gold);
    ctx.fillStyle = "white";
    ctx.fillText(`×${volleySize(g)}`, g.x + (g.x > 365 ? -29 : 29), BASE - 3);
  }
  if (g.phase === "flight") {
    const gain = g.ballCount - g.launchCount;
    ctx.fillStyle = gold;
    ctx.fillText(`Next ×${g.ballCount}${gain ? "  (+" + gain + ")" : ""}`, W / 2, BASE - 15);
  }
  for (const beam of g.beams) {
    ctx.save();
    ctx.translate(beam.x, BASE);
    ctx.rotate(beam.angle);
    ctx.fillStyle = "#fff1a8";
    ctx.fillRect(-3, -700, 6, 700);
    ctx.restore();
  }
  for (const s of g.sparks) {
    if (s.reward) {
      ctx.fillStyle = icons[s.reward].color;
      ctx.fillText("+ " + icons[s.reward].name, clamp(s.x, 70, W - 70), Math.max(14, s.y - 45 + s.time * 100));
    }
    for (let i = 0; i < 8; i++) {
      const r = 90 * (0.32 - s.time);
      dot(s.x + r * Math.sin(i * 0.785), s.y + r * Math.cos(i * 0.785), s.time * 8, "#e8baff");
    }
  }
  for (const p of g.balls) {
    dot(p.x - p.dx * 6, p.y - p.dy * 6, p.radius, "#ffaa3360");
    dot(p.x, p.y, p.radius, icons[g.power]?.color || gold);
    dot(p.x - 1, p.y - 1, 1.8, "white");
  }
  if (g.landing != null && g.phase === "flight") dot(g.landing, BASE, 5, "white");
}

const key = "ricochet-volley-records";
function records() {
  const saved = load(key, []);
  return levels.map((_, i) => (Number.isSafeInteger(saved?.[i]) && saved[i] >= 0 ? saved[i] : null));
}

export default function BrickVolley({ back, onScore }) {
  const [best, setBest] = useState(records);
  const [g, setGame] = useState(() =>
    newBoard(
      Math.max(
        0,
        best.findIndex((n) => n === null),
      ),
    ),
  );
  const canvas = useRef(null);
  const drag = useRef(null);
  const [paused, setPaused] = useState(false);
  const [, redraw] = useState(0);
  const refresh = () => redraw((n) => n + 1);
  const flight = g.phase === "flight",
    cleared = g.phase === "clear";
  const pickup = flight ? g.rewards[0] : g.power;
  const last = g.index === levels.length - 1;
  const remaining = g.bricks.filter((b) => b.hp).length;

  useLayoutEffect(() => {
    const ctx = canvas.current.getContext("2d");
    if (ctx) paint(ctx, g);
  });

  useEffect(() => {
    if (!flight || paused) return;
    const ctx = canvas.current.getContext("2d");
    let count = g.bricks.filter((b) => b.hp).length;
    let frame,
      previous = performance.now(),
      ticks = 0;
    const animate = (now) => {
      ticks += Math.min(100, now - previous) * 0.18;
      previous = now;
      while (ticks >= 1) {
        tick(g);
        ticks--;
      }
      const next = g.bricks.filter((b) => b.hp).length;
      if (g.phase !== "flight" || count !== next) refresh();
      else if (ctx) paint(ctx, g);
      count = next;
      if (g.phase === "flight") frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    const pause = () => setPaused(true);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", pause);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [g, flight, paused]);

  useEffect(() => {
    if (!cleared) return;
    const next = records();
    next[g.index] = Math.min(next[g.index] ?? Infinity, g.shots);
    save(key, next);
    setBest(next);
    onScore?.(next.reduce((sum, n) => sum + (n === null ? 0 : Math.max(100, 2000 - 50 * n)), 0));
  }, [cleared, g]);

  function start(i) {
    drag.current = null;
    setPaused(false);
    setGame(newBoard(i));
  }
  function fire() {
    launchVolley(g);
    refresh();
  }
  function aim(e) {
    const box = canvas.current.getBoundingClientRect();
    const x = ((e.clientX - box.left) * W) / box.width - g.x;
    const y = BASE - ((e.clientY - box.top) * H) / box.height;
    g.angle = clamp(Math.atan2(x, Math.max(12, y)), -1.39, 1.39);
    refresh();
  }
  function keys(e) {
    if (e.key === "p" && flight) setPaused(!paused);
    else if (e.key === " " || e.key === "Enter") {
      if (!e.repeat && !paused) {
        if (flight) {
          recall(g);
          refresh();
        } else if (!cleared) fire();
      }
    } else if (!flight && !cleared && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
      g.angle = clamp(g.angle + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 0.003 : 0.025), -1.39, 1.39);
      refresh();
    } else return;
    e.preventDefault();
  }

  return (
    <div className="ricochet nr-volley" style={{ "--nr-accent": "#ffda68" }}>
      <div className="nr-console">
        <div className="nr-topbar">
          <button
            className="btn"
            onClick={() => {
              if (flight) setPaused(true);
              back();
            }}
          >
            ← Paddle modes
          </button>
          <strong>Brick Volley</strong>
        </div>
        <div className="nr-stage">
          <div>
            <span className="nr-sector-number">{String(g.index + 1).padStart(2, "0")}</span>
            <div>
              <strong>{levels[g.index]}</strong>
              <span>
                {remaining} bricks · {g.shots} volleys
              </span>
            </div>
          </div>
          <select
            aria-label="Choose level"
            disabled={flight}
            value={g.index}
            onChange={(e) => start(Number(e.target.value))}
          >
            {levels.map((name, i) => (
              <option key={name} value={i} disabled={i > 0 && best[i - 1] === null}>
                {best[i] != null ? "✓ " : ""}Level {i + 1} / 15
              </option>
            ))}
          </select>
        </div>
        <div className="nv-board">
          <canvas
            ref={canvas}
            width={W * 2}
            height={H * 2}
            tabIndex={0}
            aria-label="Drag to aim and release to fire. Left and right arrows aim, Space fires or recalls, P pauses."
            onKeyDown={keys}
            onPointerDown={(e) => {
              if (g.phase !== "aim" || e.button !== 0 || drag.current !== null) return;
              drag.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              e.currentTarget.focus({ preventScroll: true });
              aim(e);
            }}
            onPointerMove={(e) => {
              if (drag.current === e.pointerId) aim(e);
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerUp={(e) => {
              if (drag.current === e.pointerId) {
                drag.current = null;
                // A lift can report different coordinates from the last visible guide.
                fire();
              }
            }}
          />
          {(paused || cleared) && (
            <div className="nv-overlay" role="status">
              <strong>{paused ? "Paused" : last ? "All 15 levels clear!" : "Level clear!"}</strong>
              {cleared && (
                <span>
                  {g.shots} volleys · Best {best[g.index] ?? g.shots}
                </span>
              )}
              <button className="btn" onClick={() => (paused ? setPaused(false) : start(last ? 0 : g.index + 1))}>
                {paused ? "Resume" : last ? "Play again" : "Next level →"}
              </button>
            </div>
          )}
        </div>
        <div className="nv-actions">
          {flight ? (
            <>
              <button
                className="btn"
                disabled={paused}
                onClick={() => {
                  recall(g);
                  refresh();
                }}
              >
                ↓ Recall
              </button>
              <button className="btn" onClick={() => setPaused(!paused)}>
                {paused ? "Continue" : "Pause"}
              </button>
            </>
          ) : (
            <>
              <button className="btn" disabled={cleared} onClick={fire}>
                Fire ×{volleySize(g)}
              </button>
              <button className="btn" onClick={() => start(g.index)}>
                Retry
              </button>
            </>
          )}
          {pickup ? (
            <span className="nv-pickup" role="status" style={{ color: icons[pickup].color }}>
              {flight ? "Up next" : g.rewards.includes(pickup) ? "Bonus ready" : "Ready"}
              <strong>{icons[pickup].name}</strong>
            </span>
          ) : (
            <span>Best {best[g.index] ?? "—"}</span>
          )}
        </div>
        <div className="nv-powers" role="group" aria-label="Boosts">
          {Object.keys(boosts).map((id) => (
            <button
              key={id}
              className="btn"
              title={icons[id].name + " — " + boosts[id]}
              disabled={flight || cleared || (g.used.includes(id) && !g.rewards.includes(id))}
              aria-pressed={g.power === id}
              onClick={() => {
                g.power = g.power === id ? null : id;
                refresh();
              }}
            >
              <b style={{ color: icons[id].color }}>{icons[id].glyph}</b>
              {icons[id].name}
              {g.rewards.includes(id) && (
                <small className="nv-charge">+{g.rewards.filter((power) => power === id).length}</small>
              )}
            </button>
          ))}
        </div>
        <div className="nv-help" aria-live="polite">
          {g.power
            ? boosts[g.power]
            : "Drag to aim, release to fire. Pick a boost above or break a brick to earn your first bonus."}
        </div>
        <details>
          <summary>How to play</summary>
          <p>
            Clear every number in as few volleys as possible. Each hit removes one point. Your first returning ball
            sets the next launch position. Recall ends the volley early.
          </p>
          <p>
            Start each level with 25 balls. Earn 2 per broken brick up to {MAX_BALLS}, even if you recall. Split
            Signal triples your current count for one shot. Each boost recharges next level. Break your first brick
            and every 8 more to earn extra boosts. They equip automatically for the next volley. Switch boosts to
            save a bonus for later.
          </p>
          <p>
            Use ← / → to aim, Shift for fine control, Space to shoot or recall, and P to pause with the board
            focused. Select a boost again to deselect it.
          </p>
          <p>
            Each level contributes 2,000 points minus 50 per counted volley, with a minimum of 100. Only your best
            clear counts.
          </p>
        </details>
      </div>
    </div>
  );
}
