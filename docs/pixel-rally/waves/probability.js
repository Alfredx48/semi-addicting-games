// Run as a standalone Node process. Use the production Match reset and wave
// functions, including placement. Reset the PRNG for each independent stream.
import { Match } from "../../../src/games/pixel-rally/engine";
import { powers, items } from "../../../src/games/pixel-rally/powers";
import { C } from "../../../src/games/pixel-rally/config";
import { clearPath, wave, spacing } from "../../../src/games/pixel-rally/distribution";
function sample(opening) {
  const metrics = { rejected: 0, failed: 0, invalid: 0, left: 0, right: 0, collected: 0 };
  const sizes = Array(14).fill(0);
  const rows = Object.fromEntries(
    powers.map((d) => [
      d.id,
      { name: d.name, target: d.chance * 100, hits: 0, gaps: 0, intervals: 0, consecutive: 0, duplicates: 0 },
    ]),
  );
  const seeds = [381, 917, 2291, 94379];
  for (let seed of seeds) {
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const g = new Match(
      "local",
      { enabled: Object.keys(rows), target: 5, reduced: true },
      () => {},
      () => {},
    );
    const last = {};
    for (let j = 0; j < 25000; j++) {
      if (!opening) {
        g.clock += C.waveSeconds;
        const b = g.balls[0];
        Object.assign(b, {
          x: 130 + 740 * Math.random(),
          y: 40 + 420 * Math.random(),
          dx: Math.random() > 0.5 ? 1 : -1,
          dy: 0,
          speed: 490 + 600 * Math.random(),
        });
      }
      wave(g, opening ? 3 : 0, metrics);
      const n = g.items.length;
      sizes[n]++;
      for (const [index, o] of g.items.entries()) {
        const r = rows[o.id],
          prev = last[o.id];
        if (prev === j) r.duplicates++;
        else {
          r.hits++;
          if (prev != null) {
            r.gaps += j - prev;
            r.intervals++;
            if (prev === j - 1) r.consecutive++;
          }
        }
        last[o.id] = j;
        metrics[o.x < 500 ? "left" : "right"]++;
        if (
          o.x < 150 ||
          o.x > 850 ||
          o.y < 45 ||
          o.y > 455 ||
          !clearPath(g.balls[0], o.x, o.y) ||
          g.items.slice(0, index).some((a) => Math.hypot(a.x - o.x, a.y - o.y) < spacing(n))
        )
          metrics.invalid++;
      }
      if (!opening) {
        // Exercise actual pickup collection on a horizontal sweep between refreshes.
        const b = g.balls[0];
        g.clock += 0.25;
        for (let k = 0; k < 48; k++) {
          b.x = 100 + 17 * k;
          items(g, b, C.step);
        }
        metrics.collected += n - g.items.length;
        g.balls = [g.ball()];
        g.long = 0;
        g.particles = [];
        for (const p of g.players) {
          for (const d of powers) p[d.id] = 0;
          p.queue = [];
          p.curve = false;
        }
      }
    }
  }
  const count = sizes.reduce((a, b) => a + b);
  const summary = Object.values(rows).map((r) => ({
    ...r,
    measured: (r.hits / count) * 100,
    delta: (r.hits / count) * 100 - r.target,
    meanInterval: r.gaps / r.intervals,
    repeatPercent: (r.consecutive / r.intervals) * 100,
  }));
  let cumulative = 0;
  return {
    opening,
    seeds,
    count,
    mean: sizes.reduce((s, v, i) => s + i * v, 0) / count,
    median: sizes.findIndex((v) => (cumulative += v) >= count / 2),
    min: sizes.findIndex(Boolean),
    max: sizes.findLastIndex(Boolean),
    sizes,
    sparse: ((sizes[2] + sizes[3]) / count) * 100,
    crowded: ((sizes[12] + sizes[13]) / count) * 100,
    ...metrics,
    summary,
  };
}
console.log(JSON.stringify([sample(true), sample(false)], null, 2));
