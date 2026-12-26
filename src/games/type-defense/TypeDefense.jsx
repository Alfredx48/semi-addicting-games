import { useEffect, useRef, useState } from "react";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { fitCanvas, useFrameLoop, usePauseOnHide } from "../../lib/gameLoop";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import {
  accuracy,
  CITY_HP,
  GROUND,
  MAX_CITY_HP,
  newGame,
  release,
  SPECIALS,
  typeKey,
  update,
  WORLD_W,
  wpm,
} from "./logic";
import "./type-defense.css";

const FONT_UNITS = 3.6;

// Where each building of the skyline stands, and how tall it is
const BUILDINGS = Array.from({ length: MAX_CITY_HP }, (_, i) => ({
  x: 4 + i * 11.6,
  w: 9 + (i % 3),
  h: 7 + ((i * 7) % 5) * 1.6,
}));

function draw(ctx, w, h, game, fx) {
  const s = w / WORLD_W;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#0b0f2a");
  sky.addColorStop(0.7, "#2a1445");
  sky.addColorStop(1, "#4a1f3a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgb(255 255 255 / 0.5)";
  for (let i = 0; i < 50; i++)
    ctx.fillRect(((i * 37.7) % 100) * s, ((i * 53.3) % 110) * s, i % 4 ? 1 : 2, i % 4 ? 1 : 2);
  if (game.freeze > 0) {
    ctx.fillStyle = `rgb(127 220 255 / ${Math.min(0.18, game.freeze * 0.06)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // The city: one building per block of health; lost ones are rubble
  const ground = GROUND * s;
  for (let i = 0; i < MAX_CITY_HP; i++) {
    const b = BUILDINGS[i];
    const alive = i < game.city;
    if (!alive && i >= CITY_HP) continue; // an empty lot, until a repair word builds on it
    const x = b.x * s;
    const bh = (alive ? b.h : 2) * s;
    ctx.fillStyle = alive ? "#2d2350" : "#3a2a2a";
    ctx.fillRect(x, ground + 6 * s - bh, b.w * s, bh + 20 * s);
    if (alive) {
      ctx.fillStyle = "#ffd76b";
      for (let wy = ground + 6 * s - bh + 2 * s; wy < ground + 5 * s; wy += 2.6 * s)
        for (let wx = x + 1.5 * s; wx < x + b.w * s - 1.5 * s; wx += 2.4 * s)
          if ((Math.floor(wx) * 7 + Math.floor(wy) * 3) % 5) ctx.fillRect(wx, wy, 1 * s, 1.1 * s);
    }
  }
  ctx.fillStyle = "#1a1230";
  ctx.fillRect(0, ground + 6 * s, w, h);

  // The cannon in the middle of the city
  const cx = (WORLD_W / 2) * s;
  const cy = (GROUND + 3) * s;
  const aimAt = game.target ?? fx.lastTarget;
  const angle = aimAt ? Math.atan2(aimAt.y * s - cy, aimAt.x * s - cx) : -Math.PI / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle + Math.PI / 2);
  ctx.fillStyle = "#3df2ff";
  ctx.fillRect(-1 * s, -6 * s, 2 * s, 6 * s);
  ctx.restore();
  ctx.fillStyle = "#5b4a9a";
  ctx.beginPath();
  ctx.arc(cx, cy, 3.2 * s, Math.PI, 0);
  ctx.fill();

  // Shots: a laser line to where the word was hit
  for (const shot of game.shots) {
    ctx.strokeStyle = `rgb(61 242 255 / ${shot.life / 0.15})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 3 * s);
    ctx.lineTo(shot.x * s, shot.y * s);
    ctx.stroke();
  }

  // Words, with a glowing tail as they fall
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  // The locked word is drawn last, so nothing covers it
  const ordered = game.target ? [...game.words.filter((o) => o !== game.target), game.target] : game.words;
  for (const word of ordered) {
    const size = Math.max(FONT_UNITS * s, 12) * (word.boss ? 1.25 : 1);
    ctx.font = `700 ${size}px ui-monospace, "Sono", monospace`;
    const tw = ctx.measureText(word.text).width;
    const edge = size * 0.4 + 3;
    const x = Math.max(edge, Math.min(w - edge - tw, word.x * s - tw / 2));
    const y = word.y * s;
    const color = word.special ? SPECIALS[word.special].color : word.boss ? "#ff4f6d" : "#ff9b5e";
    const tail = ctx.createLinearGradient(0, y - 14 * s, 0, y);
    tail.addColorStop(0, "rgb(0 0 0 / 0)");
    tail.addColorStop(1, `${color}66`);
    ctx.fillStyle = tail;
    ctx.fillRect(x + tw * 0.2, y - 14 * s, tw * 0.6, 14 * s);
    const targeted = word === game.target;
    ctx.fillStyle = targeted ? "rgb(10 8 30 / 0.92)" : "rgb(10 8 30 / 0.72)";
    ctx.strokeStyle = targeted ? "#fff" : color;
    ctx.lineWidth = targeted ? 3 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x - size * 0.4, y - size * 0.75, tw + size * 0.8, size * 1.5, size * 0.4);
    ctx.fill();
    ctx.stroke();
    const done = word.text.slice(0, word.typed);
    // Typed letters fade out, which reads on every word color (cyan got lost on blue Freeze words)
    ctx.fillStyle = "rgb(255 255 255 / 0.3)";
    ctx.fillText(done, x, y);
    ctx.fillStyle = word.special ? color : "#fff";
    ctx.fillText(word.text.slice(word.typed), x + ctx.measureText(done).width, y);
  }

  // Explosions
  for (const p of fx.sparks) {
    ctx.fillStyle = `hsl(${p.hue} 100% 65% / ${p.life})`;
    ctx.fillRect(p.x * s - 1.5, p.y * s - 1.5, 3, 3);
  }
  if (fx.flash > 0) {
    ctx.fillStyle = `rgb(255 80 100 / ${fx.flash})`;
    ctx.fillRect(0, 0, w, h);
  }
}

