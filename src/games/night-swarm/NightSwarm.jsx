import { useEffect, useRef, useState } from "react";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { fitCanvas, useFrameLoop, usePauseOnHide } from "../../lib/gameLoop";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import ItemIcon from "./Icons.jsx";
import {
  BOSSES,
  ITEMS,
  MAX_LEVEL,
  PERK_IDS,
  PERKS,
  buyPerk,
  perkCost,
  recommend,
  reroll,
  runCoins,
  MAX_PASSIVES,
  MAX_WEAPONS,
  PASSIVES,
  PLAYER_R,
  RUN_LENGTH,
  WEAPONS,
  choose,
  formatClock,
  newRun,
  stats,
  update,
  weaponStats,
  xpFor,
} from "./logic";
import "./night-swarm.css";

const VIEW_UNITS = 230; // world units across the screen's shorter side
// In fullscreen the shorter side shows up to this many, so a big screen shows more of
// the field rather than only bigger monsters. Small screens stay at VIEW_UNITS.
const FULL_VIEW_UNITS = 320;
const FULL_PX_PER_UNIT = 2.6;
const STICK = 42; // pixels of drag for full speed
const RESTART_DELAY_MS = 800;
// The shortest gap between two of the same sound, so a big fight doesn't become noise
const SOUND_GAP = { hit: 70, kill: 60, gem: 45, hurt: 260, zap: 120, tick: 60 };

const KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

// A fixed scatter of grass, stones and flowers, the same each time a patch of ground comes into view
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawGround(ctx, run, hw, hh) {
  const { x, y } = run.player;
  ctx.fillStyle = "#121a24";
  ctx.fillRect(x - hw, y - hh, hw * 2, hh * 2);
  const C = 40;
  for (let cx = Math.floor((x - hw) / C) - 1; cx <= Math.floor((x + hw) / C) + 1; cx++) {
    for (let cy = Math.floor((y - hh) / C) - 1; cy <= Math.floor((y + hh) / C) + 1; cy++) {
      const r = hash(cx, cy);
      const px = cx * C + hash(cy, cx) * C;
      const py = cy * C + hash(cx + 7, cy) * C;
      if (r < 0.45) {
        ctx.strokeStyle = "#1f3a33";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px - 3, py);
        ctx.lineTo(px - 4, py - 5);
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - 7);
        ctx.moveTo(px + 3, py);
        ctx.lineTo(px + 4, py - 5);
        ctx.stroke();
      } else if (r < 0.6) {
        ctx.fillStyle = "#222b3a";
        ctx.beginPath();
        ctx.ellipse(px, py, 4 + r * 3, 2.5 + r * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (r < 0.66) {
        ctx.fillStyle = r < 0.63 ? "#8a6fd1" : "#d16f9a";
        for (let i = 0; i < 4; i++) ctx.fillRect(px + Math.cos(i * 1.6) * 2 - 0.8, py + Math.sin(i * 1.6) * 2 - 0.8, 1.6, 1.6);
      }
    }
  }
}

