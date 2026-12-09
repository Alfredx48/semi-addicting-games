# Semi-Addicting Games 2: roadmap

The 2022 original is tagged `v1-classic`. v2 lives on the `v2` branch until it
replaces `main`, which is what Netlify deploys.

## Decisions
- **Stack:** React 19, Vite and React Router 7. Plain CSS with one set of tokens
  (`src/styles/app.css`), so no page sets `body` styles any more.
- **Portfolio games:** their framework-free logic files (`logic.js`, `deck.js`,
  `engine.js`, `simulation.js`, `life.js`…) are copied as-is with their tests. Only
  the screens are rebuilt in React. `~/projects/Portfolio` is the source, except
  Living Garden, which comes from `Portfolio-overhauled` (identical to `-combined`).
- **Reviews:** still the Render json-server for now, behind `src/lib/reviews.js`.
  The next step is a Netlify Function with Netlify Blobs, so reviews survive restarts
  and no second host is needed. Only `reviews.js` changes.
- **Progress:** best scores, streaks and play counts are saved in the browser.
- **Old links** (`/hangman`, `/tic_tac_toe`, `/workinprogress`) still work.
- **Unbuilt games** open the Construction Zone, cats included.

## The 15 games
| # | Game | Category | From | Status |
|---|------|----------|------|--------|
| 1 | Hangman+ | Classics | 2022 original, remastered | ✅ |
| 2 | Tic-Tac-Toe | Classics | 2022 original + computer opponent | ✅ (portfolio modes next) |
| 3 | Neon Snake | Arcade | new | ✅ |
| 4 | Brick Drop (falling blocks) | Puzzle | new | |
| 5 | Night Swarm (bullet heaven roguelite) | Action | new | |
| 6 | Neon Ricochet | Action | portfolio | |
| 7 | Memory Match | Puzzle | portfolio | |
| 8 | Rock Paper Scissors Sim | Toys | portfolio | |
| 9 | Living Garden | Toys | portfolio | |
| 10 | Cave Flyer | Arcade | new | |
| 11 | Critter Launch | Arcade | new | |
| 12 | Stack Tower | Arcade | new | |
| 13 | Minefield | Puzzle | new | |
| 14 | Type Defense | Action | new | |
| 15 | Tower Defense Lite | Strategy | new | |

## Build order
1. **Foundation** ✅ Site shell, tile homepage, game frame, reviews, Hangman+, Tic-Tac-Toe, Snake.
2. Move the reviews backend to Netlify Blobs. Draw real art for each tile to replace the emoji.
3. **Brick Drop:** 7 pieces, hold, ghost piece, next queue, levels, and a Panic mode with
   rising rows. It gets its own name and look (no "Tetris" name, logo or trade dress).
4. **Memory Match**, then the **Tic-Tac-Toe** portfolio modes (Orbit, Ultimate, online).
5. **Night Swarm:** top-down, weapons fire on their own, XP gems, pick 1 of 3 upgrades
   per level, weapon evolutions, a boss every 5 minutes, 15-minute runs, and permanent
   unlocks bought with coins between runs. Canvas with object pooling.
6. Cave Flyer, Stack Tower, Minefield (quick wins).
7. Neon Ricochet, Rock Paper Scissors Sim, Living Garden (ports).
8. Critter Launch, Type Defense, Tower Defense Lite.
9. Extras: achievements page, global leaderboards (needs the new backend).

Each game is one pull request: a logic module with tests first, then the screen, then
its registry entry flipped from `soon` to `play`.

## Develop
```bash
npm install
npm run dev     # http://localhost:5173
npm test
npm run build
```
