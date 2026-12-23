# Semi-Addicting Games

[![Arcade checks](https://github.com/Alfredx48/semi-addicting-games/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/Alfredx48/semi-addicting-games/actions/workflows/check.yml)

[Open the arcade](https://semi-addicting-games.netlify.app/) · [Play Pixel Rally](https://semi-addicting-games.netlify.app/play/pixel-rally) · [Hangman+](https://semi-addicting-games.netlify.app/play/hangman) · [Tic-Tac-Toe](https://semi-addicting-games.netlify.app/play/tictactoe)

A browser arcade with 16 playable games inspired by the Flash sites we grew up on. No accounts or downloads required.

## Pixel Rally

[![Pixel Rally's neon court during a Classic match](public/pixel-rally-gameplay.jpg)](https://semi-addicting-games.netlify.app/play/pixel-rally)

Defend your net, time a boost and send the ball past your opponent. Play against the CPU, share a screen or invite a friend online. The last player to hit the ball collects the icons it touches. There are 28 power-ups. Compatible effects stack, while conflicting shots can wait for a later return.

| Single Player | Instant replay |
| --- | --- |
| ![Mode selection and quick controls](docs/pixel-rally/showcase/desktop-tips.jpg) | ![Replay camera following a shot toward the pink net](docs/pixel-rally/showcase/replay.jpg) |

### How the arcade works

- **Routing and discovery** — [The registry](src/games/registry.js) supplies the catalog, category filters and lazy game components. React Router opens the selected game. Pixel Rally uses its own fullscreen interface. Vite generates a separate HTML entry for direct links so social crawlers receive the game image, title and canonical URL without executing JavaScript.
- **Simulation and rendering** — [Match](src/games/pixel-rally/engine.js) advances in fixed 1/120-second steps. [Physics](src/games/pixel-rally/physics.js) resolves paddle and goal contacts in court coordinates. The renderer projects that state onto an angled canvas. [Compatibility rules](src/games/pixel-rally/compatibility.js) decide whether a pickup applies, waits or stays on court.
- **Online synchronization** — [Room setup](src/games/pixel-rally/useRoom.js) tracks both screens and requires two Ready votes for each start or resume. The host runs physics and random pickup rolls. The guest sends input changes over a reliable WebRTC data channel. [Snapshots](src/games/pixel-rally/online.js) carry positions, scores, effects and statistics. The host throttles ordinary frames to at most 30 per second, sends phase changes immediately when possible and skips intermediate frames under backpressure. The guest validates incoming state before applying it.
- **Instant replay** — [A circular history buffer](src/games/pixel-rally/history.js) samples every other simulation step, including ball trails and net impact. The camera reads earlier frames in slow motion. Online, the host streams the selected frames so the guest sees the same goal without simulating the shot again.
- **Offline and audio** — A [service worker](src/sw.js) precaches the build for solo and same-device play. The [original soundtrack](docs/pixel-rally/soundtrack/README.md) uses Web Audio synthesis and adds layers during longer rallies.

### Original school project

Alfred, Cameron and John built the first version together in 2022 as a Phase 1 school project. The [original source and history](https://github.com/Alfredx48/semi-addicting-games/tree/v1-classic) show John's Hangman implementation, Cameron's homepage, styling and Tic-Tac-Toe work, and Alfred's initial app setup, reviews, Tic-Tac-Toe fixes and deployment routing. The 2026 rebuild expanded that arcade. The [roadmap](ROADMAP.md) tracks the games and their origins.

### Development and tests

```bash
npm ci
npm run dev
npm test -- --run
npm run build
npm run preview
```

Vitest covers game rules across the arcade. Pixel Rally tests include solid paddle contacts, scoring, power-up combinations, replay history, audio scheduling, button holds, room state and disconnects. The catalog tests compare the documented counts with the game and power definitions. See the [two-session audit and desktop/mobile comparisons](docs/pixel-rally/showcase/README.md) for manual checks and limitations.

Use Node 22.12+ and npm from the project root.
Open [Pixel Rally](http://localhost:5173/play/pixel-rally) or select it on the arcade home page.
Use the port Vite prints if 5173 is busy. The game runs entirely in the browser.
Preferences and Classic / Local setup share the local storage key `rally-v1`.

### Play

- Slide one finger vertically anywhere on the court. Keep it down and tap with a second finger as the ball hits your paddle. In local play each player uses their own half.
- Solo accepts mouse movement, W/S or arrows. Boost with click or Space. In local matches use W/S and D on the left, and ↑/↓ and ← on the right. Escape pauses or resumes.
- Pass the ball through the net. The rest of the wall is solid. The player serving owns pickups until the first return. Set Disable All for a plain match. Endless uses all items and advances after each first-to-five win.
- Pickups refresh every 6.5 seconds of play. Paddle Shrink shortens the opposing paddle for five seconds. Consecutive timed front returns add 2.5% per extra hit, capped at 20%. A missed front return window or goal breaks the streak. Immersive Mode starts on by default for touch-first devices. Pause and open Settings to change it. Saved choices take priority. Colored combo badges show each streak. The bar under each timed power shows its remaining duration.
- Results compare each player separately. Shot speed uses court units per second. Longest rally counts returns. Endless totals cover the entire run.

### Test on iPhone from WSL

1. Connect both devices to the same trusted private Wi-Fi. In the project run `npm run dev -- --host 0.0.0.0` only while testing. This listens on all available interfaces. Do not forward this port through your router.
2. In Windows PowerShell run `ipconfig`. Find the active Wi-Fi adapter's IPv4 address. In Safari open `http://<Windows-Wi-Fi-IPv4>:5173/play/pixel-rally` with the address and Vite's actual port. The phone's localhost points to the phone.
3. WSL 2 NAT can make the server reachable on Windows localhost but inaccessible from another device. Try WSL mirrored networking where available, or run Vite in a separate Windows checkout with Windows Node. Network isolation and Windows or Hyper-V firewall policy can still block access. No firewall changes are made by this project.
4. Turn off portrait lock and rotate sideways. Try steering, boosting, simultaneous local play, audio after a tap, and rotating mid-rally. Returning to landscape should leave the match paused. Check Safari with its toolbar both open and collapsed. Stop Vite with Ctrl+C afterward.

### Build and deploy

Run `npm test -- --run` for the whole arcade or `npm test -- --run src/games/pixel-rally` for this game.
Run `npm run build`, then `npm run preview` to check the production bundle.
Deploy the repository as a Vite project with build command `npm run build` and output folder `dist`.
Netlify uses the existing `netlify.toml` fallback. On other hosts rewrite `/play/pixel-rally` to `/pixel-rally.html` before falling back to `/index.html` for other client-side routes. Check a direct reload of `/play/pixel-rally` after deployment.

### Tune or extend the game

Files are under `src/games/pixel-rally/`.

- `config.js` controls logical dimensions, half-heights of goals and paddles, return angles, ball speed, boost timing, difficulty rows and effect limits. Times use seconds. Distances use court units. The AI rows specify reaction interval, paddle speed, aiming error, boost probability and mistake probability.
- `physics.js` handles CPU prediction, movement, posts and paddle contacts. `engine.js` owns match phases, boost timing, collisions between effects and the fixed-step simulation. `history.js` stores snapshots for playback.
- Add a row to `powers.js` with a unique ID, color, duration, help text, optional speed and count. Set its wave probability in `config.js`. Draw its 24×24 poses in `sprites.js`. Register the appropriate effect group in `compatibility.js` and implement activation, updates and expiry. Add visuals in `render.js` and a behavioral assertion in `engine.test.js`. Setup and help read the same list. Use Enable All to include new entries in saved configurations.
- Change team colors in `config.js`, menu colors and motion in `rally.css`, bitmap controls in `PixelRally.jsx`, and the procedural skyline in `landscape.js`. The bundled Press Start 2P font is covered by the adjacent SIL Open Font License. `audio.js` synthesizes music and effects.

### Rally timing and camera

The opening speed is 490 court units per second. A straight serve takes about 0.84 seconds to reach the paddle face. Each ordinary return gains 5% speed until the cap. Paddle edges allow banks up to 80 degrees. Boost accepts a tap within 120 ms before or after contact. A missed tap starts a 650 ms cooldown.

`projection.js` maps the logical court to the angled view and inverts vertical position for mouse steering. Touch uses relative movement. The replay stores up to three seconds of snapshots at 60 Hz, including net impact. Playback runs at half speed for up to 3.5 seconds and holds the last frame for 350 ms. Settings can limit replays to winning goals or turn them off. Adjust the replay settings in `config.js`. [Court](docs/pixel-rally/game.png) · [Goal replay](docs/pixel-rally/replay.png)

### Pixel Rally online rooms

On the first device, choose **Online Multiplayer → Create Room**, select the score and power-ups, and confirm **Create Room**. Share the six-character code or use **Copy invite link**. On the second device, enter the code under **Online Multiplayer**, or open the invite, then choose **Join Room**. The host selects **Start Match**. Turn both screens to landscape and tap **Ready** on each.

The host controls the cyan left paddle and the friend controls the pink right paddle. Both use solo controls across their own screen. Either player can pause or skip a replay. Both must agree to resume or rematch. The host controls the replay setting and runs the simulation.

No account or application server is required. The online option uses PeerJS for signaling and a direct WebRTC data channel for game frames and inputs. Share the code only with your intended opponent. The first friend to join takes the second seat. Keep both tabs open. If a phone suspends the connection or someone leaves, create a new room. Networks that block direct WebRTC connections may prevent joining. Local multiplayer still works offline.

### Install Pixel Rally and play offline

Open `/play/pixel-rally` on the production HTTPS site. On iPhone, use Safari’s **Share → Add to Home Screen**, enable **Open as Web App** if offered and tap **Add**. On Android or desktop, choose **Install app** or the browser’s install option. The Pixel Rally icon starts the game directly without rejoining a room. Installing from the arcade homepage still creates the arcade shortcut.

Open the installed app once while connected and wait for **Offline ready**. Classic, Endless and same-device Local Multiplayer then work without a connection. Online rooms require internet. Clearing site data or device storage eviction can remove downloaded files. Reopen online to cache them again. The fullscreen button uses the browser’s Fullscreen API where supported. On iPhone, launch from the Home Screen to hide the address bar.

To test locally use `npm run build` and `npm run preview` on localhost. Service workers require HTTPS on a phone, so use a trusted HTTPS host or tunnel instead of a LAN HTTP address. Temporary tunnel URLs change when restarted. Use a stable HTTPS address for a lasting installation and updates.