export default function TypeDefense({ onScore }) {
  const canvasRef = useRef(null);
  const inputRef = useRef(null);
  const gameRef = useRef(newGame());
  const fx = useRef({ sparks: [], flash: 0, lastTarget: null });
  const [phase, setPhase] = useState("ready"); // ready | playing | paused | over
  const [hud, setHud] = useState({ score: 0, wave: 0, combo: 0, city: CITY_HP });
  const [best, setBest] = useState(() => load("typedef-best", 0));
  const [result, setResult] = useState(null);
  const [banner, setBanner] = useState(null);
  const [fitHeight, setFitHeight] = useState(null);
  const hudRef = useRef(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const focusInput = () => inputRef.current?.focus({ preventScroll: true });
  const touch = () => matchMedia("(hover: none)").matches;
  // In fullscreen the frame already fills the screen: scrolling inside it would
  // only push the title bar (and its Exit button) out of sight.
  const inFullscreen = () => !!canvasRef.current?.closest(".frame.full");

  const start = () => {
    gameRef.current = newGame();
    fx.current = { sparks: [], flash: 0, lastTarget: null };
    setHud({ score: 0, wave: 0, combo: 0, city: CITY_HP });
    setResult(null);
    setPhase("playing");
    focusInput();
    if (touch() && !inFullscreen()) hudRef.current?.scrollIntoView({ block: "start" });
  };

  const burst = (x, y, n, hue) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 10 + Math.random() * 25;
      fx.current.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1,
        hue: hue + Math.random() * 40,
      });
    }
  };

  const handle = (events, word) => {
    const game = gameRef.current;
    for (const e of events) {
      if (e === "hit") playSound("tick");
      else if (e === "miss") playSound("miss");
      else if (e === "kill" || e === "boss") {
        playSound(e === "boss" ? "win" : "pop");
        if (word) burst(word.x, word.y, e === "boss" ? 50 : 18, word.special === "freeze" ? 180 : 20);
      } else if (e === "bomb") {
        playSound("match");
        for (let i = 0; i < 6; i++) burst(10 + Math.random() * 80, 20 + Math.random() * 80, 12, 40);
      } else if (e === "freeze" || e === "repair") playSound("match");
      else if (e === "crash") {
        playSound("lose");
        fx.current.flash = 0.35;
        if (navigator.vibrate) navigator.vibrate(80);
      } else if (e === "wave") {
        setBanner(game.wave % 5 === 0 ? `Wave ${game.wave}: a boss word!` : `Wave ${game.wave}`);
        setTimeout(() => setBanner(null), 1600);
      }
    }
    setHud({ score: game.score, wave: game.wave, combo: game.combo, city: game.city });
  };

  const finish = () => {
    const game = gameRef.current;
    const record = game.score > best;
    if (record) {
      setBest(game.score);
      save("typedef-best", game.score);
      if (best > 0) confetti();
    }
    setResult({
      score: game.score,
      wave: game.wave,
      wpm: wpm(game),
      accuracy: accuracy(game),
      bestCombo: game.bestCombo,
      killed: game.killed,
      record: record && best > 0,
    });
    onScore?.(game.score);
    setPhase("over");
  };

  const press = (key) => {
    const game = gameRef.current;
    if (phaseRef.current !== "playing") return;
    const events = typeKey(game, key);
    if (game.lastHit) fx.current.lastTarget = game.lastHit;
    handle(events, game.lastHit);
  };

  // Letters come in through the hidden text box (it brings up a phone's keyboard),
  // or from anywhere on the page when that box isn't focused. The box always holds
  // one space, so a phone's Backspace has something to delete: Android keyboards
  // send no usable key for it, only the deletion.
  const SENTINEL = " ";
  const resetInput = (el) => {
    el.value = SENTINEL;
    el.setSelectionRange?.(1, 1);
  };
  const onInput = (e) => {
    const el = e.target;
    if (e.nativeEvent.inputType?.startsWith("delete") || el.value.length < SENTINEL.length) {
      if (phaseRef.current === "playing") release(gameRef.current);
    } else {
      for (const ch of el.value.slice(SENTINEL.length)) press(ch);
    }
    resetInput(el);
  };
  useEffect(() => {
    if (inputRef.current) resetInput(inputRef.current);
  }, []);
  // On a phone, closing the keyboard mid-game pauses it: words falling with no
  // way to type them is no fun. Resume brings the keyboard back.
  const onInputBlur = () => {
    if (touch() && phaseRef.current === "playing") setPhase("paused");
  };
  useEffect(() => {
    const onKey = (e) => {
      const p = phaseRef.current;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        if (p !== "playing") return;
        if (gameRef.current.target) release(gameRef.current);
        else setPhase("paused");
        return;
      }
      // From the text box, Backspace arrives as a deletion in onInput instead
      if (e.key === "Backspace" && p === "playing" && e.target !== inputRef.current) {
        release(gameRef.current);
        return;
      }
      if (e.key === "Enter" && !e.target.closest?.("button")) {
        if (p === "ready" || p === "over") start();
        else if (p === "paused") {
          setPhase("playing");
          focusInput();
        }
        return;
      }
      if (e.target === inputRef.current || e.target.closest?.("input,textarea,select")) return;
      if (/^[a-zA-Z]$/.test(e.key) && p === "playing") {
        e.preventDefault();
        press(e.key);
        focusInput();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // start, press and focusInput only use refs and setters, so binding once is safe
  }, []);

  // When a phone's keyboard opens, shrink the board so the whole sky stays in view above it.
  // The page scrolls the HUD to the top and the board fits under it. In fullscreen the
  // frame keeps clear of the keyboard (GameFrame does that) and the CSS fits the board.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !touch()) return;
    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const hud = hudRef.current;
        const board = canvasRef.current?.parentElement;
        if (!hud || !board) return;
        const keyboardOpen = vv.height < window.innerHeight * 0.8;
        if (!keyboardOpen) return setFitHeight(null);
        if (inFullscreen()) return setFitHeight(null);
        setFitHeight(Math.max(160, vv.height - hud.offsetHeight - 16));
        hud.scrollIntoView({ block: "start" });
      });
    };
    vv.addEventListener("resize", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      cancelAnimationFrame(raf);
    };
  }, []);

  usePauseOnHide(() => setPhase((p) => (p === "playing" ? "paused" : p)));

  useFrameLoop((dt) => {
    const game = gameRef.current;
    const f = fx.current;
    if (phase === "playing") {
      const events = update(game, dt);
      if (events.length) handle(events);
      if (game.over && !game.reported) {
        game.reported = true;
        finish();
      }
    }
    for (const p of f.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 30 * dt;
      p.life -= dt * 1.6;
    }
    f.sparks = f.sparks.filter((p) => p.life > 0);
    f.flash = Math.max(0, f.flash - dt);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    draw(ctx, w, h, game, f);
  });

  return (
    <div className="td fs-wide">
      <div className="fs-side">
      {/* Tapping these leaves the text box focused, so the keyboard stays up */}
      <div className="game-row" onPointerDown={(e) => e.preventDefault()}>
        <button
          className="btn small"
          onClick={() => {
            setPhase((p) => (p === "playing" ? "paused" : "playing"));
            if (phase === "paused") focusInput();
          }}
          disabled={phase !== "playing" && phase !== "paused"}
        >
          {phase === "paused" ? "Resume" : "Pause"}
        </button>
        <SoundToggle />
      </div>
      <div className="td-hud" ref={hudRef}>
        <div>
          <span>Score</span>
          {hud.score.toLocaleString()}
        </div>
        <div>
          <span>Wave</span>
          {hud.wave}
        </div>
        <div>
          <span>Combo</span>×{hud.combo}
        </div>
        <div className="td-city" aria-label={`${hud.city} city blocks left`}>
          <span>City</span>
          {Array.from({ length: Math.max(hud.city, CITY_HP) }, (_, i) => (
            <i key={i} className={i < hud.city ? "up" : ""} />
          ))}
        </div>
        <div>
          <span>Best</span>
          {best.toLocaleString()}
        </div>
      </div>
      </div>

      <div className="fs-fit">
      <div
        className="td-board"
        // Keep the text box focused when the sky is tapped, so the keyboard stays up.
        // Starting and resuming wait for the click: iOS only opens the keyboard
        // for a focus that comes from a finished tap.
        onPointerDown={(e) => {
          if (!e.target.closest("button, input")) e.preventDefault();
        }}
        onClick={(e) => {
          if (e.target.closest("button")) return;
          if (phase === "ready") start();
          else if (phase === "paused") setPhase("playing");
          focusInput();
        }}
      >
        <canvas
          ref={canvasRef}
          style={fitHeight ? { width: `min(100%, ${Math.round(fitHeight / 1.4)}px)` } : undefined}
          aria-label="Type Defense: words falling on the city"
        />
        <input
          ref={inputRef}
          className="td-input"
          aria-label="Type the falling words here"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck="false"
          enterKeyHint="go"
          onInput={onInput}
          onBlur={onInputBlur}
        />
        {banner && phase === "playing" && <p className="td-banner">{banner}</p>}
        {phase !== "playing" && (
          <div className="td-overlay fs-grow">
            {phase === "over" && result ? (
              <>
                <p className="banner lose">The city fell</p>
                <p className="td-sub">
                  {result.score.toLocaleString()} points · wave {result.wave}
                </p>
                <dl className="td-stats">
                  <div>
                    <dt>Speed</dt>
                    <dd>{result.wpm} wpm</dd>
                  </div>
                  <div>
                    <dt>Accuracy</dt>
                    <dd>{result.accuracy}%</dd>
                  </div>
                  <div>
                    <dt>Best combo</dt>
                    <dd>×{result.bestCombo}</dd>
                  </div>
                  <div>
                    <dt>Words</dt>
                    <dd>{result.killed}</dd>
                  </div>
                </dl>
                {result.record && <p className="td-best">New best!</p>}
                <button className="btn primary" onClick={start}>
                  Play again
                </button>
              </>
            ) : phase === "paused" ? (
              <>
                <p className="banner">Paused</p>
                <button
                  className="btn primary"
                  onClick={() => {
                    setPhase("playing");
                    focusInput();
                  }}
                >
                  Resume
                </button>
              </>
            ) : (
              <>
                <p className="banner">Type Defense</p>
                <p className="td-sub">Type a falling word to shoot it down before it hits the city.</p>
                <p className="td-legend">
                  {Object.entries(SPECIALS).map(([id, sp]) => (
                    <span key={id}>
                      <i style={{ background: sp.color }} />
                      {sp.label} {sp.about}
                    </span>
                  ))}
                </p>
                <button className="btn primary" onClick={start}>
                  Start
                </button>
              </>
            )}
          </div>
        )}
      </div>
      </div>
      <p className="td-help">Backspace or Esc lets go of a word. Esc with nothing locked pauses.</p>
    </div>
  );
}
