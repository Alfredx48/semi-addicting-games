import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { confetti } from "../../lib/confetti";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import BoostIcon from "./BoostIcon";
import BallLocker, { Preview, UnlockTile } from "./BallLocker";
import { drawAim, drawBall, drawVolley, styles } from "./cosmetics";
import { clamp } from "./engine";
import { slots, starsFor, starsInReach, targets, validStyle } from "./unlocks";
import {
  W,
  H,
  BASE,
  MAX_BALLS,
  maxBallsAt,
  gainAt,
  startAt,
  volleySize,
  levels,
  boosts,
  bonusAt,
  bonusesEarned,
  icons,
  newBoard,
  guide,
  launchVolley,
  recall,
  tick,
} from "./volley";

// The guide simulates a whole volley, so keep it until the aim changes.
const guides = new WeakMap();
function aimPaths(g) {
  const key = [g.angle, g.power, g.x, g.ballCount].join();
  if (guides.get(g)?.key !== key) guides.set(g, { key, paths: guide(g) });
  return guides.get(g).paths;
}

const still = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function paint(ctx, g, style) {
  const time = still() ? 0 : performance.now() / 1000;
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
    if (b.hp > 999) ctx.font = "bold 10px system-ui";
    ctx.fillText(b.hp, 0, 0, 22);
    ctx.restore();
  }
  function dot(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }
  const gold = "#ffda68";
  ctx.fillStyle = "#425080";
  ctx.fillRect(0, BASE + 6, W, 2);
  if (g.phase === "aim") {
    aimPaths(g).forEach((path, stream) =>
      drawAim(ctx, style.aim, [[g.x, BASE], ...path], time, stream ? 0.55 : 1),
    );
    drawBall(ctx, style.ball, g.x, BASE, 7, time);
    ctx.fillStyle = "white";
    ctx.font = "bold 13px system-ui";
    ctx.fillText(`×${volleySize(g)}`, g.x + (g.x > 365 ? -34 : 34), BASE - 3);
  } else guides.delete(g);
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
    for (let i = 0; i < 8; i++) {
      const r = 90 * (0.32 - s.time);
      dot(s.x + r * Math.sin(i * 0.785), s.y + r * Math.cos(i * 0.785), s.time * 8, "#e8baff");
    }
  }
  drawVolley(ctx, g.balls, style, time, icons[g.power]?.color);
  if (g.landing != null && g.phase === "flight") dot(g.landing, BASE, 5, "white");
}

// Records from before the 2026-12 rebalance used far weaker bricks. They still
// open levels, but only results on the current boards earn unlocks.
const oldKey = "ricochet-volley-records";
const key = "ricochet-volley-records-2";
const styleKey = "ricochet-volley-style";
const allKey = "ricochet-volley-all";
function records(from = key) {
  const saved = load(from, []);
  return levels.map((_, i) => (Number.isSafeInteger(saved?.[i]) && saved[i] >= 0 ? saved[i] : null));
}

