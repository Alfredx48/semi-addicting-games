// Minefield: the rules, with no React. A board is a flat array of cells, row by row.
// Every function returns a new board and leaves the old one alone, which keeps the
// screen simple (and undo-free, as it should be for this game).

export const LEVELS = {
  easy: { label: "Easy", rows: 9, cols: 9, mines: 10 },
  medium: { label: "Medium", rows: 16, cols: 16, mines: 40 },
  hard: { label: "Hard", rows: 16, cols: 30, mines: 99 },
};

// cell: { mine, open, flag, n } where n is the number of mines around it
export function newBoard(rows, cols, mines) {
  return {
    rows,
    cols,
    mines,
    cells: Array.from({ length: rows * cols }, () => ({ mine: false, open: false, flag: false, n: 0 })),
    laid: false, // mines are placed on the first reveal, so it's always safe
    state: "playing", // playing | won | lost
    exploded: -1, // the mine that went off
  };
}

export function neighbours(board, i) {
  const { rows, cols } = board;
  const r = Math.floor(i / cols);
  const c = i % cols;
  const out = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) out.push(rr * cols + cc);
    }
  return out;
}

// Lays the mines anywhere except the first cell and (when there's room) its neighbours,
// so the first click always opens an area rather than a lone number
export function layMines(board, safe, rng = Math.random) {
  const keepClear = new Set([safe, ...neighbours(board, safe)]);
  const total = board.rows * board.cols;
  if (total - keepClear.size < board.mines) {
    // A crowded board: only the clicked cell itself is promised
    keepClear.clear();
    keepClear.add(safe);
  }
  const spots = [];
  for (let i = 0; i < total; i++) if (!keepClear.has(i)) spots.push(i);
  // Shuffle just enough of the list to pick the mines
  for (let k = 0; k < board.mines; k++) {
    const j = k + Math.floor(rng() * (spots.length - k));
    [spots[k], spots[j]] = [spots[j], spots[k]];
  }
  const cells = board.cells.map((cell) => ({ ...cell, mine: false }));
  for (let k = 0; k < board.mines; k++) cells[spots[k]].mine = true;
  const laidBoard = { ...board, cells, laid: true };
  for (let i = 0; i < total; i++) cells[i].n = neighbours(laidBoard, i).filter((j) => cells[j].mine).length;
  return laidBoard;
}

// Opens one cell. A zero opens everything around it, spreading through the zeros.
export function reveal(board, i, rng = Math.random) {
  if (board.state !== "playing") return board;
  let b = board.laid ? board : layMines(board, i, rng);
  const cell = b.cells[i];
  if (cell.open || cell.flag) return b;
  const cells = b.cells.slice();
  if (cell.mine) {
    cells[i] = { ...cell, open: true };
    return finish({ ...b, cells, state: "lost", exploded: i });
  }
  const stack = [i];
  while (stack.length) {
    const j = stack.pop();
    const c = cells[j];
    if (c.open || c.flag) continue;
    cells[j] = { ...c, open: true };
    if (c.n === 0) for (const k of neighbours(b, j)) if (!cells[k].open && !cells[k].mine) stack.push(k);
  }
  b = { ...b, cells };
  return won(b) ? finish({ ...b, state: "won" }) : b;
}

// Clicking an open number whose flags are all placed opens the rest of its neighbours
export function chord(board, i) {
  if (board.state !== "playing") return board;
  const cell = board.cells[i];
  if (!cell.open || cell.n === 0) return board;
  const around = neighbours(board, i);
  const flags = around.filter((j) => board.cells[j].flag).length;
  if (flags !== cell.n) return board;
  let b = board;
  for (const j of around) {
    if (b.state !== "playing") break;
    if (!b.cells[j].open && !b.cells[j].flag) b = reveal(b, j);
  }
  return b;
}

export function toggleFlag(board, i) {
  if (board.state !== "playing" || board.cells[i].open) return board;
  const cells = board.cells.slice();
  cells[i] = { ...cells[i], flag: !cells[i].flag };
  return { ...board, cells };
}

export const won = (board) => board.cells.every((c) => c.mine || c.open);
export const flagsPlaced = (board) => board.cells.filter((c) => c.flag).length;
export const minesLeft = (board) => board.mines - flagsPlaced(board);

// At the end every mine is shown; a win flags them all for you
function finish(board) {
  const cells = board.cells.map((c) => (c.mine && board.state === "won" ? { ...c, flag: true } : c));
  return { ...board, cells };
}

// The same board turned on its side, squares, flags and all
export function transposeBoard(board) {
  const { rows, cols } = board;
  const turn = (i) => (i == null || i < 0 ? i : (i % cols) * rows + Math.floor(i / cols));
  const cells = [];
  board.cells.forEach((cell, i) => (cells[turn(i)] = cell));
  return { ...board, rows: cols, cols: rows, cells, exploded: turn(board.exploded) };
}

// Swaps rows and columns, so a wide board fits a tall phone screen
export function transposeLevel(level) {
  return { ...level, rows: level.cols, cols: level.rows };
}
