// Brick Drop: the rules, with no React or canvas. Every function takes a state
// and returns a new one, so the game is easy to test and to replay.

export const COLS = 10;
export const ROWS = 22; // the top 2 rows are hidden spawn space
export const HIDDEN = 2;
export const QUEUE_SIZE = 5;
export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;
export const LINES_PER_LEVEL = 10;

// Shapes in their spawn orientation, as [x, y] cells inside a bounding box
const SHAPES = {
  I: { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  J: { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  O: { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  S: { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  T: { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  Z: { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
};
export const PIECES = Object.keys(SHAPES);

// Rotating a cell clockwise inside an n×n box: (x, y) → (n-1-y, x)
function rotateCells(cells, size, times) {
  let out = cells;
  for (let t = 0; t < ((times % 4) + 4) % 4; t++) out = out.map(([x, y]) => [size - 1 - y, x]);
  return out;
}

export function pieceCells(type, rot) {
  const { size, cells } = SHAPES[type];
  return rotateCells(cells, size, rot);
}

// Wall kicks: offsets tried in order when a rotation doesn't fit. These are the
// standard tables, written with y pointing down.
const KICKS = {
  "0>1": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "1>0": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "1>2": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "2>1": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "2>3": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "3>2": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "3>0": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "0>3": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};
const I_KICKS = {
  "0>1": [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  "1>0": [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  "1>2": [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  "2>1": [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  "2>3": [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  "3>2": [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  "3>0": [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  "0>3": [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

// mulberry32, so a game can be replayed from its seed
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The "bag": every piece once, shuffled, then again. No long droughts, no floods.
export function newBag(rng) {
  const bag = [...PIECES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export const emptyBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));

export function fits(board, type, rot, x, y) {
  return pieceCells(type, rot).every(([cx, cy]) => {
    const bx = x + cx;
    const by = y + cy;
    return bx >= 0 && bx < COLS && by < ROWS && (by < 0 || !board[by][bx]);
  });
}

function spawnPiece(type) {
  const size = SHAPES[type].size;
  return { type, rot: 0, x: Math.floor((COLS - size) / 2), y: type === "I" ? 0 : 1, lockMs: 0, resets: 0 };
}

// Gravity: seconds per row from the usual curve, capped so high levels stay playable
export function gravityMs(level) {
  const seconds = Math.pow(0.8 - (level - 1) * 0.007, level - 1);
  return Math.max(16, seconds * 1000);
}

// Panic mode: a junk row rises every so often, faster as you level up
export const panicIntervalMs = (level) => Math.max(3500, 10000 - (level - 1) * 700);

export function newGame({ mode = "marathon", seed = Date.now(), startLevel = 1 } = {}) {
  const rng = seededRandom(seed);
  let queue = [];
  while (queue.length < QUEUE_SIZE + 1) queue = [...queue, ...newBag(rng)];
  const [first, ...rest] = queue;
  return {
    mode,
    seed,
    rng,
    board: emptyBoard(),
    active: spawnPiece(first),
    queue: rest,
    hold: null,
    canHold: true,
    score: 0,
    lines: 0,
    level: startLevel,
    combo: -1,
    backToBack: false,
    fallMs: 0,
    panicMs: 0,
    over: false,
    lastClear: null, // { lines, points, label } for the screen to flash
    pieces: 0,
  };
}

function takeNext(state) {
  let queue = state.queue;
  if (queue.length <= QUEUE_SIZE) queue = [...queue, ...newBag(state.rng)];
  const [type, ...rest] = queue;
  const active = spawnPiece(type);
  // Block out: the new piece has nowhere to go
  const over = !fits(state.board, active.type, active.rot, active.x, active.y);
  return { ...state, active, queue: rest, over };
}

// Moving or rotating a piece that is resting on the stack restarts its lock timer, a limited number of times
function touched(state, active) {
  const grounded = !fits(state.board, active.type, active.rot, active.x, active.y + 1);
  if (!grounded) return { ...state, active };
  if (active.resets >= MAX_LOCK_RESETS) return { ...state, active };
  return { ...state, active: { ...active, lockMs: 0, resets: active.resets + 1 } };
}

export function move(state, dx) {
  if (state.over) return state;
  const a = state.active;
  if (!fits(state.board, a.type, a.rot, a.x + dx, a.y)) return state;
  return touched(state, { ...a, x: a.x + dx });
}

export function rotate(state, dir = 1) {
  if (state.over) return state;
  const a = state.active;
  if (a.type === "O") return state;
  const to = (a.rot + dir + 4) % 4;
  const table = a.type === "I" ? I_KICKS : KICKS;
  for (const [kx, ky] of table[`${a.rot}>${to}`]) {
    if (fits(state.board, a.type, to, a.x + kx, a.y + ky)) {
      return touched(state, { ...a, rot: to, x: a.x + kx, y: a.y + ky });
    }
  }
  return state;
}

export function dropDistance(board, a) {
  let d = 0;
  while (fits(board, a.type, a.rot, a.x, a.y + d + 1)) d++;
  return d;
}

const CLEAR_POINTS = [0, 100, 300, 500, 800];
const CLEAR_LABELS = ["", "Single", "Double", "Triple", "Quad!"];

// Puts the piece into the board, clears full rows, scores, and brings in the next piece
export function lock(state) {
  const a = state.active;
  const board = state.board.map((row) => [...row]);
  let lockedOut = true;
  for (const [cx, cy] of pieceCells(a.type, a.rot)) {
    const by = a.y + cy;
    if (by >= 0) board[by][a.x + cx] = a.type;
    if (by >= HIDDEN) lockedOut = false;
  }
  const kept = board.filter((row) => row.some((cell) => !cell));
  const cleared = ROWS - kept.length;
  const nextBoard = [...Array.from({ length: cleared }, () => Array(COLS).fill(null)), ...kept];

  let { score, combo, backToBack } = state;
  let lastClear = null;
  if (cleared) {
    combo += 1;
    const quad = cleared === 4;
    let points = CLEAR_POINTS[cleared] * state.level;
    if (quad && backToBack) points = Math.floor(points * 1.5);
    points += 50 * combo * state.level;
    score += points;
    backToBack = quad;
    lastClear = { lines: cleared, points, label: CLEAR_LABELS[cleared], combo, backToBack: quad && state.backToBack };
  } else {
    combo = -1;
  }
  const lines = state.lines + cleared;
  const level = Math.max(state.level, Math.floor(lines / LINES_PER_LEVEL) + 1);
  // Board emptied completely: a bonus worth chasing
  if (cleared && nextBoard.every((row) => row.every((c) => !c))) {
    score += 1000 * state.level;
    lastClear = { ...lastClear, label: "All clear!", points: lastClear.points + 1000 * state.level };
  }

  const next = takeNext({
    ...state,
    board: nextBoard,
    score,
    combo,
    backToBack,
    lines,
    level,
    lastClear,
    canHold: true,
    fallMs: 0,
    pieces: state.pieces + 1,
  });
  // Lock out: the piece came to rest entirely in the hidden rows
  return lockedOut ? { ...next, over: true } : next;
}

export function hardDrop(state) {
  if (state.over) return state;
  const d = dropDistance(state.board, state.active);
  return lock({ ...state, active: { ...state.active, y: state.active.y + d }, score: state.score + d * 2 });
}

export function softDrop(state) {
  if (state.over) return state;
  const a = state.active;
  if (!fits(state.board, a.type, a.rot, a.x, a.y + 1)) return state;
  return { ...state, active: { ...a, y: a.y + 1 }, score: state.score + 1, fallMs: 0 };
}

export function hold(state) {
  if (state.over || !state.canHold) return state;
  const current = state.active.type;
  if (state.hold) {
    const active = spawnPiece(state.hold);
    // Same rule as a new piece: with no room for it to come in, the game is over
    const over = !fits(state.board, active.type, active.rot, active.x, active.y);
    return { ...state, active, hold: current, canHold: false, fallMs: 0, over };
  }
  return { ...takeNext({ ...state, hold: current }), canHold: false, fallMs: 0 };
}

// Panic mode: push a junk row (one random gap) in from the bottom
export function addGarbage(state) {
  const gap = Math.floor(state.rng() * COLS);
  const row = Array.from({ length: COLS }, (_, x) => (x === gap ? null : "G"));
  const toppedOut = state.board[0].some(Boolean);
  const board = [...state.board.slice(1), row];
  let active = state.active;
  // The rising stack carries the falling piece up with it rather than through it
  while (!fits(board, active.type, active.rot, active.x, active.y) && active.y > -2) active = { ...active, y: active.y - 1 };
  const over = toppedOut || !fits(board, active.type, active.rot, active.x, active.y);
  return { ...state, board, active, over };
}

// Advance time: gravity, the lock delay, and Panic mode's rising rows
export function tick(state, dt) {
  if (state.over) return state;
  let s = state;
  if (s.mode === "panic") {
    const panicMs = s.panicMs + dt;
    const every = panicIntervalMs(s.level);
    s = { ...s, panicMs: panicMs % every };
    if (panicMs >= every) s = addGarbage(s);
    if (s.over) return s;
  }
  const a = s.active;
  const grounded = !fits(s.board, a.type, a.rot, a.x, a.y + 1);
  if (grounded) {
    const lockMs = a.lockMs + dt;
    if (lockMs >= LOCK_DELAY_MS) return lock(s);
    return { ...s, active: { ...a, lockMs } };
  }
  let fallMs = s.fallMs + dt;
  const every = gravityMs(s.level);
  let active = a;
  while (fallMs >= every && fits(s.board, active.type, active.rot, active.x, active.y + 1)) {
    active = { ...active, y: active.y + 1 };
    fallMs -= every;
  }
  if (!fits(s.board, active.type, active.rot, active.x, active.y + 1)) fallMs = 0;
  return { ...s, active, fallMs };
}
