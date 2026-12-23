import { pickupY, pickupScale } from "./distribution";
import { attacks, defensive, hostile, decision, multi } from "./compatibility";
export { attacks, defensive, hostile };

import { C, random, chances, rarity } from "./config";
import { aim, dir, face } from "./physics";
// id, label, tint, seconds, description, speed, count
export const powers = [
  ["boom", "Boomerang", "ffae43", 2.5, "Reverses direction every half second."],
  ["cloud", "Cloud Cover", "c6a8ff", 5, "Clouds conceal the rival goal."],
  ["corner", "Corner Shot", "6eefff", 0.5, "Recall, aim and fire at the far post.", 2.145],
  ["curve", "Curve Kick", "6dfa99", 0, "Bend this shot and your next return.", 1.04],
  ["fake", "Decoy", "de86ff", 0, "Both balls score. Block both to grow your paddle for three returns.", 1, 1],
  ["fire", "Fireball", "ff712a", 0, "Three returns at +50%, or one immediate Giant Ball boost.", 1.5, 3],
  ["flash", "Flashbang", "fff49a", 1.5, "Blind your opponent for 1.5s."],
  ["ice", "Freezer", "80dfff", 1, "Lock the rival paddle in ice."],
  ["big", "Giant Ball", "709aff", 3.75, "Grow to a 30-unit radius, even across returns."],
  ["rush", "Hamster Rush", "ffba7c", 1.4, "Dash erratically through pickups.", 1.25],
  ["zig", "Knuckleball", "ff8b9e", 0, "Zigzag until a wall or paddle hit."],
  ["dark", "Lights Out", "b297ff", 5, "Dim the opposing half."],
  ["long", "Long Court", "2fe4d5", 10, "Double the court length and add 50% ball speed."],
  ["magnet", "Magnet", "ff5371", 1.25, "Draw in the current pickups and bank conflicting shots."],
  [
    "mega",
    "Mega Swarm",
    "ff4751",
    2.5,
    "Ten tiny shots against a linked double paddle. Walls destroy shots.",
    1,
    10,
  ],
  ["moving", "Moving Goal", "8b8cff", 12, "Send the rival goal sliding up and down."],
  [
    "shrink",
    "Paddle Shrink",
    "ff59ca",
    C.shrinkSeconds,
    "Reduce the opponent’s paddle length by 46%. Rocket damage takes precedence.",
  ],
  ["power", "Power Shot", "ff459c", 0.5, "Fire at +75%. Risky approaches give a half-second warning.", 1.75],
  [
    "shield",
    "Red Shield",
    "ff345c",
    5,
    "A curved guard follows your paddle. Boost at contact for +65% speed.",
  ],
  ["arm", "Robot Arm", "b4fb55", 10, "A mechanical arm returns misses at +50% speed."],
  ["rocket", "Rocket", "ff643f", 0.4, "Target the goal. A block shrinks the defender for 2s.", 1.4],
  [
    "sticky",
    "Sticky Paddle",
    "fb80dd",
    C.stickyWindow,
    `Catch and aim. Tap boost after ${C.stickyDelay}s to fire, or launch automatically at ${C.stickyHold}s.`,
  ],
  [
    "stun",
    "Stun Grenade",
    "9cd456",
    0.4,
    "Stun the blocking paddle for 2.5s. A timed boost defuses it.",
    1.22,
  ],
  ["swarm", "Swarm", "ffc236", 2.5, "Five half-size shots. Block to return them. Wall hits vanish.", 1, 5],
  ["tiny", "Tiny Ball", "16ffce", 0, "Shrink until paddle contact."],
  ["slow", "Turtle", "70e649", 1.5, "Slow to 32%, then surge at +50% until returned."],
  ["swords", "Twin Swords", "cb80ff", 5, "Blades cover misses behind you and return at +50%.", 1.5],
  ["split", "Split Ball", "fbcc56", 0, "Add two live balls. First goal ends the rally.", 1, 2],
].map(([id, name, color, time, description, speed = 1, count = 0]) => ({
  id,
  name,

  color: "#" + color,
  time,
  chance: chances[id],
  rarity: rarity(chances[id]),
  description,
  speed,
  count,
}));
export const defs = Object.fromEntries(powers.map((p) => [p.id, p]));
export const timers = [
  ...defensive,
  ...hostile,
  "recovery",
  "broken",
  "stun",
  "cool",
  "pulse",
  "boost",
  "tap",
  "magnet",
  "impact",
];
export const tuning = { hold: C.stickyHold, broken: 2, stun: 2.5, small: 6, big: 30, power: 21 };
function warnPower(g, b, i) {
  const distance = i ? b.x : g.w - b.x;
  return (
    b.bounces >= 2 ||
    b.dx * dir(i) < 0 ||
    Math.abs(b.dx) * b.speed < C.speed * 0.75 ||
    (b.bounces && distance < C.inset + C.speed * 0.5)
  );
}

