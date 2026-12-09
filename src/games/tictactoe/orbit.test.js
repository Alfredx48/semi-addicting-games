import { describe, expect, it } from 'vitest';
import { cellsFromMoves, movesFromEvents } from './logic';
import { chooseOrbitMove, orbitOutcome, orbitRing, rotateBoard } from './orbit';

const board = (s) => [...s].map((c) => (c === '.' ? '' : c));

describe('orbit', () => {
	it('walks the outer ring clockwise and leaves the centre out', () => {
		expect(orbitRing(3)).toEqual([0, 1, 2, 5, 8, 7, 6, 3]);
		expect(orbitRing(4)).toHaveLength(12);
	});

	it('shifts every ring mark one step clockwise and keeps the centre', () => {
		expect(rotateBoard(board('X...O....'))).toEqual(board('.X..O....'));
		expect(rotateBoard(board('..X......'))).toEqual(board('.....X...'));
	});

	it('replays orbit events to the same board as rotateBoard', () => {
		const events = [
			{ type: 'place', index: 0, mark: 'X' },
			{ type: 'place', index: 4, mark: 'O' },
			{ type: 'orbit', size: 3 },
		];
		expect(cellsFromMoves(movesFromEvents(events), 3)).toEqual(rotateBoard(board('X...O....')));
	});

	it('calls two lines made at once by a shift a draw', () => {
		expect(orbitOutcome(board('XXXOOO...'))).toMatchObject({ player: null, simultaneous: true });
		expect(orbitOutcome(board('XXX.O.O..'))).toMatchObject({ player: 'X' });
	});

	it('takes an immediate win on hard', () => {
		expect(chooseOrbitMove(board('XX..O.O..'), 'X', 'impossible', false, () => 0)).toBe(2);
	});
});
