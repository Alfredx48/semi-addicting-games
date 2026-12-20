import { useRef, useState } from "react";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { fitCanvas, useFrameLoop, usePauseOnHide } from "../../lib/gameLoop";
import { useOneButton } from "../../lib/oneButton";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import { WIDTH, drop, newTower, tick } from "./logic";
import "./stack-tower.css";

const BLOCK_H = 8; // world units; the play area is 100 wide
const RESTART_DELAY_MS = 600;
const hueFor = (i) => (330 + i * 11) % 360;

function blockPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// Pixels per world unit. In a window the play area is the canvas's width. In fullscreen
// it keeps its 3:4 shape, as big as fits, and the sky fills the rest.
const scaleFor = (w, h, full) => (full ? Math.min(w / WIDTH, (h * 3) / 4 / WIDTH) : w / WIDTH);

function draw(ctx, w, h, s, tower, view, now) {
  const height = tower.score;
  // The sky darkens into space as the tower climbs
  const t = Math.min(1, height / 40);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, `hsl(${260 - t * 30} 60% ${30 - t * 22}%)`);
  sky.addColorStop(1, `hsl(${330 - t * 80} 70% ${55 - t * 35}%)`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  if (t > 0.2) {
    ctx.fillStyle = `rgb(255 255 255 / ${(t - 0.2) * 0.9})`;
    for (let i = 0; i < 50; i++) {
      const sx = (i * 71.3) % w;
      const sy = ((i * 43.7 + view.cam * s * 0.2) % h + h) % h;
      ctx.fillRect(sx, sy, i % 4 ? 1 : 2, i % 4 ? 1 : 2);
    }
  }

  // World y (up from the ground) to screen y
  const ground = h - 24;
  const sy = (worldY) => ground - (worldY - view.cam) * s;
  const bh = BLOCK_H * s;

  // The ground
  ctx.fillStyle = "rgb(10 5 25 / 0.6)";
  ctx.fillRect(0, sy(0), w, h);

  // The play area, centred
  ctx.save();
  ctx.translate((w - WIDTH * s) / 2, 0);

  tower.blocks.forEach((b, i) => {
    const top = sy((i + 1) * BLOCK_H);
    if (top > h || top + bh < -bh) return;
    const hue = hueFor(i);
    const flash = view.flash && view.flash.index === i ? Math.max(0, 1 - (now - view.flash.at) / 400) : 0;
    blockPath(ctx, b.x * s, top, b.w * s, bh - 1, 3);
    ctx.fillStyle = `hsl(${hue} 85% ${55 + flash * 25}%)`;
    ctx.fill();
    // A lighter top edge for a little depth
    ctx.fillStyle = `hsl(${hue} 90% ${75 + flash * 15}%)`;
    ctx.fillRect(b.x * s + 2, top, Math.max(0, b.w * s - 4), Math.max(2, bh * 0.18));
  });

  // Rings that spread out from a perfect drop
  for (const ring of view.rings) {
    const age = (now - ring.at) / 500;
    if (age > 1) continue;
    const top = sy((ring.index + 1) * BLOCK_H);
    ctx.strokeStyle = `rgb(255 255 255 / ${1 - age})`;
    ctx.lineWidth = 2;
    const grow = age * 10 * s;
    ctx.beginPath();
    ctx.roundRect(ring.x * s - grow, top - grow, ring.w * s + grow * 2, bh + grow * 2, 4);
    ctx.stroke();
  }

  // The sliding block
  if (tower.alive && view.phase !== "ready") {
    const m = tower.moving;
    const i = tower.blocks.length;
    const top = sy((i + 1) * BLOCK_H);
    blockPath(ctx, m.x * s, top, m.w * s, bh - 1, 3);
    ctx.fillStyle = `hsl(${hueFor(i)} 85% 55%)`;
    ctx.shadowColor = `hsl(${hueFor(i)} 100% 70%)`;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = `hsl(${hueFor(i)} 90% 75%)`;
    ctx.fillRect(m.x * s + 2, top, Math.max(0, m.w * s - 4), Math.max(2, bh * 0.18));
  }

  // Sliced-off pieces, tumbling away
  for (const p of view.pieces) {
    ctx.save();
    ctx.translate((p.x + p.w / 2) * s, sy(p.y) + bh / 2);
    ctx.rotate(p.spin);
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = `hsl(${p.hue} 85% 55%)`;
    ctx.fillRect((-p.w / 2) * s, -bh / 2, p.w * s, bh - 1);
    ctx.restore();
  }
  ctx.restore();
}