function drawEnemy(ctx, e, t) {
  const white = e.flash > 0;
  if (e.kind === "bat") {
    const flap = Math.sin(t * 18 + e.id) * 0.8;
    ctx.fillStyle = white ? "#fff" : "#4b2a73";
    ctx.beginPath();
    ctx.moveTo(e.x - 1, e.y);
    ctx.lineTo(e.x - 8, e.y - 3 - flap * 3);
    ctx.lineTo(e.x - 5, e.y + 2);
    ctx.moveTo(e.x + 1, e.y);
    ctx.lineTo(e.x + 8, e.y - 3 - flap * 3);
    ctx.lineTo(e.x + 5, e.y + 2);
    ctx.fill();
    ctx.fillStyle = white ? "#fff" : "#6b3fa0";
    ctx.beginPath();
    ctx.arc(e.x, e.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff4f6d";
    ctx.fillRect(e.x - 1.8, e.y - 1, 1.2, 1.2);
    ctx.fillRect(e.x + 0.6, e.y - 1, 1.2, 1.2);
  } else if (e.kind === "ghoul") {
    const bob = Math.sin(t * 6 + e.id) * 0.8;
    ctx.fillStyle = white ? "#fff" : "#4f7a55";
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + bob, 6.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = white ? "#fff" : "#3a5c40";
    ctx.fillRect(e.x - 6, e.y + 2 + bob, 12, 2);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(e.x - 3, e.y - 3 + bob, 2, 2);
    ctx.fillRect(e.x + 1, e.y - 3 + bob, 2, 2);
  } else if (e.kind === "wisp") {
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = white ? "#fff" : "#7fdcff";
    ctx.beginPath();
    ctx.arc(e.x, e.y, 5.5, Math.PI, 0);
    const w = Math.sin(t * 10 + e.id) * 1.5;
    ctx.lineTo(e.x + 5.5, e.y + 6);
    ctx.lineTo(e.x + 2.5, e.y + 4 + w);
    ctx.lineTo(e.x, e.y + 7);
    ctx.lineTo(e.x - 2.5, e.y + 4 - w);
    ctx.lineTo(e.x - 5.5, e.y + 6);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#123";
    ctx.fillRect(e.x - 2.5, e.y - 1.5, 1.6, 2.2);
    ctx.fillRect(e.x + 0.9, e.y - 1.5, 1.6, 2.2);
  } else if (e.kind === "boss") {
    // A tall cloaked figure with a crown and burning eyes
    const sway = Math.sin(t * 3 + e.id) * 1.5;
    ctx.fillStyle = "rgb(0 0 0 / 0.35)";
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 19, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // It's hit all the time, so its flash is a soft lightening rather than pure white
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y - 22);
    ctx.quadraticCurveTo(e.x + 22, e.y - 10, e.x + 18 + sway, e.y + 18);
    ctx.lineTo(e.x + 8, e.y + 13);
    ctx.lineTo(e.x, e.y + 19);
    ctx.lineTo(e.x - 8, e.y + 13);
    ctx.lineTo(e.x - 18 + sway, e.y + 18);
    ctx.quadraticCurveTo(e.x - 22, e.y - 10, e.x, e.y - 22);
    ctx.fill();
    if (white) {
      ctx.fillStyle = "rgb(255 255 255 / 0.25)";
      ctx.fill();
    }
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.moveTo(e.x - 9, e.y - 18);
    ctx.lineTo(e.x - 9, e.y - 28);
    ctx.lineTo(e.x - 4, e.y - 22);
    ctx.lineTo(e.x, e.y - 30);
    ctx.lineTo(e.x + 4, e.y - 22);
    ctx.lineTo(e.x + 9, e.y - 28);
    ctx.lineTo(e.x + 9, e.y - 18);
    ctx.fill();
    ctx.fillStyle = "#ff3b3b";
    ctx.fillRect(e.x - 7, e.y - 9, 4, 3);
    ctx.fillRect(e.x + 3, e.y - 9, 4, 3);
  } else {
    ctx.fillStyle = white ? "#fff" : "#7a2f4f";
    ctx.beginPath();
    ctx.moveTo(e.x - 9, e.y - 6);
    ctx.lineTo(e.x - 12, e.y - 15);
    ctx.lineTo(e.x - 4, e.y - 10);
    ctx.moveTo(e.x + 9, e.y - 6);
    ctx.lineTo(e.x + 12, e.y - 15);
    ctx.lineTo(e.x + 4, e.y - 10);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e.x, e.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff9b3d";
    ctx.fillRect(e.x - 5, e.y - 3, 3, 3);
    ctx.fillRect(e.x + 2, e.y - 3, 3, 3);
    if (e.hp < e.maxHp) {
      ctx.fillStyle = "rgb(0 0 0 / 0.6)";
      ctx.fillRect(e.x - 10, e.y + 15, 20, 2.5);
      ctx.fillStyle = "#ff4f6d";
      ctx.fillRect(e.x - 10, e.y + 15, 20 * Math.max(0, e.hp / e.maxHp), 2.5);
    }
  }
}

function star(ctx, x, y, r, a) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? r * 0.4 : r;
    const ang = a + (i * Math.PI) / 4;
    ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function drawChest(ctx, x, y, k = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(-8, -5, 16, 11);
  ctx.fillStyle = "#a8743a";
  ctx.fillRect(-8, -9, 16, 5);
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(-8, -4, 16, 1.5);
  ctx.fillRect(-1.5, -5, 3, 4);
  ctx.restore();
}

// Lodestone (a horseshoe magnet), Flare (a burning star) and Hourglass
function drawItem(ctx, kind, x, y, t, k = 1, glow = true) {
  const color = ITEMS[kind].color;
  ctx.save();
  ctx.translate(x, y + (glow ? Math.sin(t * 3 + x) * 1.2 : 0));
  ctx.scale(k, k);
  if (glow) {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
    g.addColorStop(0, color + "88");
    g.addColorStop(1, color + "00");
    ctx.fillStyle = g;
    ctx.fillRect(-18, -18, 36, 36);
  }
  if (kind === "magnet") {
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, -1, 5, Math.PI, 0, false);
    ctx.lineTo(5, 5);
    ctx.moveTo(-5, -1);
    ctx.lineTo(-5, 5);
    ctx.stroke();
    ctx.fillStyle = "#e8e8f0";
    ctx.fillRect(-7, 4, 4, 3);
    ctx.fillRect(3, 4, 4, 3);
  } else if (kind === "flare") {
    ctx.rotate(t * 2);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 3 : 8;
      const a = (i / 16) * Math.PI * 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.fill();
    ctx.fillStyle = "#fff8d0";
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = "#c9a36b";
    ctx.fillRect(-6, -8, 12, 2.5);
    ctx.fillRect(-6, 5.5, 12, 2.5);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-4.5, -5.5);
    ctx.lineTo(4.5, -5.5);
    ctx.lineTo(0.8, 0);
    ctx.lineTo(4.5, 5.5);
    ctx.lineTo(-4.5, 5.5);
    ctx.lineTo(-0.8, 0);
    ctx.fill();
  }
  ctx.restore();
}

