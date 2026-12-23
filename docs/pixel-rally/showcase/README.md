# Pixel Rally browser audit

The homepage captures use the same browser and CSS viewport sizes before and after. The first pair came from the local development server before the homepage edit. The second pair came from the local production preview. The game image is a frame captured during a Classic match.

| Viewport | Before | After | Quick start |
| --- | --- | --- | --- |
| Desktop, 1280 × 800 | [Home](desktop-before.jpg) | [Home](desktop-after.jpg) | [Single Player](desktop-tips.jpg) |
| Phone layout, 390 × 844 | [Home](mobile-before.jpg) | [Home](mobile-after.jpg) | [Single Player](mobile-tips.jpg) |

The phone layout uses a resized desktop browser. It shows desktop input hints. A coarse pointer gets second-finger instructions. The app checks dismissal in the existing local preferences. At 320 × 568 and 568 × 320 the initial tips left too little room for Local Multiplayer's power-up grid. The panel now scrolls and the grid reserves space for its controls.

## Two independent sessions

I used a regular profile and a separate incognito profile on the same machine. Both ran the local app with real PeerJS signaling, room codes and a WebRTC data channel. I logged outgoing and incoming frame fields in the browser. For delayed traffic I wrapped data channel sends with a timer in each test tab. The delays below are configured delays, not measurements of network latency. No test hooks ship in the app.

| Check | Observation |
| --- | --- |
| Readiness | With the guest in portrait the host saw a rotation message and a disabled Ready button. Returning to landscape enabled voting. The first vote alone left both in the lobby. The second started the countdown. I also started with the guest voting first in a new room. |
| Score and replay | With 100 ms added to each direction, both logs showed 0–1, the same replay sample and a new countdown with 0–1 intact. The next score was 1–1. The guest displays delayed host frames, so clocks sampled at the same wall time can differ. |
| Simultaneous effects | During live play I triggered Red Shield, Cloud Cover and Split Ball via the host's existing activation function to avoid waiting for random drops. Both logs contained the same frame with a shield on the left, cloud on the right, three balls and the same pickup total. A regression test follows the stack through a goal and replay. |
| Key release | With 180 ms added to guest sends, releasing Up returned the host's right paddle from 55 to 250. The guest had sent its old target. The fix marks releases and stops at the simulated position. In a fresh room the paddle held at 62.5 in countdown and 312.5 during play after releasing Down. These positions are examples in court units. |
| Playback input | Code review found the guest cached direction changes during replay even though the host ignored them. A regression test verifies a held key is resent on the next countdown. |
| Pause and resume | Guest Escape paused both clients. One Ready vote left them paused and two resumed the same score. |
| Production rematch | In the local build, a first-to-one game with 100 ms added each way ended 0–1 on both clients. Both recorded five pickups for the guest, the same replay sample and the same final frame. The guest saw Victory and the host saw Game Over. A rematch required both votes and fresh Ready confirmations, then restarted at 0–0. |
| Disconnect and recovery | Closing the channel returned both clients to the lobby. Rejoining the expired code produced Room not found. Creating a new room and joining with its new code worked. A lost match cannot be resumed. The lobby now explains the next step. |

To repeat, open the game in two profiles, create a room, join by code, then try the rows above. For controlled cases run `npm test -- --run src/games/pixel-rally/online.test.js src/games/pixel-rally/ready.test.jsx`. These also exercise full rooms, lost heartbeats, invalid frames, stale readiness messages and rematches. The browser check used two profiles on a single network. Cross-network NAT traversal, packet loss, physical phones and iOS background suspension remain device tests.
