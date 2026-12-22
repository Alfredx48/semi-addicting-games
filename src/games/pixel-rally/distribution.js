import { C, chances, clamp, random } from "./config";

const fullSize = Object.keys(chances).length;
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(random(i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
}
// Each type gets one roll. Neither previous collections nor misses carry
// over. A correction adds common types first and protects legendary rolls.
export function selectWave(pool) {
  const n = pool.length;
  if (!n) return [];
  if (n <= 3) return shuffle([...pool, ...pool.slice(0, n === 1 ? 1 : 0)]);
  const factor = n === fullSize ? 1 : Math.min(2.4, Math.sqrt(fullSize / n));
  const rolled = [],
    missed = [];
  for (const d of pool) {
    const chance = d.chance * (d.rarity === "Legendary" && n >= 10 ? 1 : factor);
    (random() < chance ? rolled : missed).push(d);
  }
  const floor = n === fullSize ? C.waveMin : n >= 10 ? 3 : 2;
  if (rolled.length < floor) {
    shuffle(missed);
    missed.sort(
      (a, b) =>
        Number(a.chance < 0.2) - Number(b.chance < 0.2) || Number(a.chance < 0.01) - Number(b.chance < 0.01),
    );
    rolled.push(...missed.slice(0, floor - rolled.length));
  }
  if (rolled.length > C.pickupLimit) {
    shuffle(rolled);
    rolled.sort((a, b) => Number(a.chance < 0.01) - Number(b.chance < 0.01));
    rolled.splice(0, rolled.length - C.pickupLimit);
  }
  return shuffle(rolled);
}
export function pickupY(o, t) {
  return o.y + (o.phase == null ? 0 : Math.sin(t * 2.8 + o.phase) * 2);
}
export function pickupScale(o, t) {
  if (o.expires == null) return 1;
  return clamp(Math.min(t - o.born, o.expires - t) / C.waveFade, 0, 1);
}
export const spacing = (n) => (n <= 3 ? 125 : n <= 8 ? C.spacing : n <= 11 ? 89 : 79);
export function clearPath(b, x, y) {
  const dx = x - b.x,
    dy = y - b.y;
  if (dx * dx + dy * dy < (C.ballClearance + b.r) ** 2) return false;
  const along = dx * b.dx + dy * b.dy;
  return (
    b.hold ||
    along < 0 ||
    along > b.speed * C.lookAhead + b.r + 24 ||
    Math.abs(dx * b.dy - dy * b.dx) > b.r + 28
  );
}
function position(g, n, metrics) {
  let best,
    score = -Infinity;
  const min = spacing(n);
  for (let j = 0; j < C.placementAttempts; j++) {
    // Keep the spacing even as Long Court returns to its default width.
    const x = (0.15 + random(0.7)) * g.w,
      y = 45 + random(C.height - 90);
    if (g.balls.some((b) => !clearPath(b, x, y))) {
      if (metrics) metrics.rejected++;
      continue;
    }
    let distance = Infinity;
    for (const o of g.items)
      distance = Math.min(distance, (((x - o.x) * C.width) / g.w) ** 2 + (y - o.y) ** 2);
    if (distance < min * min) {
      if (metrics) metrics.rejected++;
      continue;
    }
    const value = Math.min(distance, 145 ** 2) + random(12500);
    if (value > score) {
      best = { x, y };
      score = value;
    }
    if (j >= 7 && best) break;
  }
  return best;
}
export function wave(g, countdown = 0, metrics) {
  const selected = selectWave(g.pool);
  g.items = [];
  if (!selected.length) return;
  g.waves++;
  for (const d of selected) {
    const pos = position(g, selected.length, metrics);
    if (!pos) {
      if (metrics) metrics.failed++;
      continue;
    }
    g.items.push({
      ...pos,
      id: d.id,
      born: g.clock,
      expires: g.clock + countdown + C.waveSeconds,
      phase: random(Math.PI * 2),
    });
  }
}
