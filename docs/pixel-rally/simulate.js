// Bundle with esbuild and run in an isolated Node process. No browser or audio.
import { Match } from "../../src/games/pixel-rally/engine";
import { C } from "../../src/games/pixel-rally/config";
import { powers } from "../../src/games/pixel-rally/powers";
import { activeCount } from "../../src/games/pixel-rally/compatibility";
const noop = () => {};
const mean = (a) => a.reduce((s, n) => s + n, 0) / a.length;
const median = (a) => {
  a.sort((x, y) => x - y);
  return (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};
function run(enabled) {
  let seed = 45261;
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const counts = Object.fromEntries(powers.map((d) => [d.id, 0]));
  const g = new Match(
    "classic",
    { target: 200, cpu: 1, enabled: enabled ? Object.keys(counts) : [], replay: false },
    noop,
    noop,
  );
  const lengths = [],
    returns = [];
  let duplicates = 0,
    maxEffects = 0,
    invalid = 0,
    shortWindow = 0,
    locked = 0;
  for (let round = 0; round < 120; round++) {
    if (round) g.reset();
    g.phase = "play";
    const direction = new Map();
    let ticks = 0,
      duplicate = false;
    while (g.phase === "play") {
      const p = g.players[0];
      if (ticks % 25 === 0) {
        const b = g.balls.filter((b) => b.dx < 0 && !b.hold).sort((a, b) => a.x - b.x)[0];
        p.target = (b ? b.y : p.goal) + (Math.random() - 0.5) * 104;
        if (b && b.x < 165 && Math.random() < 0.22) g.tap(0);
      }
      for (const b of g.balls) {
        const previous = direction.get(b.id);
        if (!previous || previous.right !== b.dx > 0 || b.hold)
          direction.set(b.id, { right: b.dx > 0, start: ticks });
      }
      const before = g.items.slice();
      g.step();
      for (const item of before) if (!g.items.includes(item)) counts[item.id]++;
      if (new Set(g.items.map((o) => o.id)).size !== g.items.length) duplicate = true;
      maxEffects = Math.max(maxEffects, activeCount(g));
      if (
        !g.balls.length ||
        g.balls.some(
          (b) =>
            ![b.x, b.y, b.dx, b.dy, b.speed, b.r].every(Number.isFinite) ||
            b.speed > C.max ||
            Math.abs(Math.hypot(b.dx, b.dy) - 1) > 1e-5,
        )
      )
        invalid++;
      if (++ticks > 120 * 300) throw Error("Rally exceeded five minutes");
    }
    if (duplicate) duplicates++;
    const b = g.balls[0];
    if ((ticks - (direction.get(b.id)?.start ?? ticks)) * C.step < 0.3) shortWindow++;
    if (g.players[g.side].stun || g.players[g.side].ice) locked++;
    lengths.push(ticks * C.step);
    returns.push(g.hits);
  }
  return {
    enabled,
    rallies: g.stats.rallies,
    meanSeconds: mean(lengths),
    medianSeconds: median(lengths),
    meanReturns: mean(returns),
    medianReturns: median(returns),
    pickups: g.stats.pickups / lengths.length,
    duplicates,
    maxEffects,
    invalid,
    over60: lengths.filter((t) => t > 60).length,
    shortWindow,
    locked,
    score: g.score,
    counts,
  };
}
console.log(JSON.stringify([run(true), run(false)], null, 2));
