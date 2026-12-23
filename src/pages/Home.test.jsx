// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it } from "vitest";
import { CATEGORIES, GAMES, gameOfTheDay } from "../games/registry";
import { getPlays } from "../lib/progress";
import { save } from "../lib/storage";
import Home from "./Home";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it("features the new lineup only in All and keeps every cabinet, daily pick and play count", () => {
  const catalog = GAMES.map((game) => game.id);
  const daily = gameOfTheDay().id;
  const plays = { hangman: 7, memory: 4 };
  save("plays", plays);
  const { container } = render(<MemoryRouter><Home /></MemoryRouter>);
  const tiles = () => Array.from(container.querySelectorAll(".grid .tile"), (tile) => tile.pathname.split("/").pop());
  const all = tiles();
  expect(all.slice(0, 10)).toEqual([
    "pixel-rally", "night-swarm", "tower-defense", "neon-ricochet", "critter-launch",
    "rps-sim", "tictactoe", "cave-flyer", "brick-drop", "snake",
  ]);
  expect([...all].sort()).toEqual([...catalog].sort());
  for (const category of CATEGORIES) {
    fireEvent.click(screen.getByRole("button", { name: category }));
    expect(tiles()).toEqual(GAMES.filter((game) => game.category === category).map((game) => game.id));
  }
  fireEvent.click(screen.getByRole("button", { name: "All" }));
  expect(tiles()).toEqual(all);
  expect(GAMES.map((game) => game.id)).toEqual(catalog);
  expect(gameOfTheDay().id).toBe(daily);
  expect(container.querySelector(".flagship a").pathname).toBe("/play/pixel-rally");
  expect(container.querySelector(".most-played a").pathname).toBe("/play/hangman");
  expect(getPlays()).toEqual(plays);
});