export function activate(g, b, id, queued = false, collector) {
  const i = collector ?? b.owner,
    p = g.players[i],
    other = g.players[1 - i],
    d = defs[id];
  let action = decision(g, b, id, queued);
  // A magnet owns its wave even if the ball changes hands during the pull.
  if (
    !queued &&
    collector != null &&
    id !== "magnet" &&
    (action !== "apply" || multi.includes(id) || i !== b.owner)
  ) {
    action = p.queue.length < C.pickupLimit + C.maxQueue ? "queue" : "leave";
  }
  if (action === "leave") return false;
  if (!queued) {
    g.totals[i].pickups++;
    p.collectX = b.x;
    p.collectY = b.y;
    p.pickup = id;
    p.banked = action === "queue";
    g.stats.pickups++;
    g.burst(b, i, 18, d.color);
    const special = d.rarity === "Legendary" || d.rarity === "Epic";
    g.sound(
      special ? "rare" : "item",
      special ? (d.rarity === "Legendary" ? 1.25 : 1) : 1 + powers.indexOf(d) / 50,
    );
    p.notice = (p.banked ? "Next: " : special ? d.rarity + " " : "") + d.name;
    p.pulse = 1;
  }
  if (action === "queue") {
    p.queue.push(id);
    return true;
  }
  if (attacks.includes(id)) {
    b.shot = id;
    b.age = 0;
    b.change = 0;
    b.mult = d.speed;
    if (id === "curve") p.curve = true;
    if (id === "corner") b.trail = [];
    if (["corner", "rocket", "stun", "power"].includes(id)) {
      b.hold = id;
      b.wait = d.time;
    }
    if (id === "power") {
      if (!b.big && b.r === C.radius) b.r = tuning.power;
      b.aimY = other.goal;
      if (!warnPower(g, b, i)) {
        b.wait = 0;
        b.hold = null;
        aim(b, i, Math.atan2(other.goal - b.y, i ? b.x : g.w - b.x));
      }
    }
    if (id === "zig") aim(b, i, 0);
  } else if (defensive.includes(id) || hostile.includes(id) || id === "magnet") {
    const target = hostile.includes(id) ? other : p;
    target[id] = d.time;
    if (id === "shrink" && !g.options.motion && !g.options.reduced) {
      for (let n = 0; n < 12; n++) {
        const sign = n % 2 ? 1 : -1;
        g.particles.push({
          x: face(g, 1 - i) + (n % 3) * 6 - 6,
          y: other.y + sign * (50 + n * 2),
          vx: 0,
          vy: -sign * 160,
          color: d.color,
          t: 0.2,
        });
      }
    }
    if (id === "magnet")
      for (const item of g.items) {
        item.pulledBy = i;
        item.pullBall = b.id;
      }
  } else if (id === "long") g.long = d.time;
  else if (id === "fire") {
    if (b.big) {
      b.fire = true;
      b.fireOwner = i;
      b.bonus = Math.max(b.bonus, d.speed);
    } else p.fire = d.count;
  } else if (id === "big" || id === "tiny") {
    b.big = id === "big" ? d.time : 0;
    b.r = b.big ? tuning.big : tuning.small;
  } else if (!g.balls.some((o) => o.extra)) {
    const decoy = id === "fake",
      mini = id === "mega" || id === "swarm";
    const angle = Math.asin(b.dy);
    if (decoy) {
      b.decoyTarget = 1 - i;
      aim(b, i, angle * 0.8 - 0.16);
    }
    if (mini) {
      g.volleyBall = b;
      g.balls = [];
      other.linked = id === "mega";
    }
    for (let j = 0; j < d.count && g.balls.length < C.maxBalls; j++) {
      const copy = {
        ...g.ball(),
        owner: i,
        x: b.x,
        y: b.y,
        base: b.base,
        extra: id,
        origin: i,
        mini,
        life: d.time,
        r: mini ? (id === "mega" ? 4 : C.radius / 2) : decoy ? b.r : C.radius,
        big: decoy ? b.big : 0,
        decoyTarget: decoy ? 1 - i : undefined,
      };
      aim(
        copy,
        i,
        decoy ? angle * 0.8 + 0.16 : (j - (d.count - 1) / 2) * (mini ? 1.12 / (d.count - 1) : 0.33),
      );
      g.balls.push(copy);
    }
  }
  return true;
}
export function items(g, b, dt) {
  if (b.fake || b.mini) return;
  for (let j = g.items.length - 1; j >= 0; j--) {
    const o = g.items[j],
      dx = b.x - o.x,
      // Cosmetic motion preferences must never change a grazing pickup.
      dy = b.y - pickupY(o, g.clock),
      r = Math.hypot(dx, dy);
    // Leave a pickup on the court if no compatible slot is available.
    const size = pickupScale(o, g.clock);
    const puller = g.players[o.pulledBy];
    const pulled =
      puller?.magnet &&
      (o.pullBall === b.id || (g.balls[0] === b && !g.balls.some((ball) => ball.id === o.pullBall)));
    if (
      !pulled &&
      (size < 0.5 || b.shot === "rush" || b.hold || (o.pullBall && g.players[o.pulledBy]?.magnet))
    )
      continue;
    if (r < b.r + 20 * size || (pulled && (puller.magnet <= dt || o.expires <= g.clock + dt))) {
      if (!activate(g, b, o.id, false, pulled ? o.pulledBy : undefined)) continue;
      const credited = pulled ? puller : g.players[b.owner];
      credited.collectX = o.x;
      credited.collectY = b.y - dy;
      g.items.splice(j, 1);
      if (pulled) continue;
      break;
    }
    if (pulled) {
      const pull = Math.min(1, (dt * 2150) / r);
      o.x += dx * pull;
      o.y += dy * pull;
    }
  }
}
export function resetShot(b) {
  b.shot = null;
  b.mult = 1;
  b.age = 0;
}
export function updateShot(g, b, dt) {
  const p = g.players[b.owner],
    id = b.shot,
    d = defs[id];
  if (b.big > 0 && (b.big -= dt) <= 0) {
    b.big = 0;
    b.r = id === "power" ? tuning.power : C.radius;
    g.burst(b, b.owner, 9, defs.big.color);
    g.sound("expire");
  }
  if (b.hold) {
    if (b.hold === "corner" || b.hold === "sticky") {
      b.x = face(g, b.owner) + dir(b.owner) * (C.depth + b.r + 1);
      b.y = p.y;
    }
    const goal = g.players[1 - b.owner].goal;
    b.aimY =
      b.hold === "corner"
        ? goal + (p.y < goal ? 1 : -1) * (C.goal - 24)
        : b.hold === "sticky"
          ? goal + (p.y - C.height / 2) * 0.36
          : goal;
    if ((b.wait -= dt) > 1e-8) return false;
    aim(b, b.owner, Math.atan2(b.aimY - b.y, Math.abs((b.owner ? 0 : g.w) - b.x)));
    if (b.hold === "sticky") {
      b.stickyShot = true;
      b.bonus = defs.corner.speed * Math.max(1, b.bonus / C.boost);
    }
    b.hold = null;
    g.sound("serve");
  }
  b.age += dt;
  if (id === "boom" || id === "rush" || id === "zig" || id === "curve") {
    if (id === "curve") aim(b, +(b.dx < 0), Math.asin(b.dy) + dt * (b.dx > 0 ? 0.65 : -0.65));
    else if ((b.change -= dt) <= 0) {
      if (id === "boom") {
        b.dx *= -1;
        b.change = 0.52;
      } else {
        aim(b, +(b.dx < 0), id === "rush" ? random(2) - 1 : Math.sign(-b.dy || 1) * 0.55);
        b.change = id === "rush" ? 0.16 : 0.11;
      }
    }
  }
  if (id === "slow") b.mult = b.age + 1e-8 < d.time ? 0.32 : 1.5;
  if (d?.time && !["rocket", "stun", "power", "corner", "slow"].includes(id) && b.age >= d.time) {
    resetShot(b);
    g.sound("expire");
  }
  b.speed = Math.min(C.max, b.base * b.mult * b.bonus * (1 + (0.5 * (g.w / C.width - 1)) / (C.stretch - 1)));
  if (b.contact != null && !b.fake && !b.mini) {
    const stats = g.totals[b.owner];
    stats.fastest = Math.max(stats.fastest, b.speed);
    if (!b.enhanced && (b.shot || b.fire || b.boosted || b.bonus > 1 || b.big || b.r < C.radius)) {
      b.enhanced = true;
      stats.enhanced++;
    }
  }
  return true;
}
