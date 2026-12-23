# Semi-Addicting Games 2: roadmap

The 2022 original is tagged `v1-classic`. v2 was built on the `v2` branch and now
lives on `main`, which is what Netlify deploys.

## Decisions
- **Stack:** React 19, Vite and React Router 7. Plain CSS with one set of tokens
  (`src/styles/app.css`), so no page sets `body` styles any more.
- **Portfolio games:** their framework-free logic files (`logic.js`, `deck.js`,
  `engine.js`, `simulation.js`, `life.js`…) are copied as-is with their tests. Only
  the screens are rebuilt in React. `~/projects/Portfolio` is the source, except
  Living Garden, which comes from `Portfolio-overhauled` (identical to `-combined`).
- **No back end:** the site is static. Reviews (and their Supabase table) were
  removed before launch; `/reviews` now redirects to the homepage.
- **Progress:** best scores, streaks and play counts are saved in the browser.
- **Old links** (`/hangman`, `/tic_tac_toe`, `/workinprogress`) still work.
- **Unbuilt games** open the Construction Zone, cats included.

## Arcade catalog
| # | Game | Category | From | Status |
|---|------|----------|------|--------|
| 1 | Hangman+ | Classics | 2022 original, remastered | ✅ |
| 2 | Tic-Tac-Toe | Classics | 2022 original, now the full portfolio version | ✅ including Online |
| 3 | Neon Snake | Arcade | new | ✅ |
| 4 | Brick Drop | Puzzle | new | ✅ |
| 5 | Night Swarm | Action | new | ✅ |
| 6 | Neon Ricochet | Action | portfolio | ✅ |
| 7 | Memory Match | Puzzle | portfolio | ✅ |
| 8 | Rock Paper Scissors Sim | Toys | portfolio | ✅ |
| 9 | Living Garden | Toys | portfolio | ✅ |
| 10 | Cave Flyer | Arcade | new | ✅ |
| 11 | Critter Launch | Arcade | new | ✅ |
| 12 | Stack Tower | Arcade | new | ✅ |
| 13 | Minefield | Puzzle | new | ✅ |
| 14 | Type Defense | Action | new | ✅ |
| 15 | Tower Defense Lite | Strategy | new | ✅ |
| 16 | Pixel Rally | Arcade | new | ✅ including Online |

## Build order
The plan as agreed in chat; ✅ marks what's built on the `v2` branch.

1. ✅ **Foundation:** site shell, tile homepage, game frame, Hangman+, Tic-Tac-Toe, Snake.
   - Snake upgrade ✅ Walls/Wrap modes with a best score each, four power-ups (Slow-mo, Ghost,
     Double points, Shrink), sounds, touch d-pad, smooth glowing body, pause on tab switch.
   - Memory Match ✅ ported: Classic, Drift, Daily, Time Attack.
2. ✅ Hand-drawn SVG art for the original v2 tiles. (Reviews on Supabase were built, then removed.)
3. ✅ **Brick Drop:** 7 pieces, hold, ghost piece, next queue, levels, and a Panic mode with
   rising rows. Its own name and look (no "Tetris" name, logo or trade dress).
4. ✅ **Go live:** `v2` merged into `main`. Still to do: shut down the 2022 reviews server on Render.
5. ✅ **Cave Flyer, Stack Tower, Minefield**, plus the pieces every action game repeats, in
   `src/lib`: `gameLoop.js` (frame loop, pause on tab switch, sharp canvas, seeded random,
   daily seed) and `oneButton.js` (hold or tap by keyboard, mouse or touch).
6. **Night Swarm,** in two passes: first the core run ✅ (moving, weapons that fire on their own,
   enemy waves, XP gems, pick 1 of 3 upgrades), then the long-term hooks ✅ (weapon evolutions,
   bosses, unlocks bought with coins between runs).
7. **The remaining portfolio games:** Tic-Tac-Toe's extra modes (Orbit ✅, Endless ✅, Online ✅;
   Ultimate is not coming to this site), then Living Garden and Rock Paper Scissors Sim. ✅
8. **Neon Ricochet,** the largest port. ✅
9. **Type Defense, Critter Launch, Tower Defense Lite.** ✅
10. Extras: achievements page, global leaderboards.

Each game is one pull request: a logic module with tests first, then the screen, then
its registry entry flipped from `soon` to `play`.

## Develop
```bash
npm install
npm run dev     # http://localhost:5173
npm test
npm run build
```
