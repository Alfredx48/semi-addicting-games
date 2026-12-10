// Conway's Game of Life on a garden-sized board, with each cell's age kept so the
// screen can show sprouts turning into flowers. Ported from the portfolio's living
// grid and made board-size independent. A board is { rows, cols, cells, age }:
// cells is a Uint8Array of 0/1, age counts the generations a cell has lived.

export function newBoard(rows, cols) {
  return { rows, cols, cells: new Uint8Array(rows * cols), age: new Uint16Array(rows * cols) };
}

export const cellId = (board, row, col) => row * board.cols + col;

export function population(board) {
  let n = 0;
  for (const c of board.cells) n += c;
  return n;
}

export function setCell(board, row, col, alive) {
  if (row < 0 || col < 0 || row >= board.rows || col >= board.cols) return;
  const id = cellId(board, row, col);
  board.cells[id] = alive ? 1 : 0;
  board.age[id] = 0;
}

export function cloneBoard(board) {
  return { rows: board.rows, cols: board.cols, cells: board.cells.slice(), age: board.age.slice() };
}

// Cells are born with three neighbours and survive with two or three
export function nextGeneration(board, { wrap = true } = {}) {
  const { rows, cols, cells, age } = board;
  const next = newBoard(rows, cols);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let neighbours = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dy && !dx) continue;
          let r = row + dy;
          let c = col + dx;
          if (wrap) {
            r = (r + rows) % rows;
            c = (c + cols) % cols;
          } else if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
          neighbours += cells[r * cols + c];
        }
      }
      const id = row * cols + col;
      if (neighbours === 3 || (neighbours === 2 && cells[id])) {
        next.cells[id] = 1;
        next.age[id] = cells[id] ? Math.min(age[id] + 1, 60000) : 0;
      }
    }
  }
  return next;
}

// A short fingerprint of the living cells, for spotting a garden that repeats itself
export function fingerprint(board) {
  let h = 2166136261;
  for (let i = 0; i < board.cells.length; i++) {
    if (board.cells[i]) {
      h ^= i;
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}

// Patterns as [row, col] offsets
export const SHAPES = {
  glider: [[0, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
  rpentomino: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]],
  block: [[0, 0], [0, 1], [1, 0], [1, 1]],
  blinker: [[0, 0], [0, 1], [0, 2]],
  beacon: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 2], [2, 3], [3, 2], [3, 3]],
  // Gosper's glider gun: the first pattern found that grows forever
  gun: [
    [4, 0], [4, 1], [5, 0], [5, 1],
    [2, 12], [2, 13], [3, 11], [3, 15], [4, 10], [4, 16], [5, 10], [5, 14], [5, 16], [5, 17], [6, 10], [6, 16], [7, 11], [7, 15], [8, 12], [8, 13],
    [0, 24], [1, 22], [1, 24], [2, 20], [2, 21], [3, 20], [3, 21], [4, 20], [4, 21], [5, 22], [5, 24], [6, 24],
    [2, 34], [2, 35], [3, 34], [3, 35],
  ],
};

// `turned` lays the shape on its side, for boards taller than they are wide
export function stamp(board, shape, row, col, turned = false) {
  for (const [a, b] of SHAPES[shape]) {
    const [dy, dx] = turned ? [b, a] : [a, b];
    setCell(board, (row + dy) % board.rows, (col + dx) % board.cols, true);
  }
}

export const PATTERNS = ["garden", "gliders", "pulsar", "gun", "rpentomino", "random"];

export function seedPattern(board, name = "garden", { density = 0.25, random = Math.random } = {}) {
  board.cells.fill(0);
  board.age.fill(0);
  const midR = Math.floor(board.rows / 2);
  const midC = Math.floor(board.cols / 2);
  if (name === "pulsar") {
    const arms = [2, 3, 4, 8, 9, 10];
    const r0 = midR - 7;
    const c0 = midC - 7;
    for (const fixed of [0, 5, 7, 12])
      for (const axis of arms) {
        setCell(board, r0 + 1 + fixed, c0 + 1 + axis, true);
        setCell(board, r0 + 1 + axis, c0 + 1 + fixed, true);
      }
  } else if (name === "gliders") {
    for (let i = 0; i < 6; i++) stamp(board, "glider", 2 + ((i * 7) % (board.rows - 4)), 3 + i * Math.floor(board.cols / 7));
  } else if (name === "gun") {
    stamp(board, "gun", 2, 2, board.cols < 40);
  } else if (name === "rpentomino") {
    stamp(board, "rpentomino", midR - 1, midC - 1);
  } else if (name === "random") {
    for (let i = 0; i < board.cells.length; i++) board.cells[i] = random() < density ? 1 : 0;
  } else {
    // The portfolio's little garden, centred
    stamp(board, "rpentomino", midR - 2, midC - 2);
    stamp(board, "glider", midR - 6, midC + 7);
    stamp(board, "block", midR + 4, midC - 8);
    stamp(board, "blinker", midR - 5, midC - 7);
  }
  return board;
}
