// Cave Flyer: the rules, with no React or canvas. The world is 160 × 100 units and
// scrolls left; the flyer stays at a fixed x and only moves up and down.
// update() changes the state in place (it runs 60 times a second) and returns what
// happened that frame, for sounds and effects.
import { seededRandom } from "../../lib/gameLoop";

export const VIEW_W = 160;
export const VIEW_H = 100;
export const COL_W = 4; // the cave is a run of columns this wide
export const FLYER_X = 38;
export const FLYER_R = 2.6;
export const GRAVITY = 230;
export const THRUST = 470; // upward push while holding; beats gravity by 240
export const MAX_FALL = 105;
export const MAX_RISE = 95;
export const START_SPEED = 42;
export const MAX_SPEED = 92;
export const START_GAP = 70;
export const MIN_GAP = 30;
export const EDGE = 3; // walls are always at least this thick
export const GEMS_FOR_SHIELD = 5;
export const SHIELD_GRACE = 1.2; // seconds of safety after a shield breaks
export const UNITS_PER_METRE = 5;
const SPIKE_FROM = 250; // no spikes until the player has warmed up
const LOOKAHEAD = VIEW_W + COL_W * 6;
const KEEP_BEHIND = VIEW_W * 2;

// How wide the cave is at a given distance: it narrows steadily, then holds
export const gapAt = (distance) => Math.max(MIN_GAP, START_GAP - distance / 55);
export const speedAt = (distance) => Math.min(MAX_SPEED, START_SPEED + distance / 70);
export const metres = (distance) => Math.floor(distance / UNITS_PER_METRE);

export function newRun({ seed = Math.floor(Math.random() * 2 ** 31) } = {}) {
  const state = {
    seed,
    rng: seededRandom(seed),
    distance: 0, // how far the cave has scrolled
    y: VIEW_H / 2,
    vy: 0,
    cols: [], // { x, top, bottom } in world units; x grows forever
    spikes: [], // { x, w, from: "top"|"bottom", len }
    gems: [], // { x, y, taken }
    centre: VIEW_H / 2,
    drift: 0, // how fast the centre line is wandering
    gemsHeld: 0, // towards the next shield
    gemsTotal: 0,
    shield: false,
    grace: 0,
    alive: true,
    time: 0,
  };
  // The opening stretch is wide and straight so nobody dies in the first second
  while (lastX(state) < LOOKAHEAD) addColumn(state, true);
  return state;
}

const lastX = (state) => (state.cols.length ? state.cols.at(-1).x : -COL_W);

function addColumn(state, calm = false) {
  const x = lastX(state) + COL_W;
  const gap = gapAt(x);
  if (!calm) {
    // The centre wanders smoothly, more so the deeper you go
    const wiggle = Math.min(1.6, 0.6 + x / 2500);
    state.drift = state.drift * 0.88 + (state.rng() - 0.5) * wiggle;
    state.centre += state.drift;
  }
  const half = gap / 2;
  const lo = EDGE + half;
  const hi = VIEW_H - EDGE - half;
  if (state.centre < lo) {
    state.centre = lo;
    state.drift = Math.abs(state.drift) * 0.5;
  } else if (state.centre > hi) {
    state.centre = hi;
    state.drift = -Math.abs(state.drift) * 0.5;
  }
  const col = { x, top: state.centre - half, bottom: state.centre + half };
  state.cols.push(col);
  if (calm) return;

  const prevSpike = state.spikes.at(-1);
  if (x > SPIKE_FROM && (!prevSpike || x - prevSpike.x > 40) && state.rng() < 0.09) {
    // A spike from the ceiling or floor, always leaving room to squeeze past
    const room = 17;
    const len = Math.max(6, Math.min(gap - room, 8 + state.rng() * 14));
    if (gap - len >= room) state.spikes.push({ x, w: 6, from: state.rng() < 0.5 ? "top" : "bottom", len });
  } else if (state.rng() < 0.045) {
    state.gems.push({ x: x + COL_W / 2, y: state.centre + (state.rng() - 0.5) * gap * 0.4, taken: false });
  }
}

// The cave's ceiling and floor at world x, interpolated between columns
export function wallsAt(state, x) {
  const { cols } = state;
  const first = cols[0];
  const i = Math.max(0, Math.min(cols.length - 2, Math.floor((x - first.x) / COL_W)));
  const a = cols[i];
  const b = cols[i + 1] ?? a;
  const t = Math.max(0, Math.min(1, (x - a.x) / COL_W));
  return { top: a.top + (b.top - a.top) * t, bottom: a.bottom + (b.bottom - a.bottom) * t };
}

// The spike's tip-to-base span at world x, or null if x is outside it
function spikeSpan(state, spike) {
  const walls = wallsAt(state, spike.x + spike.w / 2);
  return spike.from === "top"
    ? { top: walls.top - 10, bottom: walls.top + spike.len }
    : { top: walls.bottom - spike.len, bottom: walls.bottom + 10 };
}

export function hits(state) {
  const fx = state.distance + FLYER_X;
  const r = FLYER_R;
  // Check the walls at the flyer's front, middle and back
  for (const dx of [-r, 0, r]) {
    const { top, bottom } = wallsAt(state, fx + dx);
    if (state.y - r * 0.8 < top || state.y + r * 0.8 > bottom) return true;
  }
  for (const spike of state.spikes) {
    if (fx + r < spike.x || fx - r > spike.x + spike.w) continue;
    const span = spikeSpan(state, spike);
    // Spikes taper, so the hit box is a little narrower than the drawing
    if (state.y + r * 0.7 > span.top && state.y - r * 0.7 < span.bottom) return true;
  }
  return false;
}

export function update(state, dt, holding) {
  const events = [];
  if (!state.alive) return events;
  state.time += dt;
  state.distance += speedAt(state.distance) * dt;

  state.vy += (GRAVITY - (holding ? THRUST : 0)) * dt;
  state.vy = Math.max(-MAX_RISE, Math.min(MAX_FALL, state.vy));
  state.y += state.vy * dt;

  while (lastX(state) < state.distance + LOOKAHEAD) addColumn(state);
  // Forget what has scrolled off the left (a wide fullscreen still shows a lot of it)
  const behind = state.distance - KEEP_BEHIND;
  while (state.cols.length > 2 && state.cols[1].x < behind) state.cols.shift();
  state.spikes = state.spikes.filter((s) => s.x + s.w > behind);
  state.gems = state.gems.filter((g) => g.x > behind);

  const fx = state.distance + FLYER_X;
  for (const gem of state.gems) {
    if (!gem.taken && Math.hypot(gem.x - fx, gem.y - state.y) < FLYER_R + 3) {
      gem.taken = true;
      state.gemsTotal++;
      events.push("gem");
      if (!state.shield && ++state.gemsHeld >= GEMS_FOR_SHIELD) {
        state.gemsHeld = 0;
        state.shield = true;
        events.push("shield");
      }
    }
  }

  if (state.grace > 0) state.grace = Math.max(0, state.grace - dt);
  else if (hits(state)) {
    if (state.shield) {
      // The shield breaks instead of the flyer: back to the middle, safe for a moment
      state.shield = false;
      state.grace = SHIELD_GRACE;
      const { top, bottom } = wallsAt(state, fx);
      state.y = (top + bottom) / 2;
      state.vy = 0;
      events.push("save");
    } else {
      state.alive = false;
      events.push("crash");
    }
  }
  // Even with grace, the flyer can't leave the screen
  state.y = Math.max(FLYER_R, Math.min(VIEW_H - FLYER_R, state.y));
  return events;
}
