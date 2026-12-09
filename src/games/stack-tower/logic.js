// Stack Tower: the rules, with no React or canvas. Seen from the side, the play
// area is 100 units wide. A block slides back and forth above the tower; dropping
// it keeps only the part that lands on the block below.

export const WIDTH = 100;
export const START_W = 46;
export const PERFECT = 1.6; // within this many units of the block below counts as perfect
export const GROW_AFTER = 3; // perfect drops in a row before blocks start growing back
export const GROW_BY = 4;
export const START_SPEED = 42; // units a second
export const MAX_SPEED = 120;
const OVERSHOOT = 18; // how far a block slides past the tower's edges before turning

export const speedFor = (height) => Math.min(MAX_SPEED, START_SPEED + height * 2.2);

export function newTower() {
  const base = { x: (WIDTH - START_W) / 2, w: START_W };
  return {
    blocks: [base], // the base is block 0; the score is how many sit on top of it
    moving: spawn(base, 1),
    score: 0,
    combo: 0, // perfect drops in a row
    best: 0, // longest combo this run
    alive: true,
  };
}

// The next block comes in from alternating sides, as wide as the top of the tower
function spawn(top, height) {
  const fromLeft = height % 2 === 1;
  return {
    x: fromLeft ? top.x - OVERSHOOT - top.w * 0.5 : top.x + OVERSHOOT + top.w * 0.5,
    w: top.w,
    dir: fromLeft ? 1 : -1,
    speed: speedFor(height),
  };
}

// The sliding range: the block turns once it is fully OVERSHOOT past either edge of the top block
export function range(state) {
  const top = state.blocks.at(-1);
  return { min: top.x - OVERSHOOT - state.moving.w * 0.5, max: top.x + OVERSHOOT + state.moving.w * 0.5 };
}

export function tick(state, dt) {
  if (!state.alive) return;
  const m = state.moving;
  const { min, max } = range(state);
  m.x += m.dir * m.speed * dt;
  if (m.x > max) {
    m.x = max - (m.x - max);
    m.dir = -1;
  } else if (m.x < min) {
    m.x = min + (min - m.x);
    m.dir = 1;
  }
}

// Drops the sliding block. Returns what happened:
//   { kind: "perfect", block, grew }  landed squarely (snapped into line)
//   { kind: "cut", block, offcut }    the overhang (offcut: { x, w }) falls away
//   { kind: "miss", offcut }          missed the tower entirely; the game is over
export function drop(state) {
  if (!state.alive) return null;
  const top = state.blocks.at(-1);
  const m = state.moving;
  const left = Math.max(m.x, top.x);
  const right = Math.min(m.x + m.w, top.x + top.w);
  const overlap = right - left;

  let result;
  if (overlap <= 0) {
    state.alive = false;
    state.combo = 0;
    return { kind: "miss", offcut: { x: m.x, w: m.w } };
  }
  if (Math.abs(m.x - top.x) <= PERFECT) {
    state.combo++;
    state.best = Math.max(state.best, state.combo);
    // A run of perfect drops wins some width back, centred, never wider than the start
    const grew = state.combo > GROW_AFTER && top.w < START_W;
    const w = grew ? Math.min(START_W, top.w + GROW_BY) : top.w;
    const block = { x: top.x - (w - top.w) / 2, w };
    state.blocks.push(block);
    result = { kind: "perfect", block, grew };
  } else {
    state.combo = 0;
    const block = { x: left, w: overlap };
    const offcut = m.x < top.x ? { x: m.x, w: m.w - overlap } : { x: right, w: m.w - overlap };
    state.blocks.push(block);
    result = { kind: "cut", block, offcut };
  }
  state.score++;
  state.moving = spawn(state.blocks.at(-1), state.score + 1);
  return result;
}
