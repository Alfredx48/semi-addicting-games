import { C } from "./config";
export const attacks = ["boom", "corner", "curve", "rush", "zig", "power", "rocket", "stun", "slow"];
export const defensive = ["shield", "arm", "sticky", "swords"];
export const hostile = ["shrink", "cloud", "flash", "ice", "dark", "moving"];
export const multi = ["fake", "split", "swarm", "mega"];
const impairment = ["ice", "stun", "rocket"];
export function protectedPlayer(p) {
  return Boolean(p.ice || p.stun || p.broken || p.recovery);
}
const counted = [...defensive, ...hostile, "stun", "broken", "magnet"];
// Diagnostics only. One player’s effects never consume another player’s slots.
export function activeCount(g) {
  let n = +!!g.long + +g.balls.some((b) => b.extra);
  for (const [i, p] of g.players.entries()) {
    if (p.fire || g.balls.some((b) => (b.fireOwner ?? b.owner) === i && b.fire)) n++;
    for (const k of counted) if (p[k]) n++;
  }
  for (const b of g.balls) {
    if (b.mini || b.fake) continue;
    if (b.shot) n++;
    if (b.big || b.r < C.radius) n++;
  }
  return n;
}

// An icon can affect the collecting paddle, its rival, the court, or this ball.
// Only prevent a duplicate on the actual recipient.
export function decision(g, b, id, queued = false) {
  const p = g.players[b.owner],
    q = g.players[1 - b.owner];
  if (b.fake || b.mini || b.shot === "rush") return "leave";
  if (b.stickyShot && id === "rush") return "leave";
  if (b.shot === "zig" && attacks.includes(id)) return "leave";
  if (hostile.includes(id) && q[id]) return "leave";
  if (defensive.includes(id) && p[id]) return "leave";

  // A volley or split has one lifecycle and a single scoring ball at the end.
  if (multi.includes(id) && (g.volleyBall || g.balls.some((o) => o.extra))) return "leave";
  // Don't chain loss of control, including two disabling shots from a split.
  if (
    impairment.includes(id) &&
    (protectedPlayer(q) || g.balls.some((o) => o.owner === b.owner && impairment.includes(o.shot)))
  )
    return "leave";

  switch (id) {
    case "long":
      return g.long ? "leave" : "apply";
    case "magnet":
      return p.magnet ? "leave" : "apply";
    case "big":
      return b.big ? "leave" : "apply";
    case "tiny":
      return b.r < C.radius ? "leave" : "apply";
    case "fire":
      return p.fire || g.balls.some((o) => o.fire && (o.fireOwner ?? o.owner) === b.owner)
        ? "leave"
        : "apply";
    case "curve":
      if (p.curve) return "leave";
      break;
  }

  // Only one trajectory controller can steer a ball at once. Size, stored
  // Fireball charges and a fiery trail do not occupy that controller.
  if (attacks.includes(id) && (b.shot || b.hold)) {
    if (!queued && p.queue.length < C.maxQueue && !p.queue.includes(id)) return "queue";
    return "leave";
  }
  return "apply";
}