// Half the field the windowed board shows, by the same rule as its shape in the CSS.
// The fight runs on this in fullscreen, so a bigger screen isn't a different game.
function windowedView() {
  const tall = window.matchMedia("(max-width: 600px)").matches; // 4:5, otherwise 16:10
  const half = VIEW_UNITS / 2;
  return tall ? { hw: half, hh: half * 1.25 } : { hw: half * 1.6, hh: half };
}

// Pixels per world unit
function scaleFor(w, h, full) {
  const side = Math.min(w, h);
  return side / (full ? Math.min(FULL_VIEW_UNITS, Math.max(VIEW_UNITS, side / FULL_PX_PER_UNIT)) : VIEW_UNITS);
}

// `top` is how much of the canvas the score row covers, in pixels (0 in a window)
function draw(ctx, w, h, scale, run, stick, now, top = 0) {
  const hw = w / 2 / scale;
  const hh = h / 2 / scale;
  const t = now / 1000;
  const p = run.player;
  const s = stats(run);
  const inView = (x, y, m = 16) => Math.abs(x - p.x) < hw + m && Math.abs(y - p.y) < hh + m;

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-p.x, -p.y);
  drawGround(ctx, run, hw, hh);

  // Halo under everything that walks
  if (run.weapons.halo) {
    const hs = weaponStats("halo", run.weapons.halo);
    const pulse = 1 + Math.max(0, (run.cooldowns.halo ?? 0) / (hs.tick * s.haste) - 0.7) * 0.15;
    const g = ctx.createRadialGradient(p.x, p.y, hs.r * 0.3, p.x, p.y, hs.r * pulse);
    g.addColorStop(0, "rgb(201 184 255 / 0)");
    g.addColorStop(0.8, "rgb(201 184 255 / 0.16)");
    g.addColorStop(1, "rgb(201 184 255 / 0.35)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, hs.r * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gems and hearts
  for (const g of run.gems) {
    if (!inView(g.x, g.y)) continue;
    ctx.fillStyle = g.v >= 8 ? "#ff6fb5" : g.v >= 3 ? "#4dff9e" : "#3df2ff";
    const r = g.v >= 8 ? 3.6 : g.v >= 3 ? 3 : 2.4;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y - r);
    ctx.lineTo(g.x + r * 0.7, g.y);
    ctx.lineTo(g.x, g.y + r);
    ctx.lineTo(g.x - r * 0.7, g.y);
    ctx.fill();
  }
  for (const hp of run.hearts) {
    const b = 1 + Math.sin(t * 5) * 0.12;
    ctx.fillStyle = "#ff4f6d";
    ctx.beginPath();
    ctx.moveTo(hp.x, hp.y + 4 * b);
    ctx.bezierCurveTo(hp.x - 6 * b, hp.y - 1 * b, hp.x - 3 * b, hp.y - 5 * b, hp.x, hp.y - 2 * b);
    ctx.bezierCurveTo(hp.x + 3 * b, hp.y - 5 * b, hp.x + 6 * b, hp.y - 1 * b, hp.x, hp.y + 4 * b);
    ctx.fill();
  }

  for (const c of run.coinDrops) {
    if (!inView(c.x, c.y)) continue;
    const squash = 0.35 + 0.65 * Math.abs(Math.cos(t * 4 + c.x));
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, (c.v > 1 ? 3.6 : 2.8) * squash, c.v > 1 ? 3.6 : 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const c of run.chests) {
    const glow = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, 26);
    glow.addColorStop(0, "rgb(255 210 63 / 0.5)");
    glow.addColorStop(1, "rgb(255 210 63 / 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(c.x - 26, c.y - 26, 52, 52);
    drawChest(ctx, c.x, c.y);
  }

  for (const it of run.items) if (inView(it.x, it.y, 30)) drawItem(ctx, it.kind, it.x, it.y, t, 0.75);

  for (const e of run.enemies) if (inView(e.x, e.y)) drawEnemy(ctx, e, t);

  // The player: a hooded lamplighter, lamp held the way they face
  const hurt = p.hurt > 0;
  ctx.fillStyle = "rgb(0 0 0 / 0.35)";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R, PLAYER_R, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hurt ? "#ff8095" : "#3b4f9a";
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - PLAYER_R - 3);
  ctx.quadraticCurveTo(p.x + PLAYER_R + 1, p.y - 2, p.x + PLAYER_R, p.y + PLAYER_R);
  ctx.lineTo(p.x - PLAYER_R, p.y + PLAYER_R);
  ctx.quadraticCurveTo(p.x - PLAYER_R - 1, p.y - 2, p.x, p.y - PLAYER_R - 3);
  ctx.fill();
  ctx.fillStyle = "#f3d9b1";
  ctx.beginPath();
  ctx.arc(p.x + p.fx * 1.5, p.y - 2 + p.fy * 1, 2.6, 0, Math.PI * 2);
  ctx.fill();
  const lx = p.x + p.fx * 8;
  const ly = p.y + 1 + p.fy * 6;
  ctx.globalCompositeOperation = "lighter";
  const lamp = ctx.createRadialGradient(lx, ly, 0, lx, ly, 14);
  lamp.addColorStop(0, "rgb(255 210 63 / 0.55)");
  lamp.addColorStop(1, "rgb(255 210 63 / 0)");
  ctx.fillStyle = lamp;
  ctx.fillRect(lx - 14, ly - 14, 28, 28);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath();
  ctx.arc(lx, ly, 2, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting stars
  if (run.weapons.orbit) {
    const os = weaponStats("orbit", run.weapons.orbit);
    ctx.fillStyle = "#ffe066";
    for (let i = 0; i < os.count; i++) {
      const a = run.orbitAngle + (i / os.count) * Math.PI * 2;
      star(ctx, p.x + Math.cos(a) * os.r, p.y + Math.sin(a) * os.r, 5, t * 6);
    }
  }

  // Shots glow, so they are drawn added on top
  ctx.globalCompositeOperation = "lighter";
  for (const b of run.shots) {
    if (!inView(b.x, b.y)) continue;
    if (b.kind === "bolt") {
      ctx.fillStyle = run.weapons.bolt > MAX_LEVEL ? "rgb(120 255 160 / 0.4)" : "rgb(255 210 63 / 0.35)";
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff6c9";
      ctx.beginPath();
      ctx.arc(b.x, b.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const len = Math.hypot(b.vx, b.vy);
      ctx.strokeStyle = "#a8e8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - (b.vx / len) * 7, b.y - (b.vy / len) * 7);
      ctx.stroke();
    }
  }
  for (const st of run.strikes) {
    ctx.strokeStyle = `rgb(160 230 255 / ${Math.min(1, st.life * 5)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    st.points.forEach((pt, i) => {
      if (!i) return ctx.moveTo(pt.x, pt.y);
      const prev = st.points[i - 1];
      // A jag halfway along each jump
      const mx = (prev.x + pt.x) / 2 + Math.sin(i * 12.9 + st.points[0].x) * 6;
      const my = (prev.y + pt.y) / 2 + Math.cos(i * 7.3 + st.points[0].y) * 6;
      ctx.lineTo(mx, my);
      ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";

  // Damage numbers
  ctx.font = "bold 7px Sono, system-ui, sans-serif";
  ctx.textAlign = "center";
  for (const n of run.numbers) {
    ctx.fillStyle = `rgb(255 255 255 / ${Math.min(1, n.life * 2.5)})`;
    ctx.fillText(n.v, n.x, n.y);
  }

  // Health under the player
  ctx.fillStyle = "rgb(0 0 0 / 0.6)";
  ctx.fillRect(p.x - 10, p.y + PLAYER_R + 4, 20, 3);
  ctx.fillStyle = p.hp / s.maxHp > 0.3 ? "#4dff9e" : "#ff4f6d";
  ctx.fillRect(p.x - 10, p.y + PLAYER_R + 4, 20 * (p.hp / s.maxHp), 3);
  ctx.restore();

  // Night closes in at the edges of the lamplight
  const dark = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55);
  dark.addColorStop(0, "rgb(5 4 16 / 0)");
  dark.addColorStop(1, "rgb(5 4 16 / 0.7)");
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, w, h);

  // XP bar along the top
  const need = xpFor(run.level + run.pendingLevels);
  ctx.fillStyle = "rgb(0 0 0 / 0.55)";
  ctx.fillRect(0, 0, w, 7);
  ctx.fillStyle = "#3df2ff";
  ctx.fillRect(0, 0, w * Math.min(1, run.xp / need), 7);

  // The boss's health along the top, under the XP bar
  if (run.boss) {
    const bw = Math.min(w - 24, 420);
    const bx = (w - bw) / 2;
    ctx.fillStyle = "rgb(0 0 0 / 0.6)";
    const by = Math.max(16, top + 6);
    ctx.fillRect(bx, by, bw, 10);
    ctx.fillStyle = "#ff4f6d";
    ctx.fillRect(bx, by, bw * Math.max(0, run.boss.hp / run.boss.maxHp), 10);
    ctx.font = "700 12px Sono, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff";
    ctx.fillText(run.boss.name, w / 2, by + 26);
  }
  // The swarm frozen by an Hourglass, and a Flare's white flash
  if (run.frozen > 0) {
    ctx.fillStyle = `rgb(122 215 255 / ${0.16 * Math.min(1, run.frozen)})`;
    ctx.fillRect(0, 0, w, h);
  }
  if (run.flash > 0) {
    ctx.fillStyle = `rgb(255 244 200 / ${run.flash * 1.4})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Arrows at the edge of the screen toward chests and drops out of view,
  // each with a small picture of what is waiting there
  const targets = [...run.chests.map((c) => ({ ...c, kind: "chest" })), ...run.items];
  for (const it of targets) {
    const dx = (it.x - p.x) * scale;
    const dy = (it.y - p.y) * scale;
    if (Math.abs(dx) < w / 2 - 10 && Math.abs(dy) < h / 2 - 10) continue;
    const a = Math.atan2(dy, dx);
    const roomY = h / 2 - 34 - (dy < 0 ? top : 0); // upward, stay clear of the score row
    const k = Math.min((w / 2 - 34) / Math.abs(Math.cos(a) || 1e-6), roomY / Math.abs(Math.sin(a) || 1e-6));
    const ax = w / 2 + Math.cos(a) * k;
    const ay = h / 2 + Math.sin(a) * k;
    const bob = 1 + Math.sin(t * 6) * 0.08;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.fillStyle = "rgb(10 8 24 / 0.75)";
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.scale(bob, bob);
    if (it.kind === "chest") drawChest(ctx, 0, 1, 0.8);
    else drawItem(ctx, it.kind, 0, 0, t, 1.1, false);
    ctx.restore();
    ctx.rotate(a);
    ctx.fillStyle = it.kind === "chest" ? "#ffd23f" : ITEMS[it.kind].color;
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(17, -6);
    ctx.lineTo(17, 6);
    ctx.fill();
    ctx.restore();
  }

  if (run.notice) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, run.notice.life * 2);
    ctx.font = "700 20px Bungee, Sono, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgb(10 8 24 / 0.8)";
    const y = h * 0.3 - (1.6 - run.notice.life) * 12;
    ctx.strokeText(run.notice.text, w / 2, y);
    ctx.fillStyle = run.notice.color;
    ctx.fillText(run.notice.text, w / 2, y);
    ctx.restore();
  }

  // The touch stick
  if (stick.active) {
    ctx.strokeStyle = "rgb(255 255 255 / 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stick.ox, stick.oy, STICK, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgb(255 255 255 / 0.4)";
    ctx.beginPath();
    ctx.arc(stick.ox + stick.x * STICK, stick.oy + stick.y * STICK, 14, 0, Math.PI * 2);
    ctx.fill();
  }
}

