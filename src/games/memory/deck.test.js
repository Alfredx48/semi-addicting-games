import { describe, expect, it } from 'vitest';
import { createDeck, dailyDeck, formatCountdown, formatTime, LEVELS, seededRandom, starsFor } from './deck';

describe('memory deck', () => {
	it('deals two cards of each logo, with unique ids', () => {
		const deck = createDeck(LEVELS.easy.pairs);
		expect(deck).toHaveLength(12);
		const counts = {};
		for (const card of deck) counts[card.name] = (counts[card.name] ?? 0) + 1;
		expect(Object.values(counts).every((n) => n === 2)).toBe(true);
		expect(new Set(deck.map((c) => c.id)).size).toBe(12);
	});

	it('gives everyone the same daily layout, and a different one tomorrow', () => {
		const names = (d) => d.map((c) => c.name).join();
		expect(names(dailyDeck('2026-12-09'))).toBe(names(dailyDeck('2026-12-09')));
		expect(names(dailyDeck('2026-12-09'))).not.toBe(names(dailyDeck('2026-12-10')));
	});

	it('seeds the PRNG from strings and numbers', () => {
		expect(seededRandom('a')()).toBe(seededRandom('a')());
		const r = seededRandom(42)();
		expect(r).toBeGreaterThanOrEqual(0);
		expect(r).toBeLessThan(1);
	});

	it('rates near-perfect games 3 stars', () => {
		expect(starsFor(9, 6)).toBe(3);
		expect(starsFor(12, 6)).toBe(2);
		expect(starsFor(13, 6)).toBe(1);
	});

	it('formats clocks, rounding countdowns up', () => {
		expect(formatTime(65_000)).toBe('1:05');
		expect(formatCountdown(400)).toBe('0:01');
		expect(formatCountdown(0)).toBe('0:00');
	});
});
