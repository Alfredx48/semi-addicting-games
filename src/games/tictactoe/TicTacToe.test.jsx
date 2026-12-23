// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import TicTacToe from './TicTacToe';

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.useRealTimers();
	localStorage.clear();
});

it('switches the AI and hints with the rules while keeping the selected difficulty', () => {
	vi.useFakeTimers();
	vi.spyOn(Math, 'random').mockReturnValue(0);
	render(<MemoryRouter><TicTacToe onScore={vi.fn()} /></MemoryRouter>);
	const select = name => fireEvent.click(screen.getByRole('radio', { name }));
	select('Impossible');
	select('Endless');
	expect(screen.getByRole('radio', { name: 'Perfect' }).getAttribute('aria-checked')).toBe('true');
	fireEvent.click(screen.getByRole('button', { name: /Hints/ }));
	expect(screen.getByLabelText(/Row 2, column 2: empty, leads to a win/)).toBeTruthy();
	select('Play O');
	act(() => vi.advanceTimersByTime(750));
	expect(screen.getByLabelText('Row 2, column 2: X')).toBeTruthy();
	select('Classic');
	expect(screen.getByRole('radio', { name: 'Impossible' }).getAttribute('aria-checked')).toBe('true');
	act(() => vi.advanceTimersByTime(750));
	expect(screen.getByLabelText('Row 1, column 1: X')).toBeTruthy();
});
