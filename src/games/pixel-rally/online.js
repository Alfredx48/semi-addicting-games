import { C, clamp } from "./config";
import { defs } from "./powers";

// Only the host runs Match.step. Send the frame being displayed, including
// replay frames, so a spectator copy never needs to re-run random effects.
export function snapshot(g) {
  const view = g.phase === "replay" ? g.history.read(g.time) : g;
  const { clock, w, long, players, balls, items, impact } = view;
  return {
    type: "frame",
    phase: g.phase,
    time: g.time,
    score: g.score,
    stats: g.stats,
    totals: g.totals,
    scorerId: g.scorerId,
    side: g.side,
    goalY: g.goalY,
    duration: g.duration,
    clock,
    w,
    long,
    players,
    balls,
    items,
    impact,
    particles: view.particles.slice(0, 36),
  };
}
const sane = (v) => Number.isFinite(v) && Math.abs(v) < 1e7;
const point = (o) => sane(o?.x) && sane(o.y);
const list = (a, n, check) => Array.isArray(a) && a.length <= n && a.every(check);
const pair = (a, check) => list(a, 2, check) && a.length === 2;
const known = (id) => typeof id === "string" && Object.hasOwn(defs, id);
const scalar = (v) =>
  v == null || sane(v) || typeof v === "boolean" || (typeof v === "string" && v.length < 50);
const record = (o, except) =>
  o && typeof o === "object" && Object.entries(o).every(([k, v]) => k === except || scalar(v));
export function acceptFrame(g, f) {
  if (
    !["play", "count", "replay", "goal", "done"].includes(f.phase) ||
    !sane(f.time) ||
    !sane(f.clock) ||
    !sane(f.w) ||
    f.w < 900 ||
    f.w > 2100 ||
    !pair(f.score, (n) => Number.isInteger(n) && n >= 0 && n <= g.target) ||
    !f.stats ||
    !["longest", "boosts", "pickups", "rallies"].every((k) => sane(f.stats[k])) ||
    ![f.stats.seconds, f.stats.goals, f.scorerId].every((n) => n == null || sane(n)) ||
    (f.totals != null && !pair(f.totals, (p) => p && Object.keys(g.totals[0]).every((k) => sane(p[k])))) ||
    !pair(
      f.players,
      (p) =>
        record(p, "queue") &&
        sane(p.y) &&
        sane(p.goal) &&
        [p.combo, p.shrink].every((v) => v == null || (sane(v) && v >= 0)) &&
        (!p.pickup || known(p.pickup)) &&
        list(p.queue, C.pickupLimit + C.maxQueue, known),
    ) ||
    !f.balls?.length ||
    !list(
      f.balls,
      C.maxBalls,
      (b) =>
        point(b) &&
        record(b, "trail") &&
        sane(b.r) &&
        (!b.shot || known(b.shot)) &&
        (!b.extra || known(b.extra)) &&
        list(b.trail, 9, (t) => pair(t, sane)),
    ) ||
    !list(
      f.items,
      C.pickupLimit,
      (o) => point(o) && known(o.id) && [o.born, o.phase, o.expires].every((v) => v == null || sane(v)),
    ) ||
    !list(f.particles, 36, (o) => point(o) && scalar(o.color)) ||
    ![f.goalY, f.long].every(sane) ||
    ![f.side, f.duration, f.impact].every((n) => n == null || sane(n))
  )
    return false;
  const target = g.players[1].target;
  const reset = g.phase !== f.phase && f.phase === "count";
  for (const k of [
    "phase",
    "time",
    "clock",
    "w",
    "long",
    "players",
    "balls",
    "items",
    "particles",
    "score",
    "side",
    "goalY",
    "duration",
  ])
    g[k] = f[k];
  for (const k of Object.keys(g.stats)) g.stats[k] = f.stats[k] ?? 0;
  g.scorerId = f.scorerId;
  if (f.totals) g.totals = f.totals;
  if (f.phase === "replay") g.history.read = () => f;
  if (!reset && !g.axes[1]) g.players[1].target = target;
  return true;
}

export function applyInput(g, m) {
  if (!g || g.paused || !["play", "count"].includes(g.phase)) return;
  if (m.type === "boost") g.tap(1);
  if (m.type === "input" && [-1, 0, 1].includes(m.axis) && sane(m.y)) {
    g.axes[1] = m.axis;
    // A delayed key release carries a stale guest position. Stop where
    // the host actually moved the paddle, while preserving pointer targets.
    g.players[1].target = m.release === true && !m.axis ? g.players[1].y : clamp(m.y, 0, C.height);
  }
}

export function broadcast(room, g, now) {
  if (!room || !g) return;
  if (room.host) {
    if (now - room.last < 1000 / 30 && room.phase === g.phase) return;
    room.last = now;
    room.phase = g.phase;
    room.send(snapshot(g));
  } else {
    // Inputs during playback are ignored by the host. Don't cache them as
    // delivered or a held key can be lost at the next serve.
    if (g.phase !== "count" && g.phase !== "play") {
      room.axis = undefined;
      return;
    }
    const axis = g.axes[1],
      y = g.players[1].target;
    if (room.axis === axis && (axis || room.y === y)) return;
    const release = !!room.axis && !axis;
    room.axis = axis;
    room.y = y;
    room.send({ type: "input", axis, y, release });
  }
}
