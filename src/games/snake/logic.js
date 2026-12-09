export const SIZE = 20;
export const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const PORTAL_SCORE = 10; // portals open once you reach this score

const same = (a, b) => a.x === b.x && a.y === b.y;
const isReverse = (a, b) => a.x === -b.x && a.y === -b.y;

function emptyCell(state, rng) {
  const taken = [...state.snake, ...(state.portals ?? [])];
  if (state.food) taken.push(state.food);
  const free = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) if (!taken.some((c) => c.x === x && c.y === y)) free.push({ x, y });
  return free[Math.floor(rng() * free.length)];
}

function spawnFood(state, rng) {
  const cell = emptyCell({ ...state, food: null }, rng);
  return { ...cell, gold: rng() < 0.18 };
}

export function newGame(rng = Math.random) {
  const mid = Math.floor(SIZE / 2);
  const state = {
    snake: [{ x: mid, y: mid }, { x: mid - 1, y: mid }, { x: mid - 2, y: mid }],
    dir: DIRS.right,
    queue: [],
    food: null,
    portals: null,
    score: 0,
    speedBoost: 0,
    alive: true,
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

export function tickMs(state) {
  return Math.max(55, 130 - state.score * 1.5 - state.speedBoost * 6);
}

export function step(state, rng = Math.random) {
  if (!state.alive) return state;
  const [dir, ...queue] = state.queue.length ? state.queue : [state.dir];
  let head = { x: state.snake[0].x + dir.x, y: state.snake[0].y + dir.y };

  if (state.portals) {
    const [a, b] = state.portals;
    if (same(head, a)) head = { x: b.x + dir.x, y: b.y + dir.y };
    else if (same(head, b)) head = { x: a.x + dir.x, y: a.y + dir.y };
  }

  const eating = same(head, state.food);
  const body = eating ? state.snake : state.snake.slice(0, -1);
  const outside = head.x < 0 || head.y < 0 || head.x >= SIZE || head.y >= SIZE;
  if (outside || body.some((c) => same(c, head))) return { ...state, dir, queue, alive: false };

  const snake = [head, ...state.snake];
  if (!eating) snake.pop();
  let next = { ...state, snake, dir, queue };

  if (eating) {
    next.score += state.food.gold ? 3 : 1;
    if (state.food.gold) next.speedBoost += 1;
    // Grow two extra segments for gold.
    if (state.food.gold) next.snake = [...snake, snake.at(-1), snake.at(-1)];
    if (!next.portals && next.score >= PORTAL_SCORE) {
      const a = emptyCell(next, rng);
      const b = emptyCell({ ...next, portals: [a] }, rng);
      next.portals = [a, b];
    }
    next.food = spawnFood(next, rng);
  }
  return next;
}
