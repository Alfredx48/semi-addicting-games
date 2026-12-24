import BrickVolley from "./BrickVolley";
import { Activity, useEffect, useRef, useState } from "react";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { isMuted, playSound, toggleMuted } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import { advanceRun, aim, chooseUpgrade, createRun, HEIGHT, launch, LEVELS, MODES, POWERUPS, pulse, SECTORS, SHIPS, UPGRADES, WIDTH } from "./engine";
import { createNeonMusic } from "./music";
import "./ricochet.css";

// Ported from the portfolio. The engine is unchanged; this is the screen around it.

const TIMED_POWERS = ["wide", "slow", "laser", "fire", "magnet"];
const snapshot = (run) => ({
  phase: run.phase, sector: run.sector, mode: run.mode, stage: run.stage, stageTotal: run.stageTotal, score: run.score, lives: run.lives,
  combo: run.combo, maxCombo: run.maxCombo, bricks: run.bricks.filter((b) => b.hp > 0).length,
  totalBricks: run.bricks.length, balls: run.balls.length, held: run.balls.some((b) => b.held),
  shield: run.shield, powersCaught: run.powersCaught, ship: run.ship,
  energy: Math.floor(run.energy), pulses: run.pulses, bossesDefeated: run.bossesDefeated,
  bossHp: run.boss?.hp || 0, bossMax: run.boss?.maxHp || 1, bossName: run.boss?.name || "",
  bossCharging: run.boss?.phase === "charging", upgrades: { ...run.upgrades }, offers: [...run.offers],
  ...Object.fromEntries(TIMED_POWERS.map((kind) => [kind, Math.ceil(run[kind] || 0)])),
});
const safeNumber = (value, maximum = Number.MAX_SAFE_INTEGER) => (Number.isFinite(value) ? Math.min(maximum, Math.max(0, Math.floor(value))) : 0);
const formatScore = (score) => score.toLocaleString();
const recordKey = (mode) => (mode === "bossrush" ? "ricochet-bossrush-best" : "ricochet-best");
const readBest = (mode) => {
  const raw = load(recordKey(mode), {});
  return { score: safeNumber(raw?.score), sector: safeNumber(raw?.sector, SECTORS), combo: safeNumber(raw?.combo), stage: safeNumber(raw?.stage, MODES[mode].route.length) };
};
const LEFT_KEYS = ["ArrowLeft", "a", "A"];
const RIGHT_KEYS = ["ArrowRight", "d", "D"];

function roundedRect(ctx, x, y, width, height, radius = 4) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function PilotArt({ ship }) {
  return (
    <svg viewBox="0 0 160 84" className="nr-pilot-art" aria-hidden="true" style={{ color: SHIPS[ship].color }}>
      <ellipse cx="80" cy="66" rx="56" ry="8" fill="currentColor" opacity="0.07" />
      <path d="M74 56 L80 80 L86 56" fill="currentColor" opacity="0.3" />
      {ship === "courier" && (
        <>
          <path d="M80 7 L96 35 L135 61 L128 70 L96 59 L80 67 L64 59 L32 70 L25 61 L64 35 Z" fill="#152a3a" stroke="currentColor" strokeWidth="1.5" />
          <path d="M80 7 L89 42 L80 57 L71 42 Z" fill="currentColor" opacity="0.6" />
          <path d="M36 60 L63 47 M124 60 L97 47" stroke="currentColor" strokeWidth="3" />
        </>
      )}
      {ship === "bulwark" && (
        <>
          <path d="M80 12 L99 29 L121 31 L138 54 L136 69 L102 66 L92 58 L68 58 L58 66 L24 69 L22 54 L39 31 L61 29 Z" fill="#20273b" stroke="currentColor" strokeWidth="1.5" />
          <path d="M70 30 L90 30 L95 46 L80 57 L65 46 Z" fill="currentColor" opacity="0.6" />
          <path d="M35 40 L41 58 L58 56 M125 40 L119 58 L102 56" fill="none" stroke="currentColor" strokeWidth="4" />
        </>
      )}
      {ship === "interceptor" && (
        <>
          <path d="M80 3 L90 32 L112 21 L105 44 L130 68 L97 61 L80 68 L63 61 L30 68 L55 44 L48 21 L70 32 Z" fill="#302034" stroke="currentColor" strokeWidth="1.5" />
          <path d="M80 9 L86 43 L80 56 L74 43 Z" fill="currentColor" opacity="0.75" />
          <path d="M46 62 L63 51 M114 62 L97 51" stroke="currentColor" strokeWidth="2.5" />
        </>
      )}
      <path d="M78 28 L82 28 L85 40 L80 44 L75 40 Z" fill="#eaffff" opacity="0.9" />
    </svg>
  );
}

// Everything the canvas needs that isn't in the run itself
function paintBackdrop(fx, sector, scale) {
  fx.backdrop ??= document.createElement("canvas");
  const backdrop = fx.backdrop;
  backdrop.width = Math.round(WIDTH * scale);
  backdrop.height = Math.round(HEIGHT * scale);
  const bg = backdrop.getContext("2d");
  if (!bg) return;
  bg.scale(scale, scale);
  const color = LEVELS[sector - 1].color;
  bg.fillStyle = "#060a18";
  bg.fillRect(0, 0, WIDTH, HEIGHT);
  const nebula = bg.createRadialGradient(WIDTH * 0.76, HEIGHT * 0.17, 4, WIDTH * 0.76, HEIGHT * 0.17, WIDTH * 0.65);
  nebula.addColorStop(0, `${color}24`);
  nebula.addColorStop(0.45, "#33367d20");
  nebula.addColorStop(1, "#060a1800");
  bg.fillStyle = nebula;
  bg.fillRect(0, 0, WIDTH, HEIGHT);
  const aurora = bg.createRadialGradient(100, 260, 5, 100, 260, 330);
  aurora.addColorStop(0, "#623db41c");
  aurora.addColorStop(1, "#060a1800");
  bg.fillStyle = aurora;
  bg.fillRect(0, 0, WIDTH, HEIGHT);
  for (let i = 0; i < 88; i++) {
    bg.globalAlpha = i % 4 === 0 ? 0.55 : 0.2;
    bg.fillStyle = i % 5 === 0 ? color : "#d9e9ff";
    const size = i % 11 === 0 ? 2 : 1;
    bg.fillRect((i * 137 + 41) % WIDTH, (i * 83 + 22) % HEIGHT, size, size);
  }
  bg.globalAlpha = 1;
  bg.strokeStyle = "#38546a22";
  bg.lineWidth = 1;
  for (let i = -5; i <= 5; i++) {
    bg.beginPath();
    bg.moveTo(WIDTH / 2 + i * 23, 282);
    bg.lineTo(WIDTH / 2 + i * 142, HEIGHT);
    bg.stroke();
  }
  for (let i = 1; i <= 8; i++) {
    const y = 282 + i * i * 3.6;
    bg.beginPath();
    bg.moveTo(0, y);
    bg.lineTo(WIDTH, y);
    bg.stroke();
  }
  bg.strokeStyle = `${color}55`;
  bg.beginPath();
  bg.moveTo(8, 62);
  bg.lineTo(8, HEIGHT - 60);
  bg.moveTo(WIDTH - 8, 62);
  bg.lineTo(WIDTH - 8, HEIGHT - 60);
  bg.stroke();
  bg.fillStyle = "#e4efff04";
  bg.font = "900 160px system-ui";
  bg.textAlign = "center";
  bg.fillText(String(sector).padStart(2, "0"), WIDTH / 2, 405);
  fx.backdropSector = sector;
  fx.backdropScale = scale;
}

