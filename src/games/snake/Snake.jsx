import { useCallback, useEffect, useRef, useState } from "react";
import { SIZE, newGame, step, tickMs, turn } from "./logic";

const KEYS = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
};

function draw(ctx, game, px) {
    const cell = px / SIZE;
  ctx.clearRect(0, 0, px, px);
  ctx.fillStyle = "#140a26"; // neon needs the dark board in both themes
  ctx.fillRect(0, 0, px, px);
  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  for (let i = 1; i < SIZE; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, px); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(px, i * cell); ctx.stroke();
  }

  const glow = (color, blur) => { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.fillStyle = color; };

  if (game.portals) {
    game.portals.forEach((p) => {
      glow("#3df2ff", 16);
      ctx.beginPath();
      ctx.arc((p.x + 0.5) * cell, (p.y + 0.5) * cell, cell * 0.42, 0, Math.PI * 2);
      ctx.lineWidth = cell * 0.16; ctx.strokeStyle = "#3df2ff"; ctx.stroke();
    });
  }

  const f = game.food;
  glow(f.gold ? "#ffd23f" : "#ff4f6d", 18);
  ctx.beginPath();
  ctx.arc((f.x + 0.5) * cell, (f.y + 0.5) * cell, cell * (f.gold ? 0.42 : 0.34), 0, Math.PI * 2);
  ctx.fill();

  game.snake.forEach((c, i) => {
    const t = i / game.snake.length;
    glow(`hsl(${140 - t * 60} 100% ${60 - t * 15}%)`, i === 0 ? 20 : 8);
    const inset = i === 0 ? 1 : 2;
    ctx.beginPath();
    ctx.roundRect(c.x * cell + inset, c.y * cell + inset, cell - inset * 2, cell - inset * 2, cell * 0.3);
    ctx.fill();
  });
  ctx.shadowBlur = 0;
}

export default function Snake({ onScore }) {
  const canvasRef = useRef(null);
  const gameRef = useRef(newGame());
  const [phase, setPhase] = useState("ready"); // ready | running | paused | over
  const [score, setScore] = useState(0);
  const [portalsOpen, setPortalsOpen] = useState(false);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const px = canvas.clientWidth * devicePixelRatio;
    if (canvas.width !== px) canvas.width = canvas.height = px;
    draw(canvas.getContext("2d"), gameRef.current, px);
  }, []);

  const start = () => {
    gameRef.current = newGame();
    setScore(0);
    setPortalsOpen(false);
    setPhase("running");
  };

  const steer = useCallback(
    (dir) => {
      if (phase === "ready" || phase === "over") start();
      gameRef.current = turn(gameRef.current, dir);
    },
    [phase],
  );

  // Game loop: setTimeout so the tick speed can change as you score.
  useEffect(() => {
    if (phase !== "running") return render();
    let timer;
    const tick = () => {
      const g = step(gameRef.current);
      gameRef.current = g;
      setScore(g.score);
      if (g.portals) setPortalsOpen(true);
      render();
      if (!g.alive) {
        setPhase("over");
        onScore(g.score);
        return;
      }
      timer = setTimeout(tick, tickMs(g));
    };
    timer = setTimeout(tick, tickMs(gameRef.current));
    return () => clearTimeout(timer);
  }, [phase, render, onScore]);

  useEffect(() => {
    const onKey = (e) => {
      if (KEYS[e.key]) {
        e.preventDefault();
        steer(KEYS[e.key]);
      } else if (e.key === " " || e.key === "p" || e.key === "P") {
        e.preventDefault();
        setPhase((p) => (p === "running" ? "paused" : p === "paused" ? "running" : p));
        if (phase === "ready" || phase === "over") start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steer, phase]);

  useEffect(() => {
    window.addEventListener("resize", render);
    return () => window.removeEventListener("resize", render);
  }, [render]);

  // Swipe to steer on touch screens.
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
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return phase !== "running" && steer("right");
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  return (
    <div style={{ display: "grid", gap: 12, justifyItems: "center" }}>
      <div className="hud">
        <div><span>Score </span>{score}</div>
        <div><span>Length </span>{gameRef.current.snake.length}</div>
        {portalsOpen && <div style={{ color: "var(--accent-2)" }}>Portals open!</div>}
      </div>
      <div style={{ position: "relative", width: "100%", maxWidth: 480 }}>
        <canvas
          ref={canvasRef}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          style={{ width: "100%", aspectRatio: "1", display: "block", borderRadius: 12, border: "2px solid var(--line)", touchAction: "none" }}
          aria-label="Snake board"
        />
        {phase !== "running" && (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", gap: 12, textAlign: "center", background: "rgb(10 5 20 / 0.6)", borderRadius: 12 }}>
            <p className={`banner${phase === "over" ? " lose" : ""}`} style={{ color: phase === "over" ? undefined : "#fff" }}>
              {phase === "over" ? `Game over · ${score}` : phase === "paused" ? "Paused" : "Neon Snake"}
            </p>
            <button className="btn primary" onClick={() => (phase === "paused" ? setPhase("running") : start())}>
              {phase === "paused" ? "Resume" : phase === "over" ? "Play again" : "Start"}
            </button>
            <p style={{ color: "#ddd", margin: 0, fontSize: "0.9rem" }}>Arrows / WASD / swipe</p>
          </div>
        )}
      </div>
      {phase === "running" && (
        <button className="btn small" onClick={() => setPhase("paused")}>Pause</button>
      )}
    </div>
  );
}
