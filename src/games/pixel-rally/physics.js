import { C, ai, random, clamp } from "./config";
// The damage override never overwrites the underlying shrink timer.
export function paddleHalf(p) {
  const f = p.shrink ? clamp(Math.min(C.shrinkSeconds - p.shrink, p.shrink) / C.shrinkEase, 0, 1) : 0;
  const half = C.paddle * (p.linked ? 2 : p.grow ? 1.5 : 1) * (1 - (1 - C.shrinkRatio) * f);
  return p.broken ? 12 + (half - 12) * clamp(1 - p.broken / C.shrinkEase, 0, 1) : half;
}
export const dir = (i) => 1 - 2 * i;
export const face = (g, i) => (i ? g.w - C.inset : C.inset);
export function aim(b, i, angle) {
  const limit = Math.min(C.angle, Math.acos(C.minX));
  angle = clamp(angle, -limit, limit);
  b.dx = dir(i) * Math.cos(angle);
  b.dy = Math.sin(angle);
}
function projected(b, distance) {
  const h = C.height - 2 * b.r;
  const y = b.y + (distance * b.dy) / Math.abs(b.dx);
  const m = (((y - b.r) % (2 * h)) + 2 * h) % (2 * h);
  return b.r + h - Math.abs(h - m);
}
export function cpu(g, dt) {
  const p = g.players[1],
    d = g.difficulty,
    [delay, speed, error, boost, miss] = ai[Math.floor(d)];
  if (p.flash) return;
  p.think -= dt;
  if (p.think > 0) return;
  p.think = delay * (1 - 0.3 * (d % 1));
  p.speed = speed + 70 * (d % 1);
  let target = p.goal,
    best = Infinity,
    soon = Infinity;
  for (const b of g.balls) {
    if (b.dx <= 0 || b.hold) continue;
    const distance = face(g, 1) - b.x - b.r - C.depth;
    const time = distance / (b.speed * b.dx);
    if (time < 0) continue;
    const danger = Math.abs(projected(b, g.w - b.x) - p.goal) <= C.goal + b.r;
    const priority = time + (danger ? 0 : 0.12 * d);
    if (priority >= best) continue;
    best = priority;
    soon = time;
    // Unfold top and bottom bounces, then mirror into the playable interval.
    const predicted = d < 1 ? clamp(b.y + (distance * b.dy) / b.dx, 0, C.height) : projected(b, distance);
    // Aim past an off-center defender by changing the paddle contact point.
    const defender = g.players[0];
    const offset = (Math.sign(defender.y - defender.goal) * Math.min(35, d * 10) * paddleHalf(p)) / C.paddle;
    target = predicted + offset;
  }
  const fog = p.dark || p.cloud;
  p.target = target + (random(2) - 1) * (error + (fog ? 90 : 0)) + (random() < miss ? random(260) - 130 : 0);
  if (
    (soon < C.window ||
      g.balls.some((b) => b.hold === "sticky" && b.owner === 1 && b.wait <= C.stickyHold - C.stickyDelay)) &&
    random() < boost
  )
    g.tap(1);
}
export function movePlayers(g, dt) {
  if (g.mode !== "local" && g.mode !== "online" && g.phase === "play") cpu(g, dt);
  g.players.forEach((p, i) => {
    const input = g.axes[i],
      h = paddleHalf(p);
    if (input) p.target = p.y + input * p.speed * dt;
    p.target = clamp(p.target, h, C.height - h);
    const step = p.speed * dt * (p.stun || p.ice ? 0 : 1);
    let delta = clamp(p.target - p.y, -step, step);
    // Leave a sliding lane when a paddle would squeeze a ball against a rail.
    for (const b of g.balls) {
      if (!delta || b.fake || b.hold || Math.abs(b.x - face(g, i)) > C.depth + b.r) continue;
      const gap = h + 2 * b.r + 1;
      if (delta < 0 && b.y < p.y - h && b.y < 2 * b.r + Math.abs(delta))
        delta = Math.max(delta, Math.min(0, gap - p.y));
      if (delta > 0 && b.y > p.y + h && b.y > C.height - 2 * b.r - Math.abs(delta))
        delta = Math.min(delta, Math.max(0, C.height - gap - p.y));
    }
    p.y = clamp(p.y + delta, h, C.height - h);
    if (input) p.target = p.y;
    p.velocity = delta / dt;
    p.goal =
      C.height / 2 + (p.moving ? Math.sin(p.moving * 1.57) * Math.min(1, p.moving, 12 - p.moving) * 145 : 0);
    p.armY += clamp((p.arm ? g.balls[0].y : p.goal) - p.armY, -255 * dt, 255 * dt);
  });
}
// Use the same curved profile for the collision surface and the drawn shield.
export const shieldReach = (p) => paddleHalf(p) + 36;
export const shieldDepth = (offset, p) => 33 - 12 * clamp(offset / shieldReach(p), -1, 1) ** 2;
// Distances run inward from each end wall. The front never moves. Retract
// the rear bevel only when the largest live ball needs extra clearance.
export const front = C.inset + C.depth;
export function rear(g) {
  let back = C.inset - C.depth;
  for (const ball of g.balls) if (!ball.fake) back = Math.max(back, 2 * ball.r + C.rearGap);
  return back;
}
const slop = 0.05;
function paddleContact(g, b, i, remaining) {
  const p = g.players[i],
    s = dir(i),
    dist = i ? g.w - b.x : b.x;
  if (dist > front + shieldReach(p) + b.r) return false;
  const y = p.y - p.velocity * remaining,
    off = b.y - y,
    h = paddleHalf(p);
  const inbound = b.dx * s < 0;
  if (
    inbound &&
    p.shield &&
    dist >= C.inset &&
    dist <= C.inset + shieldDepth(off, p) + b.r &&
    Math.abs(off) <= shieldReach(p) + b.r
  ) {
    b.x = face(g, i) + s * (shieldDepth(off, p) + b.r + slop);
    b.onGoal = Math.abs(projected(b, dist) - p.goal) <= C.goal - b.r;
    aim(b, i, off * 0.007);
    g.hit(b, i, false, true);
    return true;
  }
  const back = rear(g);
  const u = dist - clamp(dist, back, front);
  const v = off - clamp(off, -h, h);
  const length = Math.hypot(u, v);
  if (length > b.r) {
    if (
      inbound &&
      p.swords &&
      Math.abs(off) > h &&
      Math.hypot(Math.max(0, u, C.inset - 36 - dist), Math.max(0, Math.abs(off) - h - 48)) <= b.r
    ) {
      b.onGoal = Math.abs(projected(b, dist) - p.goal) <= C.goal - b.r;
      aim(b, i, (off / (h + b.r)) * C.angle);
      g.hit(b, i, true);
      // A Tiny Ball expands on contact. Clear the blade using its outgoing size.
      if (dist >= C.inset) b.x = face(g, i) + s * (C.depth + b.r + slop);
      else if (dist > back - b.r && Math.abs(off) < h + b.r) b.y = y + Math.sign(off) * (h + b.r + slop);
      return true;
    }
    return false;
  }
  // Closest point on the rectangular body. If an effect expands around a
  // center already inside, resolve through the nearest face.
  let nx,
    ny,
    depth = b.r - length + slop;
  if (length) {
    nx = (s * u) / length;
    ny = v / length;
  } else {
    const toBack = dist - back,
      toFront = front - dist,
      toEnd = h - Math.abs(off);
    depth += Math.min(toBack, toFront, toEnd);
    if (toEnd < Math.min(toBack, toFront)) {
      nx = 0;
      ny = Math.sign(off);
    } else {
      nx = toBack < toFront ? -s : s;
      ny = 0;
    }
  }
  b.x += depth * nx;
  b.y += depth * ny;
  // Projection against a rail may undo the vertical part of a corner
  // correction. Solve the remaining circle clearance on the same side.
  if (b.y < b.r || b.y > C.height - b.r) {
    b.y = clamp(b.y, b.r, C.height - b.r);
    const gap = Math.max(0, Math.abs(b.y - y) - h);
    const clearance = Math.sqrt(Math.max(0, (b.r + slop) ** 2 - gap ** 2));
    const d = dist < (front + back) / 2 ? back - clearance : front + clearance;
    b.x = i ? g.w - d : d;
  }
  const vx = b.dx * b.speed,
    vy = b.dy * b.speed;
  let closing = vx * nx + (vy - p.velocity) * ny;
  // For an already penetrating tangent (e.g. a size change) recover
  // the incoming horizontal component at the leading corner. A ball
  // sliding flush along the cap has no penetration and gets no impulse.
  const graze = closing === 0 && inbound && dist > C.inset && dist < front && depth > slop + 1e-6;
  if (graze) closing = s * vx * Math.sqrt(Math.max(0, 1 - (v / b.r) ** 2));
  if (closing >= -1e-7) return true;
  if ((nx === s && !ny) || graze) {
    b.onGoal = Math.abs(projected(b, dist) - p.goal) <= C.goal - b.r;
    aim(b, i, (off / (h + b.r)) * C.angle + clamp(p.velocity * 0.00032, -0.28, 0.28));
    g.hit(b, i, false);
    // A tiny ball may have grown back to normal on this return.
    if (!graze) b.x = face(g, i) + s * (C.depth + b.r + slop);
    return true;
  }
  // Reflect in the paddle's moving frame, then normalize to the existing
  // shot speed so repeated contacts never compound power-up multipliers.
  const rx = vx - 2 * closing * nx,
    ry = vy - 2 * closing * ny;
  const magnitude = Math.hypot(rx, ry);
  if (magnitude > 1e-7) {
    b.dx = rx / magnitude;
    b.dy = ry / magnitude;
  } else {
    b.dx = nx;
    b.dy = ny;
  }
  b.contact = undefined;
  b.bank = false;
  if (nx * s < 0) {
    b.rearSide = i;
    b.rearHits = (b.rearHits || 0) + 1;
    // A second nearly level rebound in the same pocket needs an exit angle.
    if (b.rearHits >= 2 && Math.abs(b.dy) < C.escapeY) {
      b.dy =
        (y < h + 2 * b.r + 1
          ? 1
          : y > C.height - h - 2 * b.r - 1
            ? -1
            : Math.sign(off) || Math.sign(C.height / 2 - y) || 1) * C.escapeY;
      b.dx = -s * Math.sqrt(1 - b.dy * b.dy);
    }
  }
  if (ny && Math.abs(b.dx) < C.minX && (b.capHit === i || p.velocity)) {
    b.dx = (Math.sign(b.dx) || s) * C.minX;
    b.dy = Math.sign(b.dy) * Math.sqrt(1 - b.dx * b.dx);
  }
  b.capHit = ny ? i : null;
  if (!b.touching) {
    g.sound("wall", b.speed / C.speed);
    g.burst(b, i, 5);
  }
  b.touching = true;
  return true;
}

