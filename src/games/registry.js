// Every cabinet in the arcade. The homepage, the reviews form and the game
// routes are all built from this list, so adding a game starts here.
//
// status: "play" = playable now, "soon" = shows the Construction Zone.
// origin: "classic" = from the 2022 original, "portfolio" = ported from the
//         portfolio site, "new" = made for v2.
import { lazy } from "react";

export const CATEGORIES = ["Arcade", "Action", "Puzzle", "Strategy", "Classics", "Toys"];

export const GAMES = [
  {
    id: "hangman",
    title: "Hangman+",
    category: "Classics",
    origin: "classic",
    status: "play",
    badge: "hot",
    glyph: "🪢",
    colors: ["#ff5f6d", "#ffc371"],
    blurb: "The original, remastered. Pick a category, guess the word, keep the streak alive.",
    howTo: [
      "Tap letters or type them on your keyboard.",
      "Six wrong guesses and the stick figure is done for.",
      "Wins build a streak. The daily word is the same for everybody.",
    ],
    score: { label: "Best streak", order: "high" },
    component: lazy(() => import("./hangman/Hangman.jsx")),
  },
  {
    id: "tictactoe",
    title: "Tic-Tac-Toe",
    category: "Classics",
    origin: "classic",
    status: "play",
    glyph: "⭕",
    colors: ["#7f00ff", "#e100ff"],
    blurb: "Beat the AI on 3×3 to 5×5, bend the rules with Orbit and Endless, or play a friend online.",
    howTo: [
      "Get three in a row (four on 4×4 and 5×5). Play X to go first, or O to let the AI open.",
      "Orbit: the outer ring shifts clockwise after every two moves. Endless: no draws, the oldest mark fades instead.",
      "Hints shade each square by what perfect play leads to. Wins with hints or undo don't count toward your record.",
      "Play a match (first to 3 or 5), then replay or share the final board.",
      "Online: create a game and send your friend the link or the 6-letter code. Sides swap every rematch, and you can send quick reactions.",
    ],
    score: { label: "Fair wins vs. AI", order: "high" },
    component: lazy(() => import("./tictactoe/TicTacToe.jsx")),
  },
  {
    id: "snake",
    title: "Neon Snake",
    category: "Arcade",
    origin: "new",
    status: "play",
    badge: "new",
    glyph: "🐍",
    colors: ["#00f260", "#0575e6"],
    blurb: "Eat, grow, don't bite yourself. Portals and power-ups make it worse.",
    howTo: [
      "Steer with the arrow keys or WASD. On a phone, swipe the board or use the arrow pad.",
      "Red food is worth 1. Gold is worth 3, grows you more and speeds you up. Portals open at 10 points.",
      "Power-ups show up for a few seconds once you have 3 points: Slow-mo, Ghost (pass through yourself), Double points, and Shrink.",
      "Walls mode ends at the edge. Wrap mode has no walls. Each mode keeps its own best score.",
      "Space or P pauses, and switching tabs pauses too.",
    ],
    score: { label: "High score", order: "high" },
    component: lazy(() => import("./snake/Snake.jsx")),
  },
  {
    id: "brick-drop",
    title: "Brick Drop",
    category: "Puzzle",
    origin: "new",
    status: "play",
    badge: "new",
    glyph: "🧱",
    colors: ["#f7971e", "#ffd200"],
    blurb: "Stack falling bricks, clear lines, and survive Panic mode's rising junk.",
    howTo: [
      "← → move, ↑ or X rotates, Z rotates back, ↓ soft drops, Space hard drops, C holds a piece for later. P pauses.",
      "On a phone: tap the board to rotate, drag to move, flick down to drop, or use the buttons.",
      "Clear 4 lines at once for a Quad. Quads in a row and back-to-back clears pay extra. Every 10 lines is a level.",
      "Panic mode: junk rows push up from the bottom, faster every level.",
    ],
    score: { label: "High score", order: "high" },
    component: lazy(() => import("./brick-drop/BrickDrop.jsx")),
  },
  {
    id: "night-swarm",
    title: "Night Swarm",
    category: "Action",
    origin: "new",
    status: "soon",
    badge: "hot",
    glyph: "🦇",
    colors: ["#41295a", "#2f0743"],
    blurb: "Survive 15 minutes against endless swarms. Your weapons fire on their own; you choose the build.",
    howTo: [],
    score: { label: "Longest survival", order: "high" },
  },
  {
    id: "neon-ricochet",
    title: "Neon Ricochet",
    category: "Action",
    origin: "portfolio",
    status: "soon",
    glyph: "💥",
    colors: ["#ff00cc", "#333399"],
    blurb: "Bank shots off neon walls through a campaign and a boss rush.",
    howTo: [],
    score: { label: "High score", order: "high" },
  },
  {
    id: "cave-flyer",
    title: "Cave Flyer",
    category: "Arcade",
    origin: "new",
    status: "soon",
    glyph: "🚁",
    colors: ["#373b44", "#4286f4"],
    blurb: "One button. Hold to climb, let go to fall. The cave keeps getting tighter.",
    howTo: [],
    score: { label: "Best distance", order: "high" },
  },
  {
    id: "critter-launch",
    title: "Critter Launch",
    category: "Arcade",
    origin: "new",
    status: "soon",
    glyph: "🚀",
    colors: ["#56ab2f", "#a8e063"],
    blurb: "Fire a critter out of a cannon, spend the distance on upgrades, fire again.",
    howTo: [],
    score: { label: "Farthest launch", order: "high" },
  },
  {
    id: "stack-tower",
    title: "Stack Tower",
    category: "Arcade",
    origin: "new",
    status: "soon",
    glyph: "🏗️",
    colors: ["#ee0979", "#ff6a00"],
    blurb: "Drop sliding blocks on the tower. Whatever hangs over gets sliced off.",
    howTo: [],
    score: { label: "Tallest tower", order: "high" },
  },
  {
    id: "memory",
    title: "Memory Match",
    category: "Puzzle",
    origin: "portfolio",
    status: "play",
    badge: "new",
    glyph: "🃏",
    colors: ["#11998e", "#38ef7d"],
    blurb: "Flip pairs of tech logos. Classic, Drift, Time Attack and a daily board.",
    howTo: [
      "Flip two cards at a time and find every matching pair. Fewer moves means more stars.",
      "Drift: every third miss shuffles the cards you haven't matched. Time Attack: matches add 3 seconds, misses cost 1.",
      "Daily: the same board for everyone today. Keep your streak going.",
      "Peek shows every card for a second, once per game, for one star. P pauses Classic and Drift.",
    ],
    score: { label: "Boards cleared", order: "high" },
    component: lazy(() => import("./memory/MemoryGame.jsx")),
  },
  {
    id: "minefield",
    title: "Minefield",
    category: "Puzzle",
    origin: "new",
    status: "soon",
    glyph: "💣",
    colors: ["#606c88", "#3f4c6b"],
    blurb: "The number-logic sweeper, with a first click that is always safe.",
    howTo: [],
    score: { label: "Fastest clear", order: "low" },
  },
  {
    id: "type-defense",
    title: "Type Defense",
    category: "Action",
    origin: "new",
    status: "soon",
    glyph: "⌨️",
    colors: ["#cb2d3e", "#ef473a"],
    blurb: "Words fall from the sky. Type them before they land.",
    howTo: [],
    score: { label: "High score", order: "high" },
  },
  {
    id: "tower-defense",
    title: "Tower Defense Lite",
    category: "Strategy",
    origin: "new",
    status: "soon",
    glyph: "🏰",
    colors: ["#8e2de2", "#4a00e0"],
    blurb: "One winding road, three towers, twenty waves.",
    howTo: [],
    score: { label: "Waves survived", order: "high" },
  },
  {
    id: "rps-sim",
    title: "Rock Paper Scissors Sim",
    category: "Toys",
    origin: "portfolio",
    status: "soon",
    glyph: "✂️",
    colors: ["#fc4a1a", "#f7b733"],
    blurb: "Drop rocks, papers and scissors in an arena and bet on who takes over.",
    howTo: [],
    score: { label: "Correct predictions", order: "high" },
  },
  {
    id: "living-garden",
    title: "Living Garden",
    category: "Toys",
    origin: "portfolio",
    status: "soon",
    glyph: "🌱",
    colors: ["#134e5e", "#71b280"],
    blurb: "Plant cells, press play and watch Conway's Game of Life grow.",
    howTo: [],
    score: null,
  },
];

export const gameById = (id) => GAMES.find((g) => g.id === id);

// Names the 2022 reviews backend used, mapped to today's ids.
const LEGACY_IDS = { TicTacToe: "tictactoe", HangMan: "hangman", ConstructionZone: "construction-zone" };
export const normalizeGameId = (raw) => LEGACY_IDS[raw] ?? raw;

export const gameTitle = (id) =>
  id === "construction-zone" ? "Construction Zone" : gameById(id)?.title ?? id;

// Same pick for everyone on a given day.
export function gameOfTheDay(date = new Date()) {
  const playable = GAMES.filter((g) => g.status === "play");
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return playable[day % playable.length];
}