function draw(canvas, run, fx, { lively, paused, easyView }) {
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  // A fixed size does for a window; in fullscreen the pixels match the screen, to stay sharp
  const full = canvas.clientWidth && canvas.closest(".frame.full");
  const pw = Math.round(full ? canvas.clientWidth * dpr : WIDTH * dpr);
  const ph = Math.round(full ? canvas.clientHeight * dpr : HEIGHT * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  ctx.setTransform(pw / WIDTH, 0, 0, ph / HEIGHT, 0, 0);
  const scaleX = canvas.clientWidth / WIDTH || 1;
  const scaleY = canvas.clientHeight / HEIGHT || 1;
  // Keep labels readable and balls round when the arena is squashed on a small screen
  const drawText = (text, x, y) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, scaleX / scaleY);
    ctx.font = ctx.font.replace(/([\d.]+)px/, (_, size) => `${Math.max(Number(size), 11 / scaleX)}px`);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  const backdropScale = full ? Math.max(1, pw / WIDTH) : 1;
  if (fx.backdropSector !== run.sector || fx.backdropScale !== backdropScale) paintBackdrop(fx, run.sector, backdropScale);
  ctx.fillStyle = "#060a18";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.save();
  if (lively && fx.shake > 0 && !paused) ctx.translate(Math.sin(run.time * 92) * fx.shake * 13, Math.cos(run.time * 77) * fx.shake * 9);
  if (fx.backdrop) ctx.drawImage(fx.backdrop, 0, 0, WIDTH, HEIGHT);
  if (lively) {
    ctx.fillStyle = "#cedfff";
    ctx.globalAlpha = 0.3;
    for (let i = 0; i < 22; i++) ctx.fillRect((i * 137 + 47 + run.time * (3 + (i % 3))) % WIDTH, (i * 89 + 54 + run.time * (1 + (i % 2))) % HEIGHT, 1, 1);
    ctx.globalAlpha = 1;
  }
  ctx.shadowBlur = 0;
  ctx.font = "600 11px system-ui";
  ctx.fillStyle = "#b0c4df";
  ctx.textAlign = "left";
  drawText(`${String(run.sector).padStart(2, "0")}  /  ${LEVELS[run.sector - 1].name.toUpperCase()}`, 30, 32);
  ctx.textAlign = "right";
  drawText(`${run.bricks.filter((b) => b.hp > 0).length} SIGNALS LEFT`, WIDTH - 30, 32);
  ctx.strokeStyle = "#8298c02e";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(30, 46);
  ctx.lineTo(WIDTH - 30, 46);
  ctx.stroke();

  for (const b of run.bricks) {
    if (b.hp <= 0) continue;
    const blast = b.kind === "blast";
    const color = blast ? "#ffb365" : b.color;
    ctx.shadowBlur = !lively ? 0 : blast ? 13 : 7;
    ctx.shadowColor = color;
    const surface = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    surface.addColorStop(0, `${color}ed`);
    surface.addColorStop(1, `${color}85`);
    ctx.fillStyle = surface;
    roundedRect(ctx, b.x, b.y, b.w, b.h, 4);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `${color}dd`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#ffffff4a";
    roundedRect(ctx, b.x + 4, b.y + 3, b.w - 8, 2, 1);
    ctx.fill();
    if (b.maxHp > 1) {
      ctx.strokeStyle = "#09112288";
      roundedRect(ctx, b.x + 5, b.y + 6, b.w - 10, b.h - 11, 2);
      ctx.stroke();
      for (let i = 0; i < b.hp; i++) {
        ctx.fillStyle = "#071326ad";
        ctx.fillRect(b.x + b.w / 2 - b.hp * 3 + i * 6, b.y + b.h / 2, 3, 3);
      }
    }
    if (blast) {
      ctx.fillStyle = "#381b09";
      ctx.font = "800 13px system-ui";
      ctx.textAlign = "center";
      drawText("✦", b.x + b.w / 2, b.y + b.h / 2 + 4);
    }
  }
  if (lively)
    for (const p of run.particles) {
      ctx.globalAlpha = Math.max(0, p.life / (p.maxLife || 0.45));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size || 3, p.size || 3);
    }
  ctx.globalAlpha = 1;

  for (const bumper of run.bumpers) {
    ctx.save();
    ctx.translate(bumper.x, bumper.y);
    ctx.fillStyle = "#10192d";
    ctx.strokeStyle = bumper.color;
    ctx.lineWidth = 2;
    ctx.shadowBlur = lively ? 12 : 0;
    ctx.shadowColor = bumper.color;
    ctx.beginPath();
    ctx.arc(0, 0, bumper.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `${bumper.color}88`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, bumper.radius - 6, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + (lively ? run.time * 0.7 : 0);
      ctx.fillStyle = bumper.color;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (bumper.radius - 3), Math.sin(a) * (bumper.radius - 3), 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#dce7ff";
    ctx.font = "700 16px system-ui";
    ctx.textAlign = "center";
    drawText("+", 0, 5);
    ctx.restore();
  }

  const boss = run.boss;
  if (boss?.hp > 0) {
    const color = boss.color || "#ff7eae";
    const charging = boss.phase === "charging";
    const centerX = boss.x + boss.w / 2;
    const centerY = boss.y + boss.h / 2;
    if (charging) {
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = "#ffb481";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(centerX, boss.y + boss.h);
      ctx.lineTo(boss.targetX || run.paddle.x, HEIGHT - 42);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(centerX, centerY, boss.h / 2 + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (boss.telegraph || 0));
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.shadowBlur = lively ? 14 : 0;
    ctx.shadowColor = color;
    ctx.fillStyle = boss.flash > 0 && lively ? "#eaffff" : "#25243c";
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-boss.w / 2, -8);
    ctx.lineTo(-boss.w * 0.35, -boss.h / 2);
    ctx.lineTo(-boss.w * 0.16, -12);
    ctx.lineTo(0, -boss.h / 2);
    ctx.lineTo(boss.w * 0.16, -12);
    ctx.lineTo(boss.w * 0.35, -boss.h / 2);
    ctx.lineTo(boss.w / 2, -8);
    ctx.lineTo(boss.w * 0.44, boss.h / 2);
    ctx.lineTo(boss.w * 0.2, 10);
    ctx.lineTo(0, boss.h / 2);
    ctx.lineTo(-boss.w * 0.2, 10);
    ctx.lineTo(-boss.w * 0.44, boss.h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    for (const direction of [-1, 1]) {
      ctx.strokeStyle = `${color}aa`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(direction * boss.w * 0.2, -1);
      ctx.lineTo(direction * boss.w * 0.38, 5);
      ctx.lineTo(direction * boss.w * 0.43, -5);
      ctx.stroke();
      ctx.fillStyle = charging ? "#ffd7ad" : color;
      roundedRect(ctx, direction * boss.w * 0.28 - 4, 11, 8, 10, 2);
      ctx.fill();
    }
    ctx.fillStyle = charging ? "#ffb481" : color;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(15, 0);
    ctx.lineTo(0, 12);
    ctx.lineTo(-15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f3f9ff";
    roundedRect(ctx, -7, -2, 14, 4, 2);
    ctx.fill();
    ctx.restore();
  }
  for (const shot of run.enemyShots) {
    const radius = (shot.radius || 6) + 2;
    ctx.fillStyle = shot.color || "#ff789d";
    ctx.strokeStyle = "#ffd5de";
    ctx.lineWidth = 1;
    ctx.shadowBlur = lively ? 9 : 0;
    ctx.shadowColor = shot.color || "#ff789d";
    ctx.beginPath();
    ctx.moveTo(shot.x, shot.y - radius);
    ctx.lineTo(shot.x + radius, shot.y);
    ctx.lineTo(shot.x, shot.y + radius);
    ctx.lineTo(shot.x - radius, shot.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  if (lively)
    for (const wave of run.shockwaves) {
      ctx.globalAlpha = Math.max(0, wave.life / wave.maxLife) * 0.8;
      ctx.strokeStyle = "#b1fff0";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha *= 0.3;
      ctx.lineWidth = 10;
      ctx.stroke();
    }
  ctx.globalAlpha = 1;
  for (const drop of run.drops) {
    const power = POWERUPS[drop.kind];
    if (!power) continue;
    ctx.save();
    ctx.translate(drop.x, drop.y);
    ctx.shadowBlur = !lively ? 0 : 13;
    ctx.shadowColor = power.color;
    ctx.fillStyle = "#101a30";
    ctx.strokeStyle = power.color;
    ctx.lineWidth = 2;
    roundedRect(ctx, -14, -14, 28, 28, 8);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = power.color;
    ctx.font = "800 15px system-ui";
    ctx.textAlign = "center";
    drawText(power.glyph, 0, 5);
    ctx.restore();
  }
  if (run.shield > 0) {
    ctx.strokeStyle = POWERUPS.shield.color;
    ctx.lineWidth = 3;
    ctx.shadowBlur = !lively ? 0 : 12;
    ctx.shadowColor = POWERUPS.shield.color;
    ctx.beginPath();
    ctx.moveTo(10, HEIGHT - 15);
    ctx.lineTo(WIDTH - 10, HEIGHT - 15);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = `${POWERUPS.shield.color}12`;
    ctx.fillRect(10, HEIGHT - 14, WIDTH - 20, 14);
  }
  const paddleColor = run.fire > 0 ? POWERUPS.fire.color : run.magnet > 0 ? POWERUPS.magnet.color : run.wide > 0 ? POWERUPS.wide.color : SHIPS[run.ship].color;
  const paddleX = run.paddle.x - run.paddle.width / 2;
  const paddleY = HEIGHT - 42;
  ctx.shadowBlur = !lively ? 0 : 16;
  ctx.shadowColor = paddleColor;
  ctx.fillStyle = paddleColor;
  roundedRect(ctx, paddleX, paddleY, run.paddle.width, 12, 6);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff99";
  roundedRect(ctx, paddleX + 9, paddleY + 2, run.paddle.width - 18, 3, 2);
  ctx.fill();
  ctx.fillStyle = "#06132799";
  roundedRect(ctx, run.paddle.x - 17, paddleY + 6, 34, 3, 1);
  ctx.fill();
  if (run.laser > 0) {
    ctx.fillStyle = POWERUPS.laser.color;
    for (const x of [paddleX + 5, paddleX + run.paddle.width - 9]) {
      roundedRect(ctx, x, paddleY - 7, 4, 15, 2);
      ctx.fill();
    }
  }
  for (const bolt of run.lasers) {
    ctx.shadowBlur = !lively ? 0 : 10;
    ctx.shadowColor = POWERUPS.laser.color;
    ctx.fillStyle = POWERUPS.laser.color;
    roundedRect(ctx, bolt.x - (bolt.w || 4) / 2, bolt.y, bolt.w || 4, bolt.h || 16, 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  for (const ball of run.balls) {
    const color = easyView ? "#ffffff" : run.fire > 0 ? POWERUPS.fire.color : "#eaffff";
    if (lively && ball.trail?.length && !ball.held) {
      ball.trail.forEach((point, i) => {
        ctx.globalAlpha = ((i + 1) / ball.trail.length) * 0.25;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 2 + (i / ball.trail.length) * 4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    ctx.shadowBlur = !lively ? 0 : 14;
    ctx.shadowColor = color;
    ctx.fillStyle = color;
    const radius = Math.max(easyView ? 12 : 8, (easyView ? 9 : 6) / scaleX);
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y, radius, (radius * scaleX) / scaleY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (easyView) {
      ctx.strokeStyle = "#050915";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (run.combo >= 2) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#d5fbba";
    ctx.font = "800 19px system-ui";
    drawText(`×${Math.min(8, run.combo)} CHAIN`, WIDTH / 2, HEIGHT - 76);
  }
  if (fx.callout && lively) {
    ctx.globalAlpha = Math.min(1, fx.callout.life / 0.35);
    ctx.textAlign = "center";
    ctx.fillStyle = fx.callout.color;
    ctx.font = "800 21px system-ui";
    drawText(fx.callout.text, WIDTH / 2, HEIGHT - 132 - (1 - fx.callout.life / fx.callout.maxLife) * 18);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export default function NeonRicochet({ onScore }) {
  const [volley, setVolley] = useState(() => load("ricochet-volley", false) === true);
  function switchGame(next) {
    save("ricochet-volley", next);
    setVolley(next);
  }
  return <>
    <Activity mode={volley ? "hidden" : "visible"}>
      <PaddleGame onScore={onScore} openVolley={() => switchGame(true)} />
    </Activity>
    <Activity mode={volley ? "visible" : "hidden"}>
      <BrickVolley onScore={onScore} back={() => switchGame(false)} />
    </Activity>
  </>;
}

function PaddleGame({ onScore, openVolley }) {
  const [selectedShip, setSelectedShip] = useState(() => {
    const saved = load("ricochet-ship", "courier");
    return typeof saved === "string" && Object.hasOwn(SHIPS, saved) ? saved : "courier";
  });
  const [selectedMode, setSelectedMode] = useState(() => {
    const saved = load("ricochet-mode", "campaign");
    return typeof saved === "string" && Object.hasOwn(MODES, saved) ? saved : "campaign";
  });
  const runRef = useRef(null);
  if (!runRef.current) runRef.current = createRun({ ship: selectedShip, mode: selectedMode });
  const canvasRef = useRef(null);
  const sectorButton = useRef(null);
  const draftButton = useRef(null);
  const fx = useRef({ shake: 0, callout: null, previousCombo: 0, backdrop: null, backdropSector: 0 });
  const keys = useRef({ left: false, right: false });
  const flags = useRef({ saved: false, hudKey: "", last: 0, visible: true, reduced: false });
  const music = useRef(null);
  const [hud, setHud] = useState(() => snapshot(runRef.current));
  const [paused, setPaused] = useState(false);
  const [effectsOn, setEffectsOn] = useState(() => load("ricochet-effects", true) !== false);
  const [motionReduced, setMotionReduced] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [easyView, setEasyView] = useState(() => load("ricochet-easy-view", false) === true);
  const [best, setBest] = useState(() => readBest(selectedMode));
  const [hangarOpen, setHangarOpen] = useState(false); // fullscreen only
  const [announcement, setAnnouncement] = useState(`${SECTORS} sectors. Three bosses. Choose a ship, build your loadout, and restore the signal.`);

  // The loop and event handlers read the latest of these without restarting
  const live = useRef({});
  live.current = { paused, effectsOn, easyView, musicOn, best, hud, selectedShip, selectedMode, onScore };

  const run = () => runRef.current;
  const level = LEVELS[hud.sector - 1];
  const route = MODES[hud.mode].route;
  const activePowers = TIMED_POWERS.filter((kind) => hud[kind] > 0);
  const terminal = ["won", "over"].includes(hud.phase);
  const drafting = hud.phase === "upgrade";
  const perkCount = Object.values(hud.upgrades).reduce((total, count) => total + count, 0);
  const activePerks = Object.entries(hud.upgrades).filter(([, count]) => count > 0);
  const pulseReady = hud.energy >= 100 && hud.phase === "playing" && !paused;
  const lively = () => live.current.effectsOn && !flags.current.reduced;
  const status = paused
    ? "Paused"
    : hud.phase === "upgrade"
      ? "Choose an upgrade"
      : hud.phase === "ready"
        ? "Ready to launch"
        : hud.phase === "playing"
          ? "Signal active"
          : hud.phase === "won"
            ? `${MODES[hud.mode].name} complete`
            : "Run complete";

  const saveRecord = () => {
    const r = run();
    const b = live.current.best;
    const record = {
      score: Math.max(b.score, safeNumber(r.score)),
      sector: Math.max(b.sector, safeNumber(r.sector, SECTORS)),
      combo: Math.max(b.combo, safeNumber(r.maxCombo)),
      stage: Math.max(b.stage || 0, safeNumber(r.stage, r.stageTotal)),
      version: 3,
      totalSectors: r.stageTotal,
      mode: r.mode,
    };
    setBest(record);
    live.current.best = record;
    save(recordKey(r.mode), record);
    if (r.score > 0) live.current.onScore?.(r.score);
  };

  const publish = () => {
    const r = run();
    const next = snapshot(r);
    const key = JSON.stringify(next);
    const newDraft = r.phase === "upgrade" && live.current.hud.phase !== "upgrade";
    if (key !== flags.current.hudKey) {
      flags.current.hudKey = key;
      setHud(next);
      live.current.hud = next;
    }
    if (newDraft) {
      keys.current = { left: false, right: false };
      setAnnouncement("Upgrade uplink ready. Choose one of three permanent perks. The arena is frozen.");
    }
    if (!flags.current.saved && ["won", "over"].includes(r.phase)) {
      flags.current.saved = true;
      saveRecord();
      setAnnouncement(
        r.phase === "won"
          ? `${MODES[r.mode].name} complete. ${formatScore(r.score)} points. ${r.bossesDefeated} bosses defeated. The crown is yours.`
          : `Run complete. ${formatScore(r.score)} points, sector ${r.sector}, ${r.powersCaught} power-ups caught.`,
      );
    }
  };

  const redraw = () => draw(canvasRef.current, run(), fx.current, { lively: lively(), paused: live.current.paused, easyView: live.current.easyView });

  const pause = () => {
    const r = run();
    if (!["ready", "playing"].includes(r.phase)) return;
    music.current?.update({ playing: false, sector: r.sector, boss: false });
    setPaused(true);
    live.current.paused = true;
    keys.current = { left: false, right: false };
    setAnnouncement("Paused. Your sector, power timers, and score are frozen.");
  };
  const resume = () => {
    if (live.current.musicOn) music.current?.resume();
    setPaused(false);
    live.current.paused = false;
    flags.current.last = 0;
    setAnnouncement("Signal restored. Keep the rally alive.");
  };
  const togglePause = () => {
    const phase = run().phase;
    if (["won", "over", "upgrade"].includes(phase)) return;
    if (live.current.paused) resume();
    else pause();
    canvasRef.current?.focus({ preventScroll: true });
  };
  const activate = () => {
    const r = run();
    if (["won", "over", "upgrade"].includes(r.phase)) return;
    if (live.current.musicOn) music.current?.resume();
    if (live.current.paused) resume();
    else if (r.phase === "ready" || r.balls.some((b) => b.held)) {
      launch(r);
      playSound("place");
      setAnnouncement("Aim with the paddle edges. Catch falling power-ups.");
    } else if (r.phase === "playing") pause();
    publish();
    canvasRef.current?.focus({ preventScroll: true });
  };

  const resetRun = (focus = true, ship = live.current.selectedShip, mode = live.current.selectedMode) => {
    if (run().score > 0) saveRecord();
    runRef.current = createRun({ ship, mode });
    flags.current.saved = false;
    const b = readBest(mode);
    setBest(b);
    live.current.best = b;
    fx.current.shake = fx.current.previousCombo = 0;
    fx.current.callout = null;
    setPaused(false);
    live.current.paused = false;
    flags.current.last = 0;
    keys.current = { left: false, right: false };
    setAnnouncement(`${SHIPS[ship].name} ready. Line up the paddle, then launch.`);
    publish();
    redraw();
    if (focus) canvasRef.current?.focus({ preventScroll: true });
  };

  const handleEvents = (events) => {
    const r = run();
    const f = fx.current;
    if (events.includes("hit")) playSound("pop");
    if (events.includes("power")) {
      playSound("match");
      setAnnouncement(r.lastPower && POWERUPS[r.lastPower] ? `${POWERUPS[r.lastPower].name} caught. ${POWERUPS[r.lastPower].description}` : "Power-up caught.");
    }
    if (events.includes("shield")) {
      playSound("match");
      setAnnouncement("Safety Net absorbed the danger. Keep the rally alive.");
    }
    if (events.includes("caught")) setAnnouncement("Magnetic Grip caught the ball. Move to aim, then press Space or Release ball.");
    if (events.includes("pulse")) {
      f.shake = 0.12;
      playSound("match");
      setAnnouncement("Nova Pulse unleashed. Enemy shots erased; the signal is breaking open.");
    }
    if (events.includes("boss-hit")) f.shake = Math.max(f.shake, 0.06);
    if (events.includes("boss-defeated")) {
      f.shake = 0.14;
      f.callout = { text: "GUARDIAN OFFLINE", color: "#ffb7d0", life: 1.3, maxLife: 1.3 };
      playSound("win");
      setAnnouncement("Guardian defeated. Clear any remaining signals to move on.");
    }
    if (events.includes("hazard")) {
      f.shake = 0.1;
      playSound("miss");
      setAnnouncement("Hostile fire hit your ship. Watch the guardian's targeting beam.");
    }
    if (events.includes("bump")) playSound("pop");
    if (r.combo >= 8 && f.previousCombo < 8) f.callout = { text: "CHAIN REACTION ×8", color: "#d5fbba", life: 1, maxLife: 1 };
    else if (r.combo >= 4 && f.previousCombo < 4) f.callout = { text: "FLOW STATE ×4", color: "#b1fff0", life: 0.8, maxLife: 0.8 };
    f.previousCombo = r.combo;
    if (events.includes("lost") && !events.includes("hazard")) {
      playSound("miss");
      setAnnouncement("One life down. Line up your next launch.");
    }
    if (events.includes("sector")) {
      playSound("match");
      setAnnouncement(`${MODES[r.mode].name}, stage ${r.stage}: ${LEVELS[r.sector - 1].name}. ${LEVELS[r.sector - 1].subtitle}`);
    }
    if (events.includes("won")) {
      playSound("win");
      if (lively()) confetti();
    }
    if (events.includes("over")) playSound("lose");
  };

  const firePulse = () => {
    const r = run();
    if (r.phase !== "playing" || live.current.paused) return;
    const eventIndex = r.events.length;
    if (!pulse(r)) {
      setAnnouncement(`Nova charge ${Math.floor(r.energy)}%. Keep breaking signals to fill the reactor.`);
      return;
    }
    handleEvents(r.events.slice(eventIndex));
    publish();
    redraw();
    canvasRef.current?.focus({ preventScroll: true });
  };
  const pickUpgrade = (id) => {
    const r = run();
    if (!chooseUpgrade(r, id)) return;
    playSound("match");
    setAnnouncement(`${UPGRADES[id].name} installed for this run. Sector ${r.sector} ready.`);
    publish();
    redraw();
    flags.current.last = 0;
  };
  const isFresh = () => {
    const r = run();
    return r.phase === "ready" && r.stage === 1 && r.time === 0 && r.score === 0;
  };
  const selectShip = (ship) => {
    setSelectedShip(ship);
    live.current.selectedShip = ship;
    save("ricochet-ship", ship);
    const fresh = isFresh();
    if (fresh) resetRun(false, ship);
    setAnnouncement(`${SHIPS[ship].name} selected${fresh ? ". Ready for launch." : " for your next run."}`);
  };
  const selectMode = (mode) => {
    setSelectedMode(mode);
    live.current.selectedMode = mode;
    save("ricochet-mode", mode);
    const fresh = isFresh();
    if (fresh) resetRun(false, live.current.selectedShip, mode);
    setAnnouncement(`${MODES[mode].name} selected${fresh ? ". Ready for launch." : " for your next run."}`);
  };
  const toggleEffects = () => {
    const next = !effectsOn;
    setEffectsOn(next);
    live.current.effectsOn = next;
    save("ricochet-effects", next);
    fx.current.shake = 0;
    fx.current.callout = null;
    redraw();
  };
  const toggleMusic = () => {
    const next = !musicOn;
    if (next && isMuted()) toggleMuted();
    if (!music.current || music.current.setEnabled(next) === false) {
      setAnnouncement("Synth music is unavailable in this browser.");
      return;
    }
    setMusicOn(next);
  };
  const toggleEasyView = () => {
    const next = !easyView;
    setEasyView(next);
    live.current.easyView = next;
    save("ricochet-easy-view", next);
    redraw();
  };
  const pointer = (event) => {
    const r = run();
    if (live.current.paused || !["ready", "playing"].includes(r.phase)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    aim(r, ((event.clientX - rect.left) / rect.width) * WIDTH);
  };

  // The game loop, and everything that pauses it
  useEffect(() => {
    music.current = createNeonMusic();
    const canvas = canvasRef.current;
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    flags.current.reduced = !!media?.matches;
    setMotionReduced(flags.current.reduced);
    const motion = () => {
      flags.current.reduced = media.matches;
      setMotionReduced(media.matches);
    };
    media?.addEventListener?.("change", motion);
    const stopKeys = () => (keys.current = { left: false, right: false });
    const resize = () => {
      stopKeys();
      if (run().phase === "playing") pause();
    };
    const hidden = () => document.hidden && run().phase === "playing" && pause();
    const blur = () => (run().phase === "playing" ? pause() : stopKeys());
    const release = (event) => {
      if (LEFT_KEYS.includes(event.key)) keys.current.left = false;
      if (RIGHT_KEYS.includes(event.key)) keys.current.right = false;
    };
    const leaving = () => run().score > 0 && saveRecord();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("blur", blur);
    window.addEventListener("keyup", release);
    window.addEventListener("pagehide", leaving);
    const observer = typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
          flags.current.visible = entries[0].isIntersecting;
          if (!flags.current.visible && run().phase === "playing") pause();
        })
      : null;
    observer?.observe(canvas);
    let frame;
    const tick = (time) => {
      const f = flags.current;
      const dt = f.last ? (time - f.last) / 1000 : 0;
      f.last = time;
      const r = run();
      if (!live.current.paused && f.visible && !document.hidden) {
        fx.current.shake = Math.max(0, fx.current.shake - Math.min(dt, 0.05));
        if (fx.current.callout) {
          fx.current.callout.life -= Math.min(dt, 0.05);
          if (fx.current.callout.life <= 0) fx.current.callout = null;
        }
        const events = advanceRun(r, dt, Number(keys.current.right) - Number(keys.current.left));
        handleEvents(events);
        publish();
      }
      music.current?.update({ playing: r.phase === "playing" && !live.current.paused && f.visible && !document.hidden, sector: r.sector, boss: !!r.boss && r.boss.hp > 0 });
      redraw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      leaving();
      music.current?.dispose();
      observer?.disconnect();
      media?.removeEventListener?.("change", motion);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("blur", blur);
      window.removeEventListener("keyup", release);
      window.removeEventListener("pagehide", leaving);
    };
  }, []);

  // Move focus to what the player needs next, once it is on screen: the draft cards, the
  // launch button after a draft, or the new-run button when a run ends
  const previousPhase = useRef(hud.phase);
  useEffect(() => {
    const was = previousPhase.current;
    previousPhase.current = hud.phase;
    if (hud.phase === "upgrade") draftButton.current?.focus({ preventScroll: true });
    else if (["won", "over"].includes(hud.phase) || (hud.phase === "ready" && was === "upgrade")) sectorButton.current?.focus({ preventScroll: true });
  }, [hud.phase]);

  const onKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const phase = run().phase;
    if ([...LEFT_KEYS, ...RIGHT_KEYS].includes(event.key)) {
      event.preventDefault();
      if (live.current.paused || ["upgrade", "won", "over"].includes(phase)) return;
      if (LEFT_KEYS.includes(event.key)) keys.current.left = true;
      else keys.current.right = true;
    } else if (event.code === "Space" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat) activate();
    } else if (event.key.toLowerCase() === "p") {
      event.preventDefault();
      if (!event.repeat) togglePause();
    } else if (event.key.toLowerCase() === "e") {
      event.preventDefault();
      if (!event.repeat) firePulse();
    }
  };
  const control = (event, side) => {
    if (live.current.paused || !["ready", "playing"].includes(run().phase)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    keys.current[side] = true;
  };
  const stop = (side) => () => (keys.current[side] = false);

  const openHangar = () => {
    if (run().phase === "playing") pause();
    setHangarOpen(true);
  };

  const stageDone = (i) => i + 1 < hud.stage || hud.phase === "won";
  const stageNow = (i) => i + 1 === hud.stage && hud.phase !== "won";

  return (
    <div className="ricochet" style={{ "--nr-accent": level.color, "--nr-ship": SHIPS[hud.ship].color }}>
      <div className="nr-console fs-stack">
        <div className="fs-side nr-status-side">
        <div className="nr-topbar">
          <span className={`nr-status${hud.phase === "playing" && !paused ? " is-active" : ""}`}>
            <i aria-hidden="true" />
            {status}
          </span>
          <button className="btn nv-switch" onClick={() => { if (!isFresh()) pause(); openVolley(); }}>Brick Volley · 15 levels ↗</button>
          <span className="nr-topbar-ship">{SHIPS[hud.ship].name} · {MODES[hud.mode].name}</span>
        </div>
        <dl className="nr-hud">
          <div className="nr-score"><dt>Score</dt><dd>{formatScore(hud.score)}</dd></div>
          <div>
            <dt>Chain</dt>
            <dd className={hud.combo >= 2 ? "nr-hot" : undefined}>×{Math.min(8, Math.max(1, hud.combo))}<small>best ×{Math.min(8, Math.max(1, hud.maxCombo))}</small></dd>
          </div>
          <div>
            <dt>Lives</dt>
            <dd>{hud.lives}<span className="nr-lives" aria-hidden="true"> {Array.from({ length: hud.lives }, (_, i) => <i key={i} />)}</span></dd>
          </div>
          <div><dt>{hud.mode === "bossrush" ? "Rush best" : "Personal best"}</dt><dd>{formatScore(best.score)}</dd></div>
        </dl>
        <div className="nr-stage">
          <div>
            <span className="nr-sector-number">{String(hud.sector).padStart(2, "0")}</span>
            <div>
              <strong>{level.name}</strong>
              <span>{MODES[hud.mode].name} · stage {hud.stage}/{hud.stageTotal}</span>
            </div>
          </div>
          <span className="nr-brick-count">{hud.totalBricks - hud.bricks}<span> / {hud.totalBricks} cleared</span></span>
        </div>
        <div
          className="nr-progress"
          style={{ gridTemplateColumns: `repeat(${hud.stageTotal}, 1fr)` }}
          role="img"
          aria-label={`${MODES[hud.mode].name}: ${hud.phase === "won" ? hud.stageTotal : hud.stage - 1} of ${hud.stageTotal} stages cleared.`}
        >
          {route.map((_, i) => <span key={i} className={stageDone(i) ? "is-cleared" : stageNow(i) ? "is-current" : undefined} />)}
        </div>
        {hud.bossHp > 0 && (
          <div className={`nr-boss-strip${hud.bossCharging ? " is-charging" : ""}`}>
            <span><b>GUARDIAN</b> {hud.bossName}</span>
            <div className="nr-boss-health" role="progressbar" aria-label={`${hud.bossName} remaining health`} aria-valuenow={hud.bossHp} aria-valuemin="0" aria-valuemax={hud.bossMax}>
              <i style={{ width: `${(hud.bossHp / hud.bossMax) * 100}%` }} />
            </div>
            <strong>{hud.bossCharging ? "VOLLEY INCOMING" : `${hud.bossHp}/${hud.bossMax} HP`}</strong>
          </div>
        )}
        </div>

        <div className="fs-fit">
        <div className={`nr-arena${drafting ? " is-drafting" : ""}`}>
          <canvas
            ref={canvasRef}
            tabIndex={drafting ? -1 : 0}
            aria-label={`Neon Ricochet arena. ${MODES[hud.mode].name}, stage ${hud.stage}, ${hud.bricks} bricks left, ${hud.lives} lives. Nova charge ${hud.energy} percent. Focus here to play with the keyboard: arrows or A and D steer, Space launches, P pauses, E fires the Nova Pulse.`}
            onKeyDown={onKeyDown}
            onBlur={() => (keys.current = { left: false, right: false })}
            onPointerMove={pointer}
            onPointerDown={(event) => {
              if (drafting) return;
              if (event.pointerType === "touch") event.currentTarget.setPointerCapture?.(event.pointerId);
              pointer(event);
              canvasRef.current.focus({ preventScroll: true });
            }}
          />
          {(paused || ["ready", "over", "won"].includes(hud.phase)) && (
            <div className="nr-overlay fs-grow">
              <div className="nr-overlay-card">
                <p className="nr-kicker">
                  {paused
                    ? "TRANSMISSION ON HOLD"
                    : hud.phase === "won"
                      ? "TRANSMISSION RESTORED"
                      : hud.phase === "over"
                        ? "SIGNAL LOST"
                        : `${MODES[hud.mode].name.toUpperCase()} · STAGE ${String(hud.stage).padStart(2, "0")} / ${hud.stageTotal}`}
                </p>
                <h2>{paused ? "Take a breath." : hud.phase === "won" ? "The crown is yours." : hud.phase === "over" ? "Chase a new high." : level.name}</h2>
                <p>
                  {paused
                    ? "Your power timers, score, and sector will wait."
                    : terminal
                      ? `${formatScore(hud.score)} points · ${hud.bossesDefeated} guardians · ${perkCount} upgrades`
                      : hud.bossHp > 0
                        ? `${hud.bossName} guards this frequency. Clear the bricks and the guardian.`
                        : level.subtitle}
                </p>
                <button ref={sectorButton} className="btn nr-primary" onClick={() => (terminal ? resetRun() : activate())}>
                  {paused ? "Resume" : terminal ? `New ${MODES[selectedMode].name.toLowerCase()} run` : "Launch ball"} <span aria-hidden="true">↗</span>
                </button>
                {!terminal && <span className="nr-overlay-hint">{paused ? "P or Space to resume" : `${SHIPS[hud.ship].name} ready · Space to launch`}</span>}
              </div>
            </div>
          )}
          {drafting && (
            <div className="nr-overlay nr-draft-overlay fs-grow">
              <div className="nr-draft-panel" role="region" aria-label="Choose a permanent upgrade">
                <div className="nr-draft-heading">
                  <p className="nr-kicker">UPGRADE UPLINK // STAGE {hud.stage}</p>
                  <h2>Build something dangerous.</h2>
                  <p>Choose one. It stays with your ship for this run.</p>
                </div>
                <div className="nr-draft-cards">
                  {hud.offers.map((id, i) => (
                    <button
                      type="button"
                      key={id}
                      ref={i === 0 ? draftButton : undefined}
                      className="nr-draft-choice"
                      style={{ "--perk-color": UPGRADES[id].color }}
                      onClick={() => pickUpgrade(id)}
                    >
                      <b className="nr-draft-glyph" aria-hidden="true">{UPGRADES[id].glyph}</b>
                      <span className="nr-draft-copy">
                        <small>LEVEL {(hud.upgrades[id] || 0) + 1} / {UPGRADES[id].maxStacks}</small>
                        <strong>{UPGRADES[id].name}</strong>
                        <span>{UPGRADES[id].description}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        </div>

        <div className="fs-side">
        <div className="nr-touch" role="group" aria-label="Touch paddle controls">
          <button className="btn nr-control" aria-label="Move paddle left" onPointerDown={(e) => control(e, "left")} onPointerUp={stop("left")} onPointerCancel={stop("left")} onLostPointerCapture={stop("left")}>←</button>
          <div
            className="nr-steering-pad"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture?.(event.pointerId);
              pointer(event);
            }}
            onPointerMove={(event) => event.buttons && pointer(event)}
          >
            <span>Slide here to steer</span>
          </div>
          <button className="btn nr-control" aria-label="Move paddle right" onPointerDown={(e) => control(e, "right")} onPointerUp={stop("right")} onPointerCancel={stop("right")} onLostPointerCapture={stop("right")}>→</button>
        </div>

        <div className="nr-reactor-row">
          <div className="nr-reactor">
            <span>REACTOR <strong>{hud.energy}%</strong></span>
            <div className="nr-energy-meter" role="progressbar" aria-label="Nova Pulse charge" aria-valuenow={hud.energy} aria-valuemin="0" aria-valuemax="100">
              <i style={{ width: `${hud.energy}%` }} />
            </div>
            <small>{hud.energy >= 100 ? "Nova ready: unleash it" : "Break bricks to charge your nova"}</small>
          </div>
          <button type="button" className={`btn nr-nova${pulseReady ? " is-ready" : ""}`} disabled={!pulseReady} onClick={firePulse}>
            <span aria-hidden="true">✺</span>
            <span>Nova Pulse<small>{hud.energy >= 100 ? "UNLEASH" : "CHARGING"}</small></span>
            <kbd>E</kbd>
          </button>
        </div>

        <div className="nr-loadout" aria-label="Active power-ups">
          <span className="nr-loadout-label">CAPSULES</span>
          {activePowers.length || hud.shield || hud.balls > 1 ? (
            <>
              {activePowers.map((kind) => (
                <span key={kind} className="nr-power-chip" style={{ "--power-color": POWERUPS[kind].color }}>
                  <b aria-hidden="true">{POWERUPS[kind].glyph}</b>{POWERUPS[kind].name}<strong>{hud[kind]}s</strong>
                </span>
              ))}
              {hud.shield > 0 && (
                <span className="nr-power-chip" style={{ "--power-color": POWERUPS.shield.color }}>
                  <b aria-hidden="true">{POWERUPS.shield.glyph}</b>Shield<strong>1 save</strong>
                </span>
              )}
              {hud.balls > 1 && (
                <span className="nr-power-chip" style={{ "--power-color": POWERUPS.multiball.color }}>
                  <b aria-hidden="true">{POWERUPS.multiball.glyph}</b>Multiball<strong>{hud.balls} balls</strong>
                </span>
              )}
            </>
          ) : (
            <span className="nr-loadout-empty">Catch glowing capsules to power up.</span>
          )}
        </div>
        {activePerks.length > 0 && (
          <div className="nr-loadout" aria-label="Permanent upgrades for this run">
            <span className="nr-loadout-label">BUILD</span>
            {activePerks.map(([id, count]) => (
              <span key={id} title={UPGRADES[id].description} className="nr-power-chip" style={{ "--power-color": UPGRADES[id].color }}>
                <b aria-hidden="true">{UPGRADES[id].glyph}</b>{UPGRADES[id].name}<strong>×{count}</strong>
              </span>
            ))}
          </div>
        )}

        <div className="nr-toolbar">
          <button className="btn small" onClick={activate} disabled={terminal || drafting}>
            {paused ? "Resume" : hud.phase === "ready" ? "Launch" : hud.held ? "Release ball" : drafting ? "Choose perk" : "Pause"}
            <kbd>{hud.held || hud.phase === "ready" ? "Space" : "P"}</kbd>
          </button>
          {hud.phase === "playing" && hud.held && !paused && <button className="btn small" onClick={togglePause}>Pause<kbd>P</kbd></button>}
          <button className="btn small" onClick={() => resetRun()}>New run ↻</button>
          <button type="button" className="btn small" aria-pressed={musicOn} title={musicOn ? "Synth soundtrack on; follows the sound button" : "Turn on the synth soundtrack"} onClick={toggleMusic}>
            ♫ Music
          </button>
          <SoundToggle />
          <button type="button" className="btn small fs-only" onClick={openHangar}>Hangar</button>
        </div>
        <details className="nr-settings" onToggle={(event) => event.currentTarget.open && run().phase === "playing" && pause()}>
          <summary>Play settings</summary>
          <div className="nr-settings-panel">
            <button className="btn small" aria-pressed={easyView} onClick={toggleEasyView}>Larger, high contrast ball {easyView ? "on" : "off"}</button>
            <button className="btn small" aria-pressed={effectsOn && !motionReduced} disabled={motionReduced} onClick={toggleEffects}>
              Visual effects {effectsOn && !motionReduced ? "on" : "off"}
            </button>
            <p>{motionReduced ? "Your reduced motion preference is on, so effects stay off." : "Turn effects off to remove shake, trails, and particles."} Resizing the window pauses the game.</p>
          </div>
        </details>
        <p className="nr-announcement" role="status" aria-live="polite">{announcement}</p>
        </div>
      </div>

      {/* In fullscreen these open over the arena */}
      <div className={`fs-more${hangarOpen ? " open" : ""}`}>

      <section className="nr-hangar" aria-labelledby="nr-hangar-title">
        <div className="nr-hangar-header">
          <h2 id="nr-hangar-title">Hangar</h2>
          <span>{isFresh() ? "Pick before you launch" : "Changes apply to your next run"}</span>
        </div>
        <div className="nr-mode-picker" role="group" aria-label="Game mode">
          {Object.entries(MODES).map(([id, mode]) => (
            <button type="button" key={id} className={`nr-pick${selectedMode === id ? " is-selected" : ""}`} aria-pressed={selectedMode === id} onClick={() => selectMode(id)}>
              <strong>{mode.name} <small>{mode.route.length} stages</small></strong>
              <span>{mode.description}</span>
            </button>
          ))}
        </div>
        <div className="nr-ship-picker" role="group" aria-label="Ship for the next run">
          {Object.entries(SHIPS).map(([id, ship]) => (
            <button type="button" key={id} className={`nr-pick nr-ship${selectedShip === id ? " is-selected" : ""}`} style={{ "--ship-color": ship.color }} aria-pressed={selectedShip === id} onClick={() => selectShip(id)}>
              <PilotArt ship={id} />
              <strong>{ship.name}</strong>
              <span>{ship.description}</span>
              <span className="nr-ship-stats">
                <span><b>{ship.lives}</b> lives</span>
                <span><b>{ship.width}</b> paddle</span>
                <span><b>{Math.round(ship.chargeRate * 100)}%</b> charge</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="nr-reference">
        <details className="nr-guide">
          <summary>Capsule field guide <small>Eight temporary powers</small></summary>
          <div className="nr-codex-grid">
            {Object.entries(POWERUPS).map(([kind, power]) => (
              <article key={kind} className="nr-codex-card" style={{ "--power-color": power.color }}>
                <b className="nr-power-glyph" aria-hidden="true">{power.glyph}</b>
                <div>
                  <h3>{power.name}{power.duration && <span>{power.duration}s</span>}</h3>
                  <p>{power.description}</p>
                </div>
              </article>
            ))}
          </div>
        </details>
        <details className="nr-guide">
          <summary>Upgrade archive <small>Draft one of three between sectors</small></summary>
          <div className="nr-codex-grid">
            {Object.entries(UPGRADES).map(([id, perk]) => (
              <article key={id} className="nr-codex-card" style={{ "--power-color": perk.color }}>
                <b className="nr-power-glyph" aria-hidden="true">{perk.glyph}</b>
                <div>
                  <h3>{perk.name}<span>max ×{perk.maxStacks}</span></h3>
                  <p>{perk.description}</p>
                </div>
              </article>
            ))}
          </div>
        </details>
        <details className="nr-guide">
          <summary>The route <small>{MODES[hud.mode].name} · {hud.stageTotal} stages · three guardians</small></summary>
          <ol className="nr-sector-map">
            {route.map((sector, i) => (
              <li key={sector} className={stageDone(i) ? "is-cleared" : stageNow(i) ? "is-current" : undefined} style={{ "--stage-color": LEVELS[sector - 1].color }}>
                <span className="nr-map-number">{String(sector).padStart(2, "0")}</span>
                <div>
                  <strong>{LEVELS[sector - 1].name}{sector % 4 === 0 && <em>GUARDIAN</em>}</strong>
                  <p>{LEVELS[sector - 1].subtitle}</p>
                </div>
                <span className="nr-map-status">{stageDone(i) ? "✓" : stageNow(i) ? "NOW" : "·"}</span>
              </li>
            ))}
          </ol>
        </details>
      </div>
      <button type="button" className="btn primary fs-only" onClick={() => setHangarOpen(false)}>Back to the arena</button>
      </div>
    </div>
  );
}