export function collide(g, b, remaining = 0) {
  const H = C.height;
  if (b.y < b.r || b.y > H - b.r) {
    const sign = b.y < b.r ? 1 : -1;
    b.y = clamp(b.y, b.r, H - b.r);
    if (sign * b.dy < 0) {
      b.dy *= -1;
      // A corner can send a ball almost vertically along the back wall.
      // Give the first rail bounce in that lane enough lateral travel to exit.
      // The same goes for open court, where a clipped paddle corner could leave a ball
      // bouncing up and down out of everyone's reach.
      const open = !b.fake && b.x > front + b.r && g.w - b.x > front + b.r;
      if ((b.rearHits || open) && Math.abs(b.dx) < C.minX) {
        b.dx = (Math.sign(b.dx) || dir(b.rearHits ? b.rearSide : b.owner)) * C.minX;
        b.dy = sign * Math.sqrt(1 - C.minX ** 2);
      }
      g.wall(b);
      if (b.dead) return;
    }
  }
  if (!b.fake) {
    if (b.rearHits && (b.rearSide ? g.w - b.x : b.x) > front + b.r) b.rearHits = 0;
    if (b.x > front + b.r && g.w - b.x > front + b.r) {
      b.armBlocked = false;
      b.capHit = null;
    }
    if (paddleContact(g, b, 0, remaining) || paddleContact(g, b, 1, remaining)) {
      b.y = clamp(b.y, b.r, H - b.r);
      return;
    }
    b.touching = false;
  }
  const i = +(b.dx > 0),
    p = g.players[i],
    dist = i ? g.w - b.x : b.x;
  if (dist > 20 + b.r) return;
  if (!b.fake && p.arm && !b.armBlocked && dist < 20 + b.r && Math.abs(b.y - p.armY) < 36 + b.r) {
    b.onGoal = Math.abs(projected(b, dist) - p.goal) <= C.goal - b.r;
    aim(b, i, (b.y - p.armY) * 0.012);
    g.hit(b, i, false, false, true);
    b.armBlocked = true;
    b.bonus = 1.5;
    g.burst(b, i, 32);
    return;
  }
  if (dist > b.r) return;
  const clearance = C.goal - Math.abs(b.y - p.goal);
  if (clearance >= b.r) {
    if (dist <= 0) {
      if (b.fake) b.dead = true;
      else g.scoreGoal(i, b);
    }
  } else {
    b.x = i ? g.w - b.r : b.r;
    b.dx *= -1;
    g.wall(b, Math.abs(clearance) <= b.r);
  }
}