const loadoutOf = (run) => ({ weapons: { ...run.weapons }, passives: { ...run.passives } });

function Loadout({ loadout }) {
  const slot = (kind, id, level) => (
    <li
      key={kind + id}
      className={level > MAX_LEVEL ? "evolved" : undefined}
      title={level > MAX_LEVEL ? `${WEAPONS[id].evolve.name} (evolved)` : `${(kind === "w" ? WEAPONS : PASSIVES)[id].name}, level ${level}`}
    >
      <ItemIcon id={id} size={22} />
      <span className="ns-pips" aria-hidden="true">
        {Array.from({ length: MAX_LEVEL }, (_, i) => <i key={i} className={i < level ? "on" : undefined} />)}
      </span>
    </li>
  );
  const fill = (entries, max, kind) => [...entries.map(([id, l]) => slot(kind, id, l)), ...Array.from({ length: max - entries.length }, (_, i) => <li key={kind + "e" + i} className="empty" />)];
  return (
    <div className="ns-loadout" aria-label="Your build">
      <ul aria-label="Weapons">{fill(Object.entries(loadout.weapons), MAX_WEAPONS, "w")}</ul>
      <ul aria-label="Passives">{fill(Object.entries(loadout.passives), MAX_PASSIVES, "p")}</ul>
    </div>
  );
}

