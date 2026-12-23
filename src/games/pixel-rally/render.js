import { sprite as art, halo } from "./sprites";
import { pickupY, pickupScale } from "./distribution";
import { projectX, projectY as Y } from "./projection";
import { C, colors } from "./config";
import { defs, defensive, hostile, tuning } from "./powers";
import { paddleHalf, front, rear, face, dir, shieldDepth, shieldReach } from "./physics";
export function pixels(bits, draw) {
  for (let y = 0; y < 7; y++) {
    const row = parseInt(bits.slice(y * 2, y * 2 + 2), 16);
    for (let x = 0; x < 7; x++) if (row & (64 >> x)) draw(x, y);
  }
}
// The dotted cloth is fixed except while Long Court is extending or retracting.
const textures = new Map();
function cloth(w) {
  if (textures.has(w)) return textures.get(w);
  const path = new Path2D();
  for (let y = 15; y < C.height; y += 25)
    for (let x = 15; x < w; x += 25) path.rect(projectX(x, y, w), Y(y), 2, 2);
  if (w === C.width || w === C.width * C.stretch) textures.set(w, path);
  return path;
}
export function render(canvas, game) {
  const c = canvas.getContext("2d"),
    W = canvas.width,
    H = canvas.height,
    prefs = game.options;
  const replay = game.phase === "replay",
    g = replay ? game.history.read(game.time) : game;
  const w = g.w,
    h = C.height,
    t = g.clock;
  // Fit both 32-unit nets plus shake clearance on narrower screens.
  const scale = Math.min(W / (w + 76), H / (h + 29));
  game.centerOffset = (-5 * scale * canvas.clientHeight) / H;
  game.screenHeight = (h * scale * canvas.clientHeight) / H;
  c.clearRect(0, 0, W, H);
  c.save();
  c.imageSmoothingEnabled = false;
  c.translate(W / 2, H / 2 - 5 * scale);
  c.scale(scale, scale);
  const impact = replay ? g.impact : game.phase === "goal" ? C.celebration - game.time : null;
  const ease = (x) => {
    x = Math.min(1, Math.max(0, x));
    return x * x * (3 - 2 * x);
  };
  // Follow the scoring side through impact, then pull back for the next serve.
  const progress = replay ? 1 - game.time / game.duration : 0;
  const zoom = prefs.motion
    ? 0
    : replay
      ? 0.63 * ease(progress * 1.5) * ease(game.time / C.replayHold)
      : impact !== null
        ? 0.18 * ease(impact / 0.2) * ease(game.time / 0.21)
        : 0;
  const focusX = projectX(game.side ? w : 0, game.goalY, w);
  const follow = replay ? (g.balls.find((b) => b.id === game.scorerId) ?? g.balls[0]) : null;
  const lock = impact === null ? ease((progress - 0.54) * 4) : 1;
  const fx = follow ? projectX(follow.x, follow.y, w) * (1 - lock) + focusX * lock : focusX;
  const fy = follow ? Y(follow.y) * (1 - lock) + Y(game.goalY) * lock : Y(game.goalY);
  c.translate(-zoom * (fx - w / 2) * 1.38, -zoom * (fy - h / 2) * 1.15);
  c.scale(1 + zoom, 1 + zoom);
  c.translate(-w / 2, -h / 2);
  if (!prefs.motion && prefs.shake && g.players.some((p) => p.boost > 0.34))
    c.translate(Math.sin(t * 164) * 4, Math.cos(t * 133) * 3);
  const X = (x, y) => projectX(x, y, w);
  function rect(x, y, a, b, color) {
    c.fillStyle = color;
    c.fillRect(x, y, a, b);
  }
  function poly(points, color, size = 0) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(X(x, y), Y(y));
    if (size) {
      c.strokeStyle = color;
      c.lineWidth = size;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function glow(color, r = 10) {
    c.shadowColor = color;
    c.shadowBlur = prefs.reduced ? 0 : r * scale;
  }
  function label(msg, x, y, size, color = "#fff") {
    c.fillStyle = color;
    c.font = size + "px Rally, monospace";
    c.textAlign = "center";
    c.fillText(msg, x, y);
  }
  function sprite(id, x, y, u, frame = 0) {
    const size = u * 8;
    c.drawImage(art(id, frame), x - size / 2, y - size / 2, size, size);
  }
  const court = [
    [0, 8],
    [8, 0],
    [w - 8, 0],
    [w, 8],
    [w, h - 8],
    [w - 8, h],
    [8, h],
    [0, h - 8],
    [0, 8],
  ];
  const surface = c.createLinearGradient(0, 0, 0, h);
  surface.addColorStop(0, "#111032");
  surface.addColorStop(0.68, "#1a1642");
  surface.addColorStop(1, "#151131");
  glow("#020013", 14);
  rect(1, h - 6, w - 2, 23, "#07061f");
  glow("", 0);
  rect(2, h + 3, w - 4, 9, "#46317d");
  rect(2, h + 4, w - 4, 3, "#7959b2");
  for (let i = 0; i < 2; i++) {
    const x = i ? w - 112 : 12;
    for (let j = 0; j < 5; j++) rect(x + j * 20, h + 5, 13, 5, colors[i]);
  }
  poly(court, surface);
  for (let i = 0; i < 2; i++) {
    const edge = i ? w : 0;
    const wash = c.createLinearGradient(edge, 0, edge + dir(i) * 190, 0);
    wash.addColorStop(0, colors[i] + "20");
    wash.addColorStop(1, colors[i] + "00");
    poly(court, wash);
  }
  c.fillStyle = "#302353";
  c.fill(cloth(w));
  for (let y = 6; y < h - 14; y += 28) rect(w / 2 - 2, Y(y), 4, Y(y + 14) - Y(y), "#736998");
  const rim = c.createLinearGradient(0, 0, w, 0);
  rim.addColorStop(0, colors[0]);
  rim.addColorStop(0.5, "#ae75ff");
  rim.addColorStop(1, colors[1]);
  glow("#873bff");
  poly(court, rim, 6);
  glow("", 0);
  for (const o of g.items) {
    const y = prefs.motion ? o.y : pickupY(o, t),
      x = X(o.x, y),
      phase = prefs.motion || prefs.reduced ? 0 : t * 3 + (o.phase || 0);
    const age = pickupScale(o, t);
    if (!age) continue;
    const tier = defs[o.id].rarity;
    const size = (5.9 + 0.18 * Math.sin(phase)) * (prefs.motion ? 1 : age);
    c.save();
    c.translate(x, Y(y));
    c.globalAlpha = age;
    if (o.id === "boom") c.rotate(Math.sin(phase) * 0.24);
    if (!prefs.reduced) {
      const radius = size * 6;
      c.drawImage(halo(o.id), -radius, -radius, radius * 2, radius * 2);
      if (tier === "Epic" || tier === "Legendary" || tier === "Rare") {
        const count = tier === "Legendary" ? 10 : tier === "Epic" ? 6 : 3;
        for (let j = 0; j < count; j++) {
          const a = phase * 0.55 + (j * 2 * Math.PI) / count;
          const r = size * (4.35 + 0.22 * Math.cos(a * 3));
          rect(
            r * Math.cos(a) - 2,
            r * Math.sin(a) - 2,
            4,
            4,
            tier === "Legendary" ? (j % 2 ? "#ffca36" : "#fff0a2") : tier === "Epic" ? "#db9eff" : "#72ecff",
          );
        }
      }
      if (tier !== "Common" && phase % 12 > 11.55 && age === 1) {
        rect(13, -19, 9, 3, "#fff");
        rect(16, -22, 3, 9, "#fff");
      }
    }
    sprite(o.id, 0, 0, size, Math.floor(phase * 2) % 4);
    c.restore();
  }
  g.players.forEach((p, i) => {
    const edge = i ? w : 0,
      s = dir(i),
      a = p.goal - C.goal,
      b = p.goal + C.goal,
      color = colors[i];
    const scored = impact !== null && game.side === i;
    const stretch = scored ? Math.abs(g.balls[0].x - edge) : 0;
    // Tension peaks at the ball and falls to zero at the two fixed posts.
    function mesh(u, y) {
      const tension = Math.max(
        0,
        1 - Math.abs(y - game.goalY) / (y < game.goalY ? game.goalY - a : b - game.goalY),
      );
      const pull = prefs.motion ? 0 : stretch * tension * tension;
      return [edge - s * u * (32 + pull), y];
    }
    const rows = Array.from({ length: 17 }, (_, j) => a + ((b - a) * j) / 16);
    poly([[edge, a], ...rows.map((y) => mesh(1, y)), [edge, b]], "#151033");
    for (let j = 1; j <= 6; j++)
      poly(
        rows.map((y) => mesh(j / 6, y)),
        color + "99",
        1.6,
      );
    for (const y of rows) poly([[edge, y], mesh(1, y)], color + "99", 1.5);
    poly(
      [
        [edge, a],
        [edge, b],
      ],
      "#150d32",
      8,
    );
    if (scored && impact < 0.26 && !prefs.reduced) glow(color, 17);
    poly(
      [
        [edge, a],
        [edge, b],
      ],
      scored && impact < 0.26 ? "#fff" : color,
      scored ? 6 : 3,
    );
    glow("", 0);
    for (const j of [-1, 0, 1]) {
      const y = p.goal + j * 39;
      poly(
        [
          [edge - s * 21, y - 8],
          [edge - s * 11, y],
          [edge - s * 21, y + 8],
        ],
        color + "bb",
        3,
      );
    }
    for (const y of [a, b]) {
      rect(X(edge, y) - 12, Y(y) - 7, 24, 16, color);
      glow(color, 9);
      rect(X(edge, y) - 10, Y(y) - 5, 20, 10, "#fff");
      glow("", 0);
    }
    if (impact === null && p.dark) {
      const gradient = c.createRadialGradient(
        X(face(g, i), p.y),
        Y(p.y),
        25,
        X(face(g, i), p.y),
        Y(p.y),
        185,
      );
      gradient.addColorStop(0, "#0000");
      gradient.addColorStop(1, "#030214df");
      poly(
        [
          [edge, 0],
          [w / 2, 0],
          [w / 2, h],
          [edge, h],
        ],
        gradient,
      );
    }
    if (p.cloud && impact === null) {
      c.globalAlpha = Math.min(1, p.cloud * 3, (defs.cloud.time - p.cloud) * 4);
      for (let j = 0; j < 24; j++) {
        const y = (j * h) / 23,
          drift = prefs.motion ? 0 : Math.sin(t * 2 + j) * 5;
        const x = X(edge, y) + drift;
        rect(x - 34, Y(y) - 15, 68, 31, "#8364bd");
        rect(x - 25, Y(y) - 19, 51, 32, "#c9adff");
        rect(x - 17, Y(y) - 18, 30, 9, "#f6ddff");
      }
      c.globalAlpha = 1;
    }
    function paddle(x, y, r, col, width) {
      poly(
        [
          [x, y - r],
          [x, y + r],
        ],
        "#080520",
        width + 6,
      );
      glow(col, 10 + Math.min(p.combo || 0, 9));
      poly(
        [
          [x, y - r],
          [x, y + r],
        ],
        col,
        width,
      );
      glow("", 0);
      poly(
        [
          [x - s * width * 0.3, y - r + 1],
          [x - s * width * 0.3, y + r - 1],
        ],
        "#10092363",
        width * 0.25,
      );
      for (const sign of [-1, 1])
        rect(X(x, y + sign * (r - 5)) - width / 2, Y(y + sign * (r - 5)) - 2, width, 4, "#fff");
      poly(
        [
          [x, y - r + 2],
          [x, y + r - 2],
        ],
        "#ffffffbf",
        4,
      );
    }
    if (p.shield) {
      const guard = Array.from({ length: 13 }, (_, j) => {
        const u = j / 6 - 1;
        return [face(g, i) + s * shieldDepth(u * shieldReach(p), p), p.y + u * shieldReach(p)];
      });
      glow(defs.shield.color, 13);
      poly(guard, defs.shield.color, 9);
      glow("", 0);
      poly(guard, "#fff", 3);
    }
    if (p.arm) {
      const x = edge + s * 20;
      poly(
        [
          [edge, p.goal],
          [x, p.armY],
        ],
        "#719664",
        7,
      );
      paddle(x, p.armY, 36 * Math.min(1, p.arm * 5, (defs.arm.time - p.arm) * 5), "#b4fb55", 12);
    }
    const width = front - rear(g);
    const x = face(g, i) + s * (C.depth - width / 2),
      px = X(x, p.y);
    if (p.swords)
      for (const sign of [-1, 1]) {
        const tip = p.y + sign * (paddleHalf(p) + 42);
        poly(
          [
            [x, p.y + sign * paddleHalf(p)],
            [x - s * 36, tip],
          ],
          defs.swords.color,
          6,
        );
        sprite(
          "swords",
          X(x, p.y + sign * (paddleHalf(p) + 23)),
          Y(p.y + sign * (paddleHalf(p) + 23 + (prefs.motion ? 0 : Math.sin(t * 8) * 3))),
          6,
        );
      }
    const tint = p.ice
      ? "#91bfff"
      : p.stun
        ? "#ffde46"
        : p.shrink
          ? "#ff82d7"
          : p.grow
            ? defs.fake.color
            : color;
    const half = paddleHalf(p);
    if (p.linked) {
      paddle(x, p.y - half / 2 - 2, half / 2 - 2, tint, width);
      paddle(x, p.y + half / 2 + 2, half / 2 - 2, tint, width);
      rect(px - 4, Y(p.y) - 4, 8, 8, "#fff");
    } else paddle(x, p.y, half, tint, width);
    if (p.ice || p.stun) sprite(p.ice ? "ice" : "stun", px, Y(p.y), 4);
    if (p.sticky) sprite("sticky", px, Y(p.y), 3);
    if (p.curve) sprite("curve", px, Y(p.y), 3);
    if (p.boost) {
      const length = paddleHalf(p);
      c.globalAlpha = Math.min(1, p.boost * 4);
      for (const sign of [-1, 1])
        poly(
          [
            [x + sign * 16, p.y - length],
            [x + sign * 16, p.y + length],
          ],
          "#fff",
          4,
        );
      c.globalAlpha = 1;
    }
    if (p.pulse && p.pickup && !prefs.motion && !prefs.reduced && p.pulse > 0.66) {
      c.globalAlpha = (p.pulse - 0.66) * 2.9;
      sprite(p.pickup, X(p.collectX, p.collectY), Y(p.collectY) - 40 * (1 - p.pulse), 6 + 11 * (1 - p.pulse));
      c.globalAlpha = 1;
    }
    if (p.boost || p.pulse) {
      const text = !p.boost
        ? p.notice
        : !p.boostCombo
          ? "BOOST!"
          : p.boostCombo === 1
            ? "PERFECT!"
            : p.boostCombo +
              "x " +
              (p.boostCombo >= 9 ? "UNSTOPPABLE!" : p.boostCombo >= 5 ? "ON FIRE!" : "COMBO");
      const ty = Y(p.y) + (p.y < 105 ? 65 : -50) - (p.boost && !prefs.motion ? (0.48 - p.boost) * 24 : 0);
      const width = text.length * 13 + 18,
        tx = px + (width / 2 + 21) * s;
      c.globalAlpha = Math.min(1, (p.boost || p.pulse) * 5);
      rect(tx - width / 2, ty - 19, width, 27, "#0b082cee");
      label(text, tx, ty, 13, p.boost ? "#fff" : color);
      c.globalAlpha = 1;
    }
  });
  for (const b of g.balls) {
    const dim = g.players[+(b.x > w / 2)].dark && impact === null;
    const x = X(b.x, b.y),
      y = Y(b.y),
      r = b.r,
      col =
        b.shieldHit && b.boosted
          ? defs.shield.color
          : b.mini
            ? (defs[b.extra]?.color ?? "#fff")
            : b.decoyTarget != null
              ? defs.fake.color
              : b.fire
                ? "#ff781f"
                : b.boosted
                  ? colors[b.owner]
                  : b.shot === "power"
                    ? defs.power.color
                    : b.shot === "zig"
                      ? "#fff"
                      : g.players[1 - b.owner].ice
                        ? "#8beaff"
                        : defs[b.shot]?.color || "#ffffff";
    if (b.hold) {
      c.setLineDash([10, 10]);
      poly(
        [
          [b.x, b.y],
          [b.owner ? 0 : w, b.aimY ?? 250],
        ],
        col,
        3,
      );
      c.setLineDash([]);
      if (b.hold === "power") {
        c.beginPath();
        c.arc(x, y, r + 8, -Math.PI / 2, (Math.PI * 2 * b.wait) / defs.power.time - Math.PI / 2);
        c.lineWidth = 4;
        c.strokeStyle = defs.power.color;
        c.stroke();
      }
      label(
        b.hold === "sticky" ? (b.wait > C.stickyHold - C.stickyDelay ? "AIM" : "FIRE") : "!",
        x,
        y - 31,
        22,
        col,
      );
    }
    if (!prefs.reduced && !prefs.motion && !dim && impact === null && !b.hold) {
      const length = Math.min(b.trail.length, Math.ceil(Math.min(9, (b.boosted ? 3 : 0) + b.speed / 114)));
      for (let j = length - 1; j >= 0; j--) {
        const [u, v] = b.trail[j],
          f = 1 - j / length,
          a = r * (0.14 + 0.68 * f);
        c.globalAlpha = (0.55 + Math.min(b.combo || 0, 9) * 0.03) * f * f;
        if (b.combo >= 3 && j % 2) rect(X(u, v), Y(v) + Math.sin(t * 50 + j) * 16, 4, 4, "#fff");
        rect(X(u, v) - a, Y(v) - a, 2 * a, 2 * a, b.shot === "zig" && j % 3 === 1 ? "#ff6464" : col);
      }
    }
    c.globalAlpha = 1;
    glow(col, dim ? 0 : 14);
    if (dim) c.globalAlpha = 0.58;
    if (!dim && b.fire && !prefs.motion && !prefs.reduced && impact === null) {
      for (let j = 1; j < 7; j++)
        rect(
          x - b.dx * (r + j * 4) - 3,
          y - b.dy * j * 5 + Math.sin(t * 30 + j) * 6,
          8 - j,
          8 - j,
          j % 2 ? "#ff6723" : "#ffdc32",
        );
    }
    if (!dim && ["rush", "boom", "curve", "zig", "slow", "rocket", "stun"].includes(b.shot)) {
      c.save();
      c.translate(x, y);
      if (!prefs.motion && ["boom", "curve", "zig"].includes(b.shot)) c.rotate(t * 10);
      glow("", 0);
      sprite(b.shot, 0, 0, r * 0.31, prefs.motion ? 0 : Math.floor(t * 8) % 4);
      c.restore();
    } else {
      const shade = dim
        ? "#63bb96"
        : b.mini || b.decoyTarget != null || b.boosted || b.fire || b.shot === "power"
          ? col
          : "#b1bfe4";
      const core = dim ? "#92ffc0" : "#fff";
      rect(x - r, y - 0.5 * r, 2 * r, r, shade);
      glow("", 0);
      rect(x - 0.8 * r, y - 0.8 * r, 1.6 * r, 1.6 * r, shade);
      rect(x - 0.5 * r, y - r, r, 2 * r, shade);
      rect(x - 0.8 * r, y - 0.55 * r, 1.6 * r, r, core);
      rect(x - 0.52 * r, y - 0.83 * r, 1.04 * r, 1.46 * r, core);
      rect(x - 0.63 * r, y - 0.65 * r, 0.33 * r, 0.25 * r, "#dcfaff");
    }
    glow("", 0);
  }
  c.globalAlpha = 1;
  for (const o of g.particles) rect(X(o.x, o.y), Y(o.y), 6, 6, o.color);
  if (impact !== null && !prefs.reduced && !prefs.motion) {
    const x = focusX,
      y = Y(game.goalY);
    for (let j = 0; j < 3; j++) {
      const a = (impact - j * 0.09) / 0.42;
      if (a < 0 || a > 1) continue;
      c.globalAlpha = 1 - a;
      c.beginPath();
      c.arc(x, y, 18 + 116 * a, 0, Math.PI * 2);
      c.lineWidth = 5;
      c.strokeStyle = j === 1 ? "#fff" : colors[1 - game.side];
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  const phase = game.phase;
  if (replay && impact !== null && impact > 0.12) {
    label(
      game.mode === "local" || game.mode === "online"
        ? game.side
          ? "P1 SCORES!"
          : "P2 SCORES!"
        : game.side
          ? "YOUR GOAL!"
          : "CPU GOAL!",
      focusX + (game.side ? -180 : 180),
      h / 2,
      23,
      colors[1 - game.side],
    );
  }
  if (["count", "goal", "level"].includes(phase)) {
    const msg = phase === "count" ? Math.ceil(game.time) : phase === "goal" ? "GOAL!" : "LEVEL " + game.level;
    const color = phase === "goal" ? colors[1 - game.side] : "#ffda58";
    glow("#08051e", 20);
    label(msg, w / 2, h / 2 - 32, 45 + (prefs.motion ? 0 : 7 * (game.time % 1)), color);
  }
  c.restore();
  if (phase === "play") {
    g.players.forEach((p, i) => {
      if (!p.flash || (game.mode !== "local" && i !== Number(!!game.guest))) return;
      // Only online opponents have separate displays. Keep the CPU half visible.
      const online = game.mode === "online";
      c.save();
      c.globalAlpha = (prefs.reduced || prefs.motion ? 0.28 : 0.98) * Math.min(1, p.flash / 0.35);
      c.fillStyle = "#fff";
      c.fillRect(online ? 0 : (i * W) / 2, 0, online ? W : W / 2, H);
      c.restore();
    });
  }
}
export function indicators(g) {
  return g.players.map((p, i) => {
    const entries = [];
    const add = (id, value = "", duration = defs[id].time) => {
      const timed = typeof value === "number" && value > 0 && duration > 0;
      entries.push({
        id,
        value: timed ? Math.ceil(value) : value,
        remaining: timed ? Math.min(1, value / duration) : null,
      });
    };
    for (const key of [...defensive, ...hostile, "magnet", "stun", "broken"])
      if (p[key]) {
        if (key === "broken") add("rocket", p[key], tuning.broken);
        else if (key === "stun") add("stun", p[key], tuning.stun);
        else add(key, p[key]);
      }
    if (p.grow) add("fake", "×" + p.grow);
    if (p.fire) add("fire", "×" + p.fire);
    if (p.curve) add("curve", "×1");
    for (const b of g.balls) {
      if (b.owner !== i || b.fake || b.mini) continue;
      if (b.big) add("big", b.big);
      if (b.r < C.radius) add("tiny");
      if (b.shot && !(b.shot === "curve" && p.curve))
        add(
          b.shot,
          b.wait > 0 && b.hold ? b.wait : defs[b.shot].time > b.age ? defs[b.shot].time - b.age : "",
        );
    }
    const extra = g.balls.find((b) => (b.origin ?? b.owner) === i && b.extra);
    if (extra) add(extra.extra, extra.life || "");
    if (g.long) add("long", g.long);
    p.queue
      .slice(0, 2)
      .forEach((id, j) => add(id, j && p.queue.length > 2 ? "+" + (p.queue.length - 1) : "Q" + (j + 1)));
    return entries;
  });
}