export default function StackTower({ onScore }) {
  const canvasRef = useRef(null);
  const boardRef = useRef(null);
  const towerRef = useRef(newTower());
  const view = useRef({ cam: 0, pieces: [], rings: [], flash: null, phase: "ready" });
  const [phase, setPhase] = useState("ready"); // ready | playing | paused | over
  const [hud, setHud] = useState({ score: 0, combo: 0 });
  const [cheer, setCheer] = useState(null); // { text, key }
  const [best, setBest] = useState(() => load("stack-best", 0));
  const [newBest, setNewBest] = useState(false);
  const endedAt = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  view.current.phase = phase;

  const start = () => {
    towerRef.current = newTower();
    view.current = { cam: 0, pieces: [], rings: [], flash: null, phase: "playing" };
    setHud({ score: 0, combo: 0 });
    setCheer(null);
    setNewBest(false);
    setPhase("playing");
  };

  const say = (text) => setCheer({ text, key: Math.random() });

  const dropBlock = () => {
    const tower = towerRef.current;
    const index = tower.blocks.length;
    const result = drop(tower);
    if (!result) return;
    const v = view.current;
    const now = performance.now();
    if (result.offcut) {
      v.pieces.push({
        ...result.offcut, y: (index + 1) * BLOCK_H, vy: 0, vx: result.kind === "miss" ? 0 : result.offcut.x > result.block?.x ? 12 : -12,
        spin: 0, vspin: (Math.random() - 0.5) * 4, hue: hueFor(index), life: 2,
      });
    }
    if (result.kind === "miss") {
      playSound("lose");
      if (navigator.vibrate) navigator.vibrate(120);
      endedAt.current = now;
      const score = tower.score;
      if (score > best) {
        setBest(score);
        save("stack-best", score);
        setNewBest(true);
        if (best > 0) {
          playSound("win");
          confetti();
        }
      }
      onScore?.(score);
      setPhase("over");
      return;
    }
    if (result.kind === "perfect") {
      playSound(result.grew ? "win" : "match");
      v.flash = { index, at: now };
      v.rings.push({ index, x: result.block.x, w: result.block.w, at: now });
      v.rings = v.rings.slice(-4);
      say(result.grew ? "Perfect! It grows" : tower.combo > 1 ? `Perfect ×${tower.combo}` : "Perfect!");
    } else {
      playSound("place");
    }
    setHud({ score: tower.score, combo: tower.combo });
  };

  useOneButton(boardRef, {
    onDown: () => {
      const p = phaseRef.current;
      if (p === "ready") start();
      else if (p === "playing") dropBlock();
      else if (p === "paused") setPhase("playing");
      else if (p === "over" && performance.now() - endedAt.current > RESTART_DELAY_MS) start();
    },
  });

  usePauseOnHide(() => setPhase((p) => (p === "playing" ? "paused" : p)));

  useFrameLoop((dt, now) => {
    const tower = towerRef.current;
    const v = view.current;
    if (phase === "playing") tick(tower, dt);
    // Keep the top of the tower a little below the middle of the screen
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    const s = scaleFor(w, h, !!canvas.closest(".frame.full"));
    const target = Math.max(0, (tower.blocks.length + 1) * BLOCK_H - (h / s) * 0.55);
    v.cam += (target - v.cam) * Math.min(1, dt * 5);
    for (const p of v.pieces) {
      p.vy -= 160 * dt;
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      p.spin += p.vspin * dt;
      p.life -= dt * 0.8;
    }
    v.pieces = v.pieces.filter((p) => p.life > 0);
    draw(ctx, w, h, s, tower, v, now);
  });

  return (
    <div className="st">
      <div className="game-row">
        <button
          className="btn small"
          onClick={() => setPhase((p) => (p === "playing" ? "paused" : "playing"))}
          disabled={phase !== "playing" && phase !== "paused"}
        >
          {phase === "paused" ? "Resume" : "Pause"}
        </button>
        <SoundToggle />
      </div>

      <div className="st-board" ref={boardRef}>
        <canvas ref={canvasRef} aria-label="Stack Tower" />
        <div className="st-score" aria-live="polite">
          <strong>{hud.score}</strong>
          <span>Best {Math.max(best, hud.score)}</span>
        </div>
        {cheer && phase === "playing" && (
          <p key={cheer.key} className="st-cheer">{cheer.text}</p>
        )}
        {phase !== "playing" && (
          <div className="st-overlay fs-grow">
            <p className={`banner${phase === "over" ? " lose" : ""}`}>
              {phase === "over" ? `${hud.score} high` : phase === "paused" ? "Paused" : "Stack Tower"}
            </p>
            {phase === "over" && newBest && hud.score > 0 && <p className="st-best">New best!</p>}
            <p className="st-keys">
              {phase === "paused"
                ? "Press or tap to carry on"
                : "Space, click or tap to drop the block. Whatever hangs over gets sliced off. Line it up perfectly to grow it back."}
            </p>
            <p className="st-cta">{phase === "over" ? "Press again to retry" : phase === "ready" ? "Press to start" : ""}</p>
          </div>
        )}
      </div>
    </div>
  );
}
