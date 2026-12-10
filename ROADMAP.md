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
- **Reviews:** Supabase (`public.reviews`, schema in `supabase/migrations/`), called
  from `src/lib/reviews.js` over its REST API. Row-level security lets visitors read
  and post 1–5 star reviews, and nothing else. The 2022 seed reviews were carried over.
  The site needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (see `.env.example`),
  locally in `.env.local` and in Netlify's environment variables.
- **Progress:** best scores, streaks and play counts are saved in the browser.
- **Old links** (`/hangman`, `/tic_tac_toe`, `/workinprogress`) still work.
- **Unbuilt games** open the Construction Zone, cats included.

## The 15 games
| # | Game | Category | From | Status |
|---|------|----------|------|--------|
| 1 | Hangman+ | Classics | 2022 original, remastered | ✅ |
| 2 | Tic-Tac-Toe | Classics | 2022 original, now the full portfolio version | ✅ main game (Ultimate and Online next) |
| 3 | Neon Snake | Arcade | new | ✅ |
| 4 | Brick Drop (falling blocks) | Puzzle | new | |
| 5 | Night Swarm (bullet heaven roguelite) | Action | new | ✅ core run (pass 1 of 2) |
| 6 | Neon Ricochet | Action | portfolio | ✅ |
| 7 | Memory Match | Puzzle | portfolio | |
| 8 | Rock Paper Scissors Sim | Toys | portfolio | ✅ |
| 9 | Living Garden | Toys | portfolio | ✅ |
| 10 | Cave Flyer | Arcade | new | ✅ |
| 11 | Critter Launch | Arcade | new | ✅ |
| 12 | Stack Tower | Arcade | new | ✅ |
| 13 | Minefield | Puzzle | new | ✅ |
| 14 | Type Defense | Action | new | ✅ |
| 15 | Tower Defense Lite | Strategy | new | ✅ |

## Build order
The plan as agreed in chat; ✅ marks what's built on the `v2` branch.

1. ✅ **Foundation:** site shell, tile homepage, game frame, Hangman+, Tic-Tac-Toe, Snake.
   - Snake upgrade ✅ Walls/Wrap modes with a best score each, four power-ups (Slow-mo, Ghost,
     Double points, Shrink), sounds, touch d-pad, smooth glowing body, pause on tab switch.
   - Memory Match ✅ ported: Classic, Drift, Daily, Time Attack.
2. ✅ **Reviews on Supabase** and hand-drawn SVG art for all 15 tiles.
3. ✅ **Brick Drop:** 7 pieces, hold, ghost piece, next queue, levels, and a Panic mode with
   rising rows. Its own name and look (no "Tetris" name, logo or trade dress).
4. **Go live:** merge `v2` into `main`, add the two Supabase settings in Netlify, shut down Render.
5. ✅ **Cave Flyer, Stack Tower, Minefield**, plus the pieces every action game repeats, in
   `src/lib`: `gameLoop.js` (frame loop, pause on tab switch, sharp canvas, seeded random,
   daily seed) and `oneButton.js` (hold or tap by keyboard, mouse or touch).
6. **Night Swarm,** in two passes: first the core run ✅ (moving, weapons that fire on their own,
   enemy waves, XP gems, pick 1 of 3 upgrades), then the long-term hooks (weapon evolutions,
   bosses, unlocks bought with coins between runs).
7. **The remaining portfolio games:** Tic-Tac-Toe's extra modes (Orbit ✅, Endless ✅, Online ✅;
   Ultimate is not coming to this site), then Living Garden and Rock Paper Scissors Sim.
8. **Neon Ricochet,** the largest port.
9. **Type Defense, Critter Launch, Tower Defense Lite.**
10. Extras: achievements page, global leaderboards (a `scores` table in Supabase).

Each game is one pull request: a logic module with tests first, then the screen, then
its registry entry flipped from `soon` to `play`.

## Develop
```bash
npm install
npm run dev     # http://localhost:5173
npm test
npm run build
```
