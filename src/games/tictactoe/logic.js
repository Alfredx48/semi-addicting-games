export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

// Returns { winner: "X" | "O", line } or { winner: "draw" } or null.
export function result(board) {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return { winner: board[a], line };
  }
  return board.every(Boolean) ? { winner: "draw" } : null;
}

const other = (p) => (p === "X" ? "O" : "X");

// Score from `me`'s point of view. Faster wins score higher.
function minimax(board, turn, me, depth) {
  const r = result(board);
  if (r) return r.winner === "draw" ? 0 : r.winner === me ? 10 - depth : depth - 10;
  const scores = [];
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    board[i] = turn;
    scores.push(minimax(board, other(turn), me, depth + 1));
    board[i] = null;
  }
  return turn === me ? Math.max(...scores) : Math.min(...scores);
}

export function bestMove(board, me) {
  let best = -Infinity;
  let moves = [];
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    const copy = [...board];
    copy[i] = me;
    const score = minimax(copy, other(me), me, 1);
    if (score > best) [best, moves] = [score, [i]];
    else if (score === best) moves.push(i);
  }
  // Break ties randomly so the computer doesn't play the same game every time.
  return moves[Math.floor(Math.random() * moves.length)];
}

// How often each level plays the perfect move instead of a random one.
export const DIFFICULTY = { easy: 0.2, medium: 0.65, impossible: 1 };

export function computerMove(board, me, level = "impossible", rng = Math.random) {
  const open = board.flatMap((v, i) => (v ? [] : [i]));
  if (!open.length) return null;
  if (rng() < DIFFICULTY[level]) return bestMove(board, me);
  return open[Math.floor(rng() * open.length)];
}