function offerInfo(offer) {
  if (offer.kind === "heal") return { name: "Second Wind", text: "Heal 40 health", tag: "" };
  if (offer.kind === "evolve") {
    const ev = WEAPONS[offer.id].evolve;
    return { name: ev.name, text: ev.text, tag: "Evolution" };
  }
  if (offer.kind === "weapon") {
    const w = WEAPONS[offer.id];
    return { name: w.name, text: w.levels[offer.level - 1].text, tag: offer.level === 1 ? "New weapon" : `Level ${offer.level}` };
  }
  const p = PASSIVES[offer.id];
  return { name: p.name, text: p.about, tag: offer.level === 1 ? "New" : `Level ${offer.level}` };
}

export default function NightSwarm({ onScore }) {
  const canvasRef = useRef(null);
  const boardRef = useRef(null);
  const topRef = useRef(null); // Pause and the scores: over the field in fullscreen
  const loadoutRef = useRef(null);
  const firstCard = useRef(null);
  const [shopOpen, setShopOpen] = useState(false); // the lamplighter's shop, over the field
  const [bank, setBank] = useState(() => ({ coins: 0, perks: {}, ...load("swarm-bank", {}) }));
  const bankRef = useRef(bank);
  bankRef.current = bank;
  const runRef = useRef(null);
  if (!runRef.current) runRef.current = newRun({ perks: bank.perks });
  const keys = useRef(new Set());
  const stick = useRef({ active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 });
  const lastSound = useRef({});
  const endedAt = useRef(0);
  const [phase, setPhase] = useState("ready"); // ready | playing | paused | over
  const [offers, setOffers] = useState(null);
  const [hud, setHud] = useState({ time: 0, level: 1, kills: 0, coins: 0, rerolls: 0 });
  const [loadout, setLoadout] = useState(() => loadoutOf(runRef.current));
  const [best, setBest] = useState(() => load("swarm-best", 0));
  const [result, setResult] = useState(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const sound = (name) => {
    const now = performance.now();
    if (now - (lastSound.current[name] ?? 0) < (SOUND_GAP[name] ?? 0)) return;
    lastSound.current[name] = now;
    playSound(name);
  };

  const start = () => {
    runRef.current = newRun({ perks: bankRef.current.perks });
    keys.current.clear();
    setShopOpen(false);
    setOffers(null);
    setHud({ time: 0, level: 1, kills: 0, coins: 0, rerolls: runRef.current.rerolls });
    setLoadout(loadoutOf(runRef.current));
    setResult(null);
    setPhase("playing");
  };

  const finish = (run) => {
    const seconds = Math.floor(run.time);
    endedAt.current = performance.now();
    const record = seconds > best;
    if (record) {
      setBest(seconds);
      save("swarm-best", seconds);
    }
    if (run.over === "dawn") {
      playSound("win");
      confetti();
    } else {
      playSound("lose");
      if (navigator.vibrate) navigator.vibrate(150);
    }
    const coins = runCoins(run);
    const nextBank = { ...bankRef.current, coins: bankRef.current.coins + coins };
    setBank(nextBank);
    save("swarm-bank", nextBank);
    setResult({ dawn: run.over === "dawn", seconds, level: run.level, kills: run.kills, record: record && best > 0, coins });
    onScore?.(seconds);
    setPhase("over");
  };

  const pick = (i) => {
    const run = runRef.current;
    if (!choose(run, i)) return;
    playSound("pop");
    setOffers(run.offers);
    setLoadout(loadoutOf(run));
    setHud((h) => ({ ...h, level: run.level }));
  };

  const doReroll = () => {
    const run = runRef.current;
    if (!reroll(run)) return;
    playSound("flip");
    setOffers(run.offers);
    setHud((h) => ({ ...h, rerolls: run.rerolls }));
  };

  const buy = (id) => {
    const next = structuredClone(bankRef.current);
    if (!buyPerk(next, id)) return;
    setBank(next);
    save("swarm-bank", next);
    playSound("match");
    // The waiting run should start with the new perk
    if (phaseRef.current !== "playing" && phaseRef.current !== "paused") runRef.current = newRun({ perks: next.perks });
  };

  // Keyboard: move, pause, and number keys for level-up choices
  useEffect(() => {
    const down = (e) => {
      if (e.target.closest?.("input,textarea,select")) return;
      const p = phaseRef.current;
      const run = runRef.current;
      if (KEYS[e.code]) {
        keys.current.add(e.code);
        if (p === "playing" || p === "ready") e.preventDefault();
        if (p === "ready") start();
        return;
      }
      if (run.offers && p === "playing" && /^Digit[1-3]$/.test(e.code)) {
        pick(Number(e.code.slice(5)) - 1);
        e.preventDefault();
      } else if (run.offers && p === "playing" && e.code === "KeyR") {
        if (reroll(run)) {
          playSound("flip");
          setOffers(run.offers);
          setHud((h) => ({ ...h, rerolls: run.rerolls }));
        }
      } else if (e.code === "Escape" || e.code === "KeyP") {
        if (p === "playing" && !run.offers) setPhase("paused");
        else if (p === "paused") setPhase("playing");
      } else if ((e.code === "Enter" || e.code === "Space") && !e.target.closest?.("button,a")) {
        e.preventDefault();
        if (p === "ready" || (p === "over" && performance.now() - endedAt.current > RESTART_DELAY_MS)) start();
        else if (p === "paused") setPhase("playing");
      }
    };
    const up = (e) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // Touch and mouse: press anywhere on the field and drag to steer
  const onPointerDown = (e) => {
    if (e.button > 0 || e.target.closest("button")) return;
    const p = phaseRef.current;
    if (p === "ready") start();
    else if (p === "paused") setPhase("playing");
    else if (p === "over") {
      if (performance.now() - endedAt.current > RESTART_DELAY_MS) start();
      return;
    }
    if (runRef.current.offers) return;
    const rect = canvasRef.current.getBoundingClientRect();
    stick.current = { active: true, id: e.pointerId, ox: e.clientX - rect.left, oy: e.clientY - rect.top, x: 0, y: 0 };
    boardRef.current.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const s = stick.current;
    if (!s.active || e.pointerId !== s.id) return;
    const rect = canvasRef.current.getBoundingClientRect();
    let dx = (e.clientX - rect.left - s.ox) / STICK;
    let dy = (e.clientY - rect.top - s.oy) / STICK;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      // Drag past the rim and the stick follows the finger
      s.ox += (dx / len) * (len - 1) * STICK;
      s.oy += (dy / len) * (len - 1) * STICK;
      dx /= len;
      dy /= len;
    }
    s.x = dx;
    s.y = dy;
  };
  const onPointerUp = (e) => {
    if (e.pointerId === stick.current.id) stick.current = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
  };

  usePauseOnHide(() => {
    keys.current.clear();
    stick.current.active = false;
    setPhase((p) => (p === "playing" ? "paused" : p));
  });

  useFrameLoop((dt, now) => {
    const run = runRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    const full = !!canvas.closest(".frame.full");
    const scale = scaleFor(w, h, full);
    const shown = { hw: w / 2 / scale, hh: h / 2 / scale };
    run.view = full ? windowedView() : shown;
    run.sight = full ? shown : null;
    // In fullscreen the menus keep clear of the score row and the loadout
    const top = full ? topRef.current.offsetHeight : 0;
    boardRef.current.style.setProperty("--ns-top", `${top}px`);
    boardRef.current.style.setProperty("--ns-bottom", `${full ? loadoutRef.current.offsetHeight : 0}px`);

    if (phase === "playing" && !run.offers) {
      let mx = 0;
      let my = 0;
      for (const k of keys.current) {
        mx += KEYS[k][0];
        my += KEYS[k][1];
      }
      if (stick.current.active) {
        mx += stick.current.x;
        my += stick.current.y;
      }
      const events = update(run, dt, { x: mx, y: my });
      for (const e of new Set(events)) {
        if (e === "level") {
          sound("level");
          stick.current.active = false;
          setOffers(run.offers);
        } else if (e === "heal" || e === "revive") sound("match");
        else if (e === "ring") sound("draw");
        else if (e === "boss") {
          sound("lose");
          if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
        } else if (e === "bossdown") sound("win");
        else if (e === "chest") sound("level");
        else if (e === "coin") sound("tick");
        else if (e === "magnet") sound("gem");
        else if (e === "flare") {
          sound("zap");
          if (navigator.vibrate) navigator.vibrate(80);
        } else if (e === "hourglass") sound("flip");
        else if (e !== "dead" && e !== "dawn" && e !== "shoot") sound(e);
      }
      const secs = Math.floor(run.time);
      setHud((h) =>
        h.time === secs && h.kills === run.kills && h.level === run.level && h.coins === run.coins
          ? h
          : { time: secs, level: run.level, kills: run.kills, coins: run.coins, rerolls: run.rerolls },
      );
      if (run.over && !run.reported) {
        run.reported = true;
        finish(run);
      }
    }
    draw(ctx, w, h, scale, run, stick.current, phase === "playing" && !run.offers ? now : 0, top);
  });

  // Put focus on the first card so keyboard and screen-reader players land on the choice
  useEffect(() => {
    if (offers) firstCard.current?.focus({ preventScroll: true });
  }, [offers]);

  const left = RUN_LENGTH - hud.time;

  return (
    <div className={`ns${offers ? " choosing" : ""}`}>
      <div className="fs-side ns-top" ref={topRef}>
      <div className="game-row">
        <button
          className="btn small"
          onClick={() => setPhase((p) => (p === "playing" ? "paused" : "playing"))}
          disabled={(phase !== "playing" && phase !== "paused") || !!offers}
        >
          {phase === "paused" ? "Resume" : "Pause"}
        </button>
        <SoundToggle />
      </div>

      <div className="ns-hud">
        <div title="Time until dawn"><span>Dawn in</span>{formatClock(left)}</div>
        <div><span>Level</span>{hud.level}</div>
        <div><span>Kills</span>{hud.kills}</div>
        <div className="ns-coins"><span>Coins</span>{phase === "playing" || phase === "paused" ? hud.coins : bank.coins}</div>
        <div><span>Best</span>{formatClock(best)}</div>
      </div>
      </div>

      <div className="ns-board" ref={boardRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <canvas ref={canvasRef} aria-label="Night Swarm" />

        {offers && phase === "playing" && (
          <div className="ns-overlay ns-levelup" role="dialog" aria-label="Level up: choose one">
            <p className="banner">Level up!</p>
            <div className="ns-cards">
              {(() => {
                const tip = recommend(runRef.current, offers);
                return offers.map((o, i) => {
                const info = offerInfo(o);
                const best = tip?.index === i && offers.length > 1;
                return (
                  <button
                    key={o.kind + o.id}
                    ref={i === 0 ? firstCard : undefined}
                    className={`ns-card${o.kind === "evolve" ? " evolve" : ""}${best ? " best" : ""}`}
                    onClick={() => pick(i)}
                  >
                    <kbd aria-hidden="true">{i + 1}</kbd>
                    <ItemIcon id={o.id} size={36} />
                    <strong>{info.name}</strong>
                    {info.tag && <em>{info.tag}</em>}
                    <span>{info.text}</span>
                    {best && (
                      <small className="ns-tip">
                        <b>★ Recommended</b> {tip.why}
                      </small>
                    )}
                  </button>
                );
              });
              })()}
            </div>
            {hud.rerolls > 0 && (
              <button className="btn small ns-reroll" onClick={doReroll}>
                Reroll ({hud.rerolls} left)
              </button>
            )}
          </div>
        )}

        {phase !== "playing" && shopOpen && phase !== "paused" && (
          <div className="ns-overlay ns-shop-over fs-grow">
    <section className="ns-shop" aria-label="The lamplighter's shop">
      <h3>
        The lamplighter's shop <span>{bank.coins} coins</span>
      </h3>
      <p className="ns-shop-note">
        Upgrades here last for every run. Max a weapon and own its partner passive to evolve it in a run.
      </p>
      <ul>
        {PERK_IDS.map((id) => {
          const level = bank.perks[id] ?? 0;
          const maxed = level >= PERKS[id].max;
          const cost = perkCost(id, level);
          return (
            <li key={id}>
              <div>
                <strong>{PERKS[id].name}</strong>
                <span>{PERKS[id].about}</span>
                <span className="ns-perk-pips" aria-label={`Level ${level} of ${PERKS[id].max}`}>
                  {Array.from({ length: PERKS[id].max }, (_, i) => (
                    <i key={i} className={i < level ? "on" : undefined} />
                  ))}
                </span>
              </div>
              <button className="btn small" disabled={maxed || bank.coins < cost} onClick={() => buy(id)}>
                {maxed ? "Maxed" : `${cost} coins`}
              </button>
            </li>
          );
        })}
      </ul>
      <details className="ns-evolutions">
        <summary>Evolutions</summary>
        <ul>
          {Object.entries(WEAPONS).map(([id, w]) => (
            <li key={id}>
              <ItemIcon id={id} size={20} /> {w.name} + {PASSIVES[w.evolve.with].name} → <strong>{w.evolve.name}</strong>
            </li>
          ))}
        </ul>
      </details>
    </section>
            <button className="btn" onClick={() => setShopOpen(false)}>
              Done
            </button>
          </div>
        )}
        {phase !== "playing" && !(shopOpen && phase !== "paused") && (
          <div className="ns-overlay fs-grow">
            {phase === "over" && result ? (
              <>
                <p className={`banner${result.dawn ? "" : " lose"}`}>{result.dawn ? "Dawn! You made it" : "The swarm got you"}</p>
                <p className="ns-sub">
                  {result.dawn ? "You survived the whole night" : `Survived ${formatClock(result.seconds)}`} · level {result.level} · {result.kills} kills
                </p>
                {result.record && <p className="ns-best">New best!</p>}
                <p className="ns-earned">+{result.coins} coins earned</p>
                <div className="game-row">
                  <button className="btn" onClick={start}>Play again</button>
                  <button className="btn" onClick={() => setShopOpen(true)}>Shop · {bank.coins} coins</button>
                </div>
              </>
            ) : phase === "paused" ? (
              <>
                <p className="banner">Paused</p>
                <p className="ns-keys">Press P, Esc or tap to carry on</p>
              </>
            ) : (
              <>
                <p className="banner">Night Swarm</p>
                <p className="ns-keys">
                  Move with WASD or the arrows, or drag anywhere on the field. Your weapons fire on their own.
                  Survive until dawn: {RUN_LENGTH / 60} minutes. Bosses come at{" "}
                  {BOSSES.map((b) => formatClock(b.t)).join(", ")}.
                </p>
                <div className="game-row">
                  <button className="btn" onClick={start}>Start</button>
                  <button className="btn" onClick={() => setShopOpen(true)}>Shop · {bank.coins} coins</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="fs-side ns-bottom" ref={loadoutRef}>
        <Loadout loadout={loadout} />
      </div>
    </div>
  );
}
