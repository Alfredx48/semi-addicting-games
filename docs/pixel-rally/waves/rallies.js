// Bundle with esbuild and run in an isolated Node process. No browser or audio.
import { paddleHalf, rear, front } from "../../../src/games/pixel-rally/physics";
import { Match } from "../../../src/games/pixel-rally/engine";
import { C } from "../../../src/games/pixel-rally/config";
import { powers, tuning } from "../../../src/games/pixel-rally/powers";
import { activeCount } from "../../../src/games/pixel-rally/compatibility";
const noop = () => {};
const mean = (a) => a.reduce((s, n) => s + n, 0) / a.length;
const median = (a) => {
  a.sort((x, y) => x - y);
  return (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};
function monitor() {
  const metrics = {
    invalid: 0,
    overlaps: 0,
    tunnels: 0,
    peak: 0,
    traps: 0,
    rearGoals: 0,
    wrongScores: 0,
    duplicateScores: 0,
    effectFailures: 0,
  };
  const tracks = new WeakMap();
  function check(g) {
    if (
      !g.balls.length ||
      g.balls.length > C.maxBalls ||
      g.players.some(
        (p) => p.queue.length > C.maxQueue + C.pickupLimit || !!p.ice + !!p.stun + !!p.broken > 1,
      ) ||
      g.balls.some(
        (b) => (b.big && b.r !== tuning.big) || (b.mini && !b.defended && b.dx * (1 - 2 * b.origin) < 0),
      )
    )
      metrics.effectFailures++;
    for (const b of g.balls) {
      if (
        ![b.x, b.y, b.dx, b.dy, b.speed, b.r].every(Number.isFinite) ||
        b.speed > C.max ||
        Math.abs(Math.hypot(b.dx, b.dy) - 1) > 1e-5
      )
        metrics.invalid++;
      metrics.peak = Math.max(metrics.peak, b.speed);
      if (b.fake || b.hold || b.shot === "corner" || g.phase !== "play") {
        tracks.delete(b);
        continue;
      }
      const i = +(b.x > g.w / 2),
        p = g.players[i],
        x = i ? g.w - b.x : b.x;
      const h = paddleHalf(p),
        dy = Math.abs(b.y - p.y) - h,
        back = rear(g);
      const old = tracks.get(b);
      if (Math.hypot(Math.max(0, x - front, back - x), Math.max(0, dy)) < b.r - 0.001) metrics.overlaps++;
      if (
        old &&
        old.i === i &&
        dy <= 0 &&
        old.dy <= 0 &&
        ((old.x <= back && x >= front) || (old.x >= front && x <= back))
      )
        metrics.tunnels++;
      const ticks = x < front && dy < b.r ? (old?.ticks || 0) + 1 : 0;
      if (ticks === 600) metrics.traps++;
      tracks.set(b, { i, x, dy, ticks });
    }
  }
  function goal(g, before) {
    if (g.stats.goals !== before + 1 || g.score[0] + g.score[1] !== g.stats.goals) metrics.duplicateScores++;
    if (g.balls[0].rearHits && g.balls[0].rearSide === g.side) metrics.rearGoals++;
    if (g.score[1 - g.side] !== g.totals[1 - g.side].goals || g.side !== +(g.balls[0].x > g.w / 2))
      metrics.wrongScores++;
  }
  return { metrics, check, goal };
}
function run(enabled, rounds = 500) {
  let impaired = 0,
    shrunken = 0;
  const audit = monitor();
  let seed = 45261;
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const counts = Object.fromEntries(powers.map((d) => [d.id, 0]));
  const g = new Match(
    "classic",
    {
      target: 1000,
      cpu: 1,
      enabled:
        enabled === "restricted"
          ? ["slow", "shrink", "split", "ice", "fire", "sticky"]
          : enabled
            ? Object.keys(counts)
            : [],
      replay: false,
    },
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
  for (let round = 0; round < rounds; round++) {
    if (round) g.reset();
    g.clock += 3;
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
      const before = g.items.slice(),
        prior = g.waves;
      for (const p of g.players) {
        if (p.stun || p.ice || p.broken) impaired++;
        if (p.shrink) shrunken++;
      }
      g.step();
      audit.check(g);
      if (g.waves === prior) for (const item of before) if (!g.items.includes(item)) counts[item.id]++;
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
    audit.goal(g, round);
    if (duplicate) duplicates++;
    const b = g.balls[0];
    if ((ticks - (direction.get(b.id)?.start ?? ticks)) * C.step < 0.3) shortWindow++;
    if (g.players[g.side].stun || g.players[g.side].ice) locked++;
    lengths.push(ticks * C.step);
    returns.push(g.hits);
  }
  return {
    ...audit.metrics,
    enabled,
    impairedPerPlayer: (impaired * C.step) / rounds / 2,
    shrinkPerPlayer: (shrunken * C.step) / rounds / 2,
    waves: g.waves / rounds,
    combo: Math.max(...g.totals.map((t) => t.bestCombo)),
    rallies: g.stats.rallies,
    meanSeconds: mean(lengths),
    medianSeconds: median(lengths),
    meanReturns: mean(returns),
    medianReturns: median(returns),
    pickups: g.stats.pickups / lengths.length,
    duplicates,
    maxEffects,
    invalid: audit.metrics.invalid + invalid,
    over60: lengths.filter((t) => t > 60).length,
    shortWindow,
    locked,
    score: g.score,
    counts,
  };
}
function stress(shrink = false) {
  const audit = monitor();
  const g = new Match("local", { target: 5000, enabled: [], replay: false }, noop, noop);
  let cases = 0,
    escapes = 0,
    goals = 0,
    timeout = 0,
    peakSeconds = 0;
  for (const i of [0, 1])
    for (const r of [6, 14, 21, 30])
      for (const speed of [155, 490, 930, 1580])
        for (const y of [55, 90, 130, 166, 180, 250, 320, 334, 370, 410, 445])
          for (const dy of [0, 0.01, -0.01, 0.45, -0.45])
            for (const move of [false, true]) {
              g.reset();
              g.clock += 3;
              g.phase = "play";
              cases++;
              const p = g.players[i],
                b = g.balls[0];
              if (shrink) p.shrink = cases % 3 === 0 ? 0.2 : 4;
              p.y = y;
              p.target = move ? 500 - y : y;
              Object.assign(b, {
                x: i ? g.w - r - 1 : r + 1,
                y,
                dx: (i ? -1 : 1) * Math.sqrt(1 - dy * dy),
                dy,
                base: speed,
                speed,
                r,
                big: r === 30 ? 3.75 : 0,
              });
              let ticks = 0;
              while (ticks++ < 1200) {
                g.step();
                audit.check(g);
                if (g.phase === "goal") {
                  audit.goal(g, goals);
                  goals++;
                  break;
                }
                if ((i ? g.w - b.x : b.x) > front + b.r) {
                  escapes++;
                  break;
                }
              }
              if (ticks > 1200) timeout++;
              peakSeconds = Math.max(peakSeconds, ticks * C.step);
            }
  return { ...audit.metrics, shrink, cases, escapes, goals, timeout, peakSeconds };
}
console.log(JSON.stringify([run(true), run(false), run("restricted", 250), stress(), stress(true)], null, 2));
