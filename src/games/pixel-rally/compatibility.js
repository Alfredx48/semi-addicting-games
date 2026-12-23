import { C } from "./config";
export const attacks = ["boom", "corner", "curve", "rush", "zig", "power", "rocket", "stun", "slow"];
export const defensive = ["shield", "arm", "sticky", "swords"];
export const hostile = ["shrink", "cloud", "flash", "ice", "dark", "moving"];
export const environment = ["cloud", "dark", "moving", "flash", "long"];
export const multi = ["fake", "split", "swarm", "mega"];
const offense = ["corner", "power", "rocket", "stun"];
const impairment = ["ice", "stun", "rocket"];
export function protectedPlayer(p) {
  return Boolean(p.ice || p.stun || p.broken || p.recovery);
}
const counted = [...defensive, ...hostile, "stun", "broken", "magnet"];
export function activeCount(g) {
  let n = +!!g.long + +g.balls.some((b) => b.extra);
  for (const [i, p] of g.players.entries()) {
    if (p.fire || g.balls.some((b) => (b.fireOwner ?? b.owner) === i && b.fire)) n++;
    for (const k of counted) if (p[k]) n++;
  }
  for (const b of g.balls) if (!b.mini && !b.fake && (b.shot || b.big || b.r < C.radius)) n++;
  return n;
}
// Keep blocked objects on the table. Only bank ball shots that can be
// delivered on a later return. Recheck eligibility when draining the queue.
export function decision(g, b, id, queued = false) {
  const p = g.players[b.owner],
    q = g.players[1 - b.owner];
  if ((b.shot === "zig" && attacks.includes(id)) || (b.stickyShot && id === "rush")) return "leave";
  if (id === "shrink" && q.shrink) return "leave";
  if (id === "curve" && p.curve) return "leave";
  if (multi.includes(id) && g.balls.some((o) => o.extra)) return "leave";
  if (environment.includes(id) && (g.long || g.players.some((side) => environment.some((k) => side[k]))))
    return "leave";
  if (defensive.includes(id) && defensive.some((k) => p[k])) return "leave";
  if (id === "magnet" && p.magnet) return "leave";
  if (
    impairment.includes(id) &&
    (protectedPlayer(q) || g.balls.some((o) => o.owner === b.owner && impairment.includes(o.shot)))
  )
    return "leave";
  if ((id === "big" || id === "tiny") && (b.shot || b.big || b.r !== C.radius)) return "leave";
  const major =
    p.fire ||
    g.balls.some(
      (o) =>
        (o.owner === b.owner && offense.includes(o.shot)) || ((o.fireOwner ?? o.owner) === b.owner && o.fire),
    );
  if (id === "fire" && major) return "leave";
  // A second live Decoy also duplicates the current size effect.
  const slots = id === "fake" && (b.big || b.r < C.radius) ? 2 : 1;
  if (activeCount(g) + slots > C.maxEffects) return "leave";
  if (
    attacks.includes(id) &&
    (b.shot || b.hold || b.big || b.r !== C.radius || (offense.includes(id) && major))
  ) {
    if (!queued && p.queue.length < C.maxQueue && !p.queue.includes(id)) return "queue";
    return "leave";
  }
  return "apply";
}
