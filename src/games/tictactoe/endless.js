import { emptyCells, getOutcome, LINES } from './logic.js';

// A single digit per live square, oldest first. Clears only remove a prefix,
// so marks always alternate and the newest belongs to the opponent. We can
// solve every position from the perspective of X to move, regardless of color.
const transforms = Array.from({ length: 8 }, (_, symmetry) =>
	Array.from({ length: 9 }, (_, i) => {
		let row = Math.floor(i / 3), col = i % 3;
		if (symmetry & 1) [row, col] = [col, row];
		if (symmetry & 2) row = 2 - row;
		if (symmetry & 4) col = 2 - col;
		return String(3 * row + col);
	}),
);

function canonical(order) {
	let best = order;
	for (const transform of transforms) {
		let key = '';
		for (const index of order) key += transform[index];
		if (key < best) best = key;
	}
	return best;
}

// Endless can revisit a position. Solve the graph backwards from wins;
// a recursion depth limit or treating the first repeated board as a draw
// would miss wins that require clearing several marks.
const table = new Map();
function solve(starts) {
	const positions = new Map(), pending = [], resolved = [];
	const won = { value: -1, distance: 0 };
	const immediate = { value: 1, distance: 1, parents: [] };
	resolved.push(immediate);
	const outcomes = new Map();
	function position(order) {
		const key = canonical(order);
		if (positions.has(key)) return positions.get(key);
		const board = Array(9).fill('');
		for (let i = 0; i < key.length; i++) board[key[i]] = (key.length - i) % 2 ? 'O' : 'X';
		const layout = board.map(mark => mark || '.').join('');
		if (!outcomes.has(layout)) outcomes.set(layout, getOutcome(board, 'X'));
		const result = outcomes.get(layout);
		if (result && !result.player) {
			// The UI clears repeatedly without consuming a turn.
			const after = position(key.slice(1));
			positions.set(key, after);
			return after;
		}
		if (result) {
			positions.set(key, won);
			return won;
		}

		// If we can finish now, stop the search. Otherwise a move that
		// ignores a threat loses in two plies. Blocking one threat is at
		// least as good, even against a fork.
		let block;
		for (const line of LINES) {
			const free = line.find(i => !board[i]);
			if (free === undefined) continue;
			if (line.every(i => i === free || board[i] === 'X')) {
				positions.set(key, immediate);
				return immediate;
			}
			if (line.every(i => i === free || board[i] === 'O')) block = free;
		}
		const moves = block === undefined ? emptyCells(board) : [block];
		const node = { parents: [], value: 0, distance: 0, remaining: moves.length };
		positions.set(key, node);
		pending.push({ key, node, moves });
		return node;
	}
	for (const start of starts) position(start);
	for (const { key, node, moves } of pending) {
		for (const index of moves) position(key + index).parents.push(node);
	}

	// Breadth-first order finds the quickest forced win, or the longest
	// defense if every move loses. Unresolved cycles allow indefinite play.
	for (const child of resolved) {
		for (const parent of child.parents) {
			if (parent.value) continue;
			if (child.value === 1 && --parent.remaining > 0) continue;
			parent.value = -child.value;
			parent.distance = child.distance + 1;
			resolved.push(parent);
		}
	}
	// Keep only the answers. The graph can be collected after each search.
	for (const [key, { value, distance }] of positions) table.set(key, { value, distance });
}

function options(moves) {
	const order = moves.map(move => move.index).join('');
	const keys = Array.from({ length: 9 }, (_, index) =>
		order.includes(String(index)) ? null : canonical(order + index),
	);
	const missing = keys.filter(key => key && !table.has(key));
	if (missing.length) solve(missing);
	return keys.map((key, index) => {
		if (!key) return null;
		const child = table.get(key);
		return { index, value: -child.value, distance: child.distance + 1 };
	});
}

export function evaluateEndlessMoves(moves) {
	return options(moves).map(move => !move?.value ? null : move.value > 0 ? 'win' : 'loss');
}

export function bestEndlessMoves(moves) {
	const choices = options(moves).filter(Boolean);
	const best = Math.max(...choices.map(move => move.value));
	const tied = choices.filter(move => move.value === best);
	const distance = (best > 0 ? Math.min : Math.max)(...tied.map(move => move.distance));
	return tied.filter(move => move.distance === distance).map(move => move.index);
}

export function chooseEndlessMove(moves, random = Math.random) {
	const best = bestEndlessMoves(moves);
	return best[Math.floor(random() * best.length)] ?? null;
}
