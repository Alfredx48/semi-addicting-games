// Neon Snake: the rules, with no React or canvas. step() takes a state and
// returns the next one, one grid move at a time.

export const SIZE = 20;
export const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const PORTAL_SCORE = 10; // portals open once you reach this score

// Power-ups appear now and then and vanish if you don't grab them in time.
// Durations are in moves (steps), so slow-mo doesn't stretch its own timer.
export const POWERS = {
  slow: { label: "Slow-mo", moves: 45, color: "#5ec8ff" },
  ghost: { label: "Ghost", moves: 40, color: "#f6f0ff" },
  double: { label: "Double points", moves: 60, color: "#c17bff" },
  shrink: { label: "Shrink", moves: 0, color: "#ff7ac8" },
};
const POWER_KINDS = Object.keys(POWERS);
const POWER_CHANCE = 0.035; // per move, while no power-up is on the board
const POWER_LIFETIME = 70; // moves before an uncollected power-up disappears
const SHRINK_BY = 4;

const same = (a, b) => a.x === b.x && a.y === b.y;
const isReverse = (a, b) => a.x === -b.x && a.y === -b.y;

// `margin` keeps that many squares clear along every edge
function emptyCell(state, rng, margin = 0) {
  const taken = [...state.snake, ...(state.portals ?? [])];
  if (state.food) taken.push(state.food);
  if (state.power) taken.push(state.power);
  const free = [];
  for (let y = margin; y < SIZE - margin; y++)
    for (let x = margin; x < SIZE - margin; x++) if (!taken.some((c) => c.x === x && c.y === y)) free.push({ x, y });
  return free[Math.floor(rng() * free.length)];
}

function spawnFood(state, rng) {
  const cell = emptyCell({ ...state, food: null }, rng);
  return { ...cell, gold: rng() < 0.18 };
}

export function newGame({ mode = "walls", rng = Math.random } = {}) {
  const mid = Math.floor(SIZE / 2);
  const state = {
    mode, // "walls": hitting the edge ends the game; "wrap": you come out the other side
    snake: [{ x: mid, y: mid }, { x: mid - 1, y: mid }, { x: mid - 2, y: mid }],
    dir: DIRS.right,
    queue: [],
    food: null,
    power: null, // { x, y, kind, ttl }
    effects: { slow: 0, ghost: 0, double: 0 }, // moves left on each active effect
    portals: null,
    score: 0,
    speedBoost: 0,
    moves: 0,
    alive: true,
    events: [], // what happened on the last move, for sounds and pop-ups
  };
  state.food = spawnFood(state, rng);
  return state;
}

// Buffer up to two turns so quick double-taps (e.g. up then left) both land.
export function turn(state, name) {
  const want = DIRS[name];
  const last = state.queue.at(-1) ?? state.dir;
  if (!want || same(want, last) || isReverse(want, last) || state.queue.length >= 2) return state;
  return { ...state, queue: [...state.queue, want] };
}

// Milliseconds per move: faster as you score and eat gold, slower during slow-mo
export function tickMs(state) {
  const base = Math.max(55, 130 - state.score * 1.2 - state.speedBoost * 5);
  return state.effects.slow > 0 ? base * 1.8 : base;
}

export function step(state, rng = Math.random) {
  if (!state.alive) return state;
  const [dir, ...queue] = state.queue.length ? state.queue : [state.dir];
  const events = [];
  let head = { x: state.snake[0].x + dir.x, y: state.snake[0].y + dir.y };

  if (state.mode === "wrap") head = { x: (head.x + SIZE) % SIZE, y: (head.y + SIZE) % SIZE };

  if (state.portals) {
    const [a, b] = state.portals;
    const exit = same(head, a) ? b : same(head, b) ? a : null;
    if (exit) {
      head = { x: exit.x + dir.x, y: exit.y + dir.y };
      if (state.mode === "wrap") head = { x: (head.x + SIZE) % SIZE, y: (head.y + SIZE) % SIZE };
      events.push("portal");
    }
  }

  const eating = same(head, state.food);
  const body = eating ? state.snake : state.snake.slice(0, -1);
  const outside = head.x < 0 || head.y < 0 || head.x >= SIZE || head.y >= SIZE;
  const bitten = state.effects.ghost <= 0 && body.some((c) => same(c, head));
  if (outside || bitten) return { ...state, dir, queue, alive: false, events: ["die"] };

  // Effects wear off one move at a time
  const effects = Object.fromEntries(Object.entries(state.effects).map(([k, v]) => [k, Math.max(0, v - 1)]));
  for (const k of Object.keys(effects)) if (state.effects[k] > 0 && effects[k] === 0) events.push(`end:${k}`);

  let snake = [head, ...state.snake];
  if (!eating) snake.pop();
  let next = { ...state, snake, dir, queue, effects, moves: state.moves + 1, events };

  if (eating) {
    const value = (state.food.gold ? 3 : 1) * (effects.double > 0 ? 2 : 1);
    next.score += value;
    events.push(state.food.gold ? "gold" : "eat");
    next.lastGain = value;
    if (state.food.gold) {
      next.speedBoost += 1;
      next.snake = [...snake, snake.at(-1), snake.at(-1)]; // gold grows two extra segments
    }
    if (!next.portals && next.score >= PORTAL_SCORE) {
      // Off the edges, so coming out of one never means running straight into a wall
      const a = emptyCell(next, rng, 1);
      const b = emptyCell({ ...next, portals: [a] }, rng, 1);
      next.portals = [a, b];
      events.push("portals");
    }
    next.food = spawnFood(next, rng);
  }

  // Power-ups: pick one up, let one expire, or maybe spawn one
  if (next.power && same(head, next.power)) {
    const kind = next.power.kind;
    events.push(`power:${kind}`);
    next.power = null;
    if (kind === "shrink") next.snake = next.snake.slice(0, Math.max(3, next.snake.length - SHRINK_BY));
    else next.effects = { ...next.effects, [kind]: POWERS[kind].moves };
  } else if (next.power) {
    next.power = next.power.ttl <= 1 ? null : { ...next.power, ttl: next.power.ttl - 1 };
  } else if (next.score >= 3 && rng() < POWER_CHANCE) {
    const cell = emptyCell(next, rng);
    if (cell) next.power = { ...cell, kind: POWER_KINDS[Math.floor(rng() * POWER_KINDS.length)], ttl: POWER_LIFETIME };
  }

  return next;
}