export default function BrickVolley({ back, onScore }) {
  const [best, setBest] = useState(records);
  const [reached] = useState(() => records(oldKey));
  const isCleared = (i) => best[i] !== null || reached[i] !== null;
  const [g, setGame] = useState(() => {
    const i = Math.max(
      0,
      best.findIndex((_, i) => !isCleared(i)),
    );
    return { ...newBoard(i), prior: best[i] };
  });
  const [all, setAll] = useState(() => load(allKey, false) === true);
  const [style, setStyle] = useState(() => validStyle(load(styleKey, null), best, all));
  const [locker, setLocker] = useState(false);
  const canvas = useRef(null);
  const tray = useRef(null);
  const [drops, setDrops] = useState([]);
  const seen = useRef({ g: null, earned: 0, free: 0, timers: [] });
  const drag = useRef(null);
  const [paused, setPaused] = useState(false);
  const [, redraw] = useState(0);
  const refresh = () => redraw((n) => n + 1);
  const flight = g.phase === "flight",
    cleared = g.phase === "clear";
  const stars = starsFor(g.index, g.shots);
  const reach = starsInReach(g);
  // `prior` is the record this attempt started with
  const fresh = cleared ? slots.slice(starsFor(g.index, g.prior), stars) : [];
  const pickup = flight ? g.rewards[0] : g.power;
  const last = g.index === levels.length - 1;
  const remaining = g.bricks.filter((b) => b.hp).length;

  useLayoutEffect(() => {
    const ctx = canvas.current.getContext("2d");
    if (ctx) paint(ctx, g, style);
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
      else if (ctx) paint(ctx, g, style);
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
  }, [g, flight, paused, style]);

  // Each new bonus pops out of its brick, shows its name, then flies to its icon.
  const earned = bonusesEarned(g);
  useLayoutEffect(() => {
    const before = seen.current;
    if (before.g !== g) {
      before.timers.forEach(clearTimeout);
      seen.current = { g, earned, free: 0, timers: [] };
      setDrops([]);
      return;
    }
    if (earned <= before.earned || g.phase === "clear") return;
    const board = canvas.current.getBoundingClientRect();
    const now = performance.now();
    for (let n = before.earned; n < earned; n++) {
      const power = bonusAt(n);
      const brick = g.sparks.findLast?.((s) => s.reward === power) ?? { x: W / 2, y: H / 2 };
      const icon = tray.current.children[Object.keys(boosts).indexOf(power)].getBoundingClientRect();
      const x = clamp((brick.x / W) * board.width, 90, Math.max(90, board.width - 90));
      const y = clamp((brick.y / H) * board.height, 70, Math.max(70, board.height - 90));
      const start = Math.max(now, before.free);
      before.free = start + 1000;
      const drop = {
        id: n,
        power,
        style: {
          left: x,
          top: y,
          color: icons[power].color,
          "--dx": `${icon.x + icon.width / 2 - board.x - x}px`,
          "--dy": `${icon.y + icon.height / 2 - board.y - y}px`,
        },
      };
      // Timers rather than animation events: reduced motion turns every animation off
      const show = () => {
        setDrops((old) => [...old, drop]);
        playSound("powerup");
      };
      if (start > now) before.timers.push(setTimeout(show, start - now));
      else show();
      before.timers.push(setTimeout(() => setDrops((old) => old.filter((d) => d !== drop)), start - now + 1700));
    }
    before.earned = earned;
  }, [g, earned]);
  useEffect(() => () => seen.current.timers.forEach(clearTimeout), []);

  // Keep the aim line and the waiting ball moving between shots.
  useEffect(() => {
    if (g.phase !== "aim" || locker || still()) return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    let frame,
      last = 0;
    const animate = (now) => {
      if (now - last > 30) {
        last = now;
        paint(ctx, g, style);
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [g, g.phase, locker, style]);

  useEffect(() => {
    if (!cleared) return;
    const next = records();
    next[g.index] = Math.min(next[g.index] ?? Infinity, g.shots);
    save(key, next);
    setBest(next);
    onScore?.(next.reduce((sum, n) => sum + (n === null ? 0 : Math.max(100, 2000 - 50 * n)), 0));
    if (starsFor(g.index, g.shots) > starsFor(g.index, g.prior)) confetti();
  }, [cleared, g]);

  function toggleAll() {
    save(allKey, !all);
    setAll(!all);
    equip(validStyle(style, best, !all));
    if (!all) confetti();
  }

  function equip(change) {
    const next = { ...style, ...change };
    setStyle(next);
    save(styleKey, next);
  }

  function start(i) {
    drag.current = null;
    setPaused(false);
    setGame({ ...newBoard(i), prior: best[i] });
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
        <div className="nv-header">
          <button
            className="nv-back"
            aria-label="Back to Paddle modes"
            title="Paddle modes"
            onClick={() => {
              if (flight) setPaused(true);
              back();
            }}
          >
            ←
          </button>
          <div>
            <strong>{levels[g.index]}</strong>
            <span>
              <span className="nv-wide">
                {remaining} {remaining === 1 ? "brick" : "bricks"} ·{" "}
              </span>
              {g.shots} <span className="nv-word">{g.shots === 1 ? "volley" : "volleys"}</span> ·{" "}
              {reach ? (
                <b title={`Finish within ${targets[g.index][reach - 1]} volleys for ${reach} of 3 stars`}>
                  {"★".repeat(reach)}
                  <i>{"★".repeat(3 - reach)}</i> by {targets[g.index][reach - 1]}
                </b>
              ) : (
                "no stars left"
              )}
            </span>
          </div>
          <select
            aria-label="Choose level"
            disabled={flight}
            value={g.index}
            onChange={(e) => start(Number(e.target.value))}
          >
            {levels.map((name, i) => (
              <option key={name} value={i} disabled={i > 0 && !isCleared(i - 1)}>
                {starsFor(i, best[i]) ? `L${i + 1} ${"★".repeat(starsFor(i, best[i]))}` : `Level ${i + 1}`}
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
          {!cleared &&
            drops.map(({ id, power, style: place }) => (
              <div key={id} className="nv-drop" style={place} aria-hidden="true">
                <b>
                  <BoostIcon id={power} />
                </b>
                <span>
                  <small>Power-up!</small>
                  {icons[power].name}
                </span>
              </div>
            ))}
          {(paused || cleared) && (
            <div className="nv-overlay" role="status">
              <strong>{paused ? "Paused" : last ? "All 15 levels clear!" : "Level clear!"}</strong>
              {cleared && (
                <>
                  <div className="nv-stars" aria-label={`${stars} of 3 stars`}>
                    {targets[g.index].map((goal, i) => (
                      <span key={goal} className={i < stars ? "is-won" : ""}>
                        ★<small>≤{goal}</small>
                      </span>
                    ))}
                  </div>
                  <span>
                    {g.shots} {g.shots === 1 ? "volley" : "volleys"} · Best{" "}
                    {Math.min(best[g.index] ?? g.shots, g.shots)}
                  </span>
                  {fresh.length > 0 && (
                    <>
                      <em>New! Tap to equip</em>
                      <div className="nv-won">
                        {fresh.map((slot) => (
                          <UnlockTile
                            key={slot}
                            slot={slot}
                            style={g.index + 1}
                            best={best}
                            equipped={style[slot] === g.index + 1}
                            onEquip={equip}
                          />
                        ))}
                      </div>
                    </>
                  )}
                  {stars < 3 && (
                    <span>
                      Finish in {targets[g.index][stars]} or fewer to unlock {styles[g.index + 1][slots[stars]]}
                    </span>
                  )}
                </>
              )}
              <button className="btn" onClick={() => (paused ? setPaused(false) : start(last ? 0 : g.index + 1))}>
                {paused ? "Resume" : last ? "Play again" : "Next level →"}
              </button>
            </div>
          )}
        </div>
        <div className="nv-powers" ref={tray} role="group" aria-label="Boosts">
          {Object.keys(boosts).map((id) => {
            const charges = g.rewards.filter((power) => power === id).length;
            return (
              <button
                key={id}
                className={charges ? "has-bonus" : undefined}
                aria-label={`${icons[id].name}: ${boosts[id]}${charges ? ` ${charges} bonus ready.` : ""}`}
                title={`${icons[id].name}: ${boosts[id]}`}
                style={{ color: icons[id].color }}
                disabled={flight || cleared || (g.used.includes(id) && !charges)}
                aria-pressed={g.power === id}
                onClick={() => {
                  g.power = g.power === id ? null : id;
                  refresh();
                }}
              >
                <BoostIcon id={id} />
                {drops
                  .filter((d) => d.power === id)
                  .map((d) => (
                    <i key={d.id} />
                  ))}
                {charges > 0 && <small className="nv-charge">+{charges}</small>}
              </button>
            );
          })}
        </div>
        <div className="nv-help" role="status">
          {pickup ? (
            <>
              <strong style={{ color: icons[pickup].color }}>{icons[pickup].name}</strong>
              {(flight || g.rewards.includes(pickup)) && (
                <span className="nv-when">{flight ? "Up next" : "Bonus ready"}</span>
              )}
              {" · "}
              {boosts[pickup]}
            </>
          ) : flight ? (
            "Break bricks to earn bonus boosts."
          ) : (
            "Drag to aim, release to fire. Icons add a boost."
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
              <button
                className="btn nv-open-locker"
                aria-label="Balls and trails"
                title="Balls and trails"
                onClick={() => setLocker(true)}
              >
                <Preview slot="ball" style={style.ball} width={40} height={40} />
              </button>
              <button
                className="btn nv-retry"
                aria-label="Retry level"
                title="Retry"
                onClick={() => start(g.index)}
              >
                ↻
              </button>
            </>
          )}
        </div>
        {locker && (
          <BallLocker
            best={best}
            all={all}
            equipped={style}
            onEquip={equip}
            onToggleAll={toggleAll}
            onClose={() => setLocker(false)}
          />
        )}
        <details>
          <summary>How to play</summary>
          <p>
            Clear every number in as few volleys as possible. Each hit removes one point. Your first returning ball
            sets the next launch position. Recall ends the volley early.
          </p>
          <p>
            Start level 1 with {startAt(0)} balls and later levels with more, up to {startAt(levels.length - 1)}.
            Earn {gainAt(0)} per broken brick, up to {MAX_BALLS}, even if you recall. From level 6 the limit rises
            by 60 each level, up to {maxBallsAt(levels.length - 1)}, and each brick earns more. Extra Balls raises
            the limit too. Split Signal triples your current count for one shot. Each boost recharges next level.
            Break your first brick and every 8 more to earn extra boosts. They equip automatically for the next
            volley. Switch boosts to save a bonus for later.
          </p>
          <p>
            Each level has three star goals. One star unlocks a new ball, two its aim line, and three its flight
            trail. Tap the ball beside the retry button to see and equip your collection.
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
