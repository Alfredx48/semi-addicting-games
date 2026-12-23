import { describe, expect, it } from 'vitest';
import { bestEndlessMoves, chooseEndlessMove, evaluateEndlessMoves } from './endless';
import { cellsFromMoves, emptyCells, getOutcome, other } from './logic';

const history = order => [...order].map((index, i) => ({ index: Number(index), mark: i % 2 ? 'O' : 'X' }));

// Follow all choices the AI can make, including ties, against all human
// replies. Remember the ordered marks and turn so cycles terminate the scan.
function explore(ai, openings) {
	const seen = new Set();
	const queue = openings.map(order => ({ moves: history(order), count: order.length }));
	let longest = 0, wins = 0, repeats = 0;
	for (const { moves, count } of queue) {
		const turn = count % 2 ? 'O' : 'X';
		const cells = cellsFromMoves(moves);
		const result = getOutcome(cells, turn);
		if (result?.player) {
			if (result.player === other(ai)) throw Error('Losing AI line: ' + JSON.stringify(moves));
			longest = Math.max(longest, count);
			wins++;
			continue;
		}
		if (result) {
			queue.push({ moves: moves.slice(1), count });
			continue;
		}
		const key = turn + moves.map(m => m.index).join('');
		// For X check every path separately, so converging paths can't
		// hide a longer defense or a loop. O may need to play forever.
		if (ai === 'X' && count >= 11) throw Error('X failed to win within 11 placements');
		if (ai === 'O' && seen.has(key)) {
			repeats++;
			continue;
		}
		seen.add(key);
		const choices = ai === turn ? bestEndlessMoves(moves) : emptyCells(cells);
		if (!choices.length) throw Error('No move for ' + key);
		for (const index of choices) {
			if (cells[index] !== '') throw Error('Illegal move for ' + key);
			queue.push({ moves: [...moves, { index, mark: turn }], count: count + 1 });
		}
	}
	return { longest, wins, repeats };
}

describe('Perfect 3×3 Endless', () => {
	it('uses the order of disappearing marks even on identical boards', () => {
		const a = history('014678'), b = history('017648');
		expect(cellsFromMoves(a)).toEqual(cellsFromMoves(b));
		expect(chooseEndlessMove(a)).toBe(3);
		expect(chooseEndlessMove(b)).toBe(2);
		expect(evaluateEndlessMoves(a)[3]).toBe('win');
		expect(evaluateEndlessMoves(b)[3]).toBeNull();
	});

	it('recognizes the only winning opening and defends longest against it', () => {
		expect(bestEndlessMoves([])).toEqual([4]);
		expect(evaluateEndlessMoves([])).toEqual([null, null, null, null, 'win', null, null, null, null]);
		const center = history('4');
		expect(bestEndlessMoves(center)).toEqual([0, 2, 6, 8]);
		expect(chooseEndlessMove(center, () => 0)).toBe(0);
		expect(chooseEndlessMove(center, () => 0.999)).toBe(8);
		expect(evaluateEndlessMoves(center).filter(v => v === 'loss')).toHaveLength(8);
	});

	it('wins as X against every defense within 11 placements', () => {
		const result = explore('X', ['']);
		expect(result.longest).toBe(11);
		expect(result.wins).toBeGreaterThan(0);
	});

	it('cannot lose as O after any non-center opening, including repeated positions', () => {
		const result = explore('O', [...'01235678']);
		expect(result.repeats).toBeGreaterThan(0);
		expect(result.wins).toBeGreaterThan(0);
	});
});
