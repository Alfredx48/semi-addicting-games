# Pixel Rally power-up comparison

I played [Cloud Rally](https://playcloudrally.com/) in guest Classic mode, including isolated Decoy, Mega Swarm and Power Shot rounds and a mixed selection. I compared Cloud Rally’s guide for its 27 powers with Pixel Rally’s simulation, renderer and controls. Pixel Rally also has Split Ball. The table covers the shared powers. Live observations are identified separately below. Guide rules alone cannot establish exact trajectories or internal thresholds.

## What worked well in play

- **Counterplay feels rewarding.** Decoy made two threats visible at once. The guide promises a three-return advantage for saving both. Mega Swarm temporarily doubled my defending paddle and turned the blocked red shots into a counterattack. Making the original ball disappear kept the volley readable.
- **A warning is useful when the direction changes.** A Power Shot headed back toward the opposite end paused with a shrinking ring and a dotted aim line. Those cues made the reversal understandable before the shot left. Pixel Rally now uses both cues.
- **The court teaches the rules.** Matching projectile colors, linked paddle segments and a clear return to one ball made it easier to follow the effect without reading a timer. Pixel Rally now uses these visual cues in its own pixel art.
- **One-power practice is cleaner.** I saw one pickup per wave in isolated rounds. Pixel Rally still places two when only one type is selected. I preserved its existing distribution and rarity settings.

## Rules checked

| Power | Pixel Rally behavior |
| --- | --- |
| Boomerang | Reverses repeatedly for up to 2.5 seconds. |
| Cloud Cover | Hides the opposing goal for five seconds while keeping the paddle visible. |
| Corner Shot | Recalls for half a second and fires at 2.145× toward the post farther from the launch paddle. |
| Curve Kick | Bends at 1.04× and stores a second kick with a ball marker on the paddle. |
| Decoy | Both balls can score. Blocking both distinct balls leaves one live return and grants three returns with a longer paddle. |
| Fireball | Three 1.5× returns. Picking it up with a Giant Ball gives that shot an immediate boost instead. |
| Flashbang | The 1.5-second flash covers only the human player’s half when the CPU collects it. A blinded CPU stops updating its prediction without flashing the human screen. Local play covers the target half and online play covers the targeted device’s court. Reduced effects soften the veil. |
| Freezer | Locks movement for one second. |
| Giant Ball | Enlarges for 3.75 seconds without a speed change. |
| Hamster Rush | Erratic 1.25× movement for 1.4 seconds, skips pickups and preserves the combo on paddle contact. |
| Knuckleball | Darts until a wall or return. Conflicting steering pickups stay on the court. |
| Lights Out | Dims one half for five seconds, suppressing trails, flame effects and bright shot sprites there. |
| Long Court | Extends to double length and scales all ball speeds up to 1.5× for ten seconds. |
| Magnet | Draws the current wave to the collecting ball. Incompatible effects wait for eligible returns by the original collector and expire at the rally boundary. |
| Mega Swarm | Ten tiny projectiles, linked defending paddle during the incoming volley, up to 2.5 seconds. |
| Moving Goal | Moves the posts and scoring opening together for 12 seconds. |
| Paddle Shrink | Reduces length by 46% for five seconds. |
| Power Shot | Enlarges and fires at 1.75×. Reversals, repeated banks, slow approaches and close banks get a half-second warning. |
| Red Shield | Five-second curved guard follows paddle size. A timed contact produces a red 1.65× shot. |
| Robot Arm | Tracks misses behind the paddle for ten seconds and returns interceptions at 1.5×. |
| RPG / Rocket | A wall disarms the rocket. A block leaves the existing short, controllable paddle for two seconds. |
| Sticky Paddle | Four-second catch window, immediate aim, manual release from 0.6 seconds or automatic launch at three seconds. The shot skips Hamster Rush. |
| Stun Grenade | A block stuns for 2.5 seconds unless the defender times a boost. |
| Swarm | Five half-size shots for up to 2.5 seconds. Both volleys lose shots on wall contact and require a defender block for a return. |
| Tiny Ball | Shrinks until a paddle return. |
| Turtle | Switches directly from 32% to 150% of incoming speed after 1.5 seconds, until returned. |
| Twin Swords | Five-second blades reach behind the paddle and slice at 1.5×. |

## Combining pickups

In guest Classic rounds I saw Red Shield and Cloud Cover together, an RPG launch with Fireball charges still on the paddle, and a Giant Ball shrink on a Tiny Ball pickup. The reference guide does not specify a global cap or a general queue length.

Pixel Rally now evaluates each pickup against the ball and intended recipient. There is no shared effect limit. Independent timers overlap, including defenses on one paddle and the same effect on opposite sides. The latest size pickup wins. Fireball charges do not block special shots. Sticky can catch on the shield while automatic sword and arm saves still return immediately.

Conflicting shots can wait for two later returns. Magnet can reserve a larger wave. Nested multiball, repeated incapacitation and duplicate timed effects on the same target remain restricted. Hamster Rush ignores pickups, Knuckleball skips steering changes and Sticky launches bypass Hamster Rush. These are Pixel Rally’s rules where exact reference behavior remains uncertain.

## Limits of the comparison

Decoy growth of 50%, Sticky’s 2.145× launch, the volley spread, blade reach and numerical Power Shot warning thresholds are tuning choices. A final surviving blocked projectile resumes ordinary play. If a volley vanishes entirely, the fallback resumes from center. These details need further side-by-side play. Pixel Rally retains its speed ceiling, impairment recovery, separate three-ball Split Ball, retro art and existing spawn probabilities. No reference code or artwork was imported.
