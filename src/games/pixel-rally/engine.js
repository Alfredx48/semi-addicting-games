import { comboBonus, C, random, colors } from "./config";
import { dir, movePlayers, collide, aim } from "./physics";
import { defs, powers, items, activate, timers, tuning, resetShot, updateShot } from "./powers";
import { protectedPlayer } from "./compatibility";
import { wave } from "./distribution";
import { History } from "./history";

export class Match {
  constructor(mode, options, sound, finish) {
    this.mode = mode;
    this.options = options;
    this.sound = sound;
    this.finish = finish;
    this.target = mode === "endless" ? 5 : options.target;
    this.pool = powers.filter((d) => mode === "endless" || options.enabled.includes(d.id));
    this.fxSeed = 71;
    this.serial = 0;
    this.waves = 0;
    this.totals = [0, 1].map(() => ({
      goals: 0,
      returns: 0,
      attempts: 0,
      boosts: 0,
      bestCombo: 0,
      perfect: 0,
      pickups: 0,
      saves: 0,
      fastest: 0,
      enhanced: 0,
      banks: 0,
    }));
    this.level = 1;
    this.clock = 0;
    this.stats = { longest: 0, boosts: 0, pickups: 0, rallies: 0, seconds: 0, goals: 0 };
    this.score = [0, 0];
    this.axes = [0, 0];
    this.history = new History();
    this.reset();
  }
  ball() {
    const base = C.speed * (1 + Math.min(0.55, (this.level - 1) * 0.05));
    const b = {
      id: ++this.serial,
      x: C.width / 2,
      y: C.height / 2,
      base,
      speed: base,
      bonus: 1,
      mult: 1,
      r: C.radius,
      owner: +(random() < 0.5),
      age: 0,
      trail: [],
    };
    aim(b, b.owner, (random() < 0.5 ? -1 : 1) * (0.07 + random(0.31)));
    return b;
  }
  reset() {
    this.difficulty =
      this.mode === "endless" ? Math.min(3.95, 0.55 + (this.level - 1) * 0.47) : this.options.cpu;
    this.goalY = C.height / 2;
    this.w = C.width;
    this.long = 0;
    this.hits = 0;
    this.respawn = C.waveSeconds;
    this.phase = "count";
    this.time = 3;
    this.history.clear();
    this.scorerId = undefined;
    this.replayGoal = false;
    this.players = [0, 1].map(() => ({
      y: 250,
      target: 250,
      goal: 250,
      armY: 250,
      speed: C.paddleSpeed,
      velocity: 0,
      think: 0.15,
      queue: [],
      fire: 0,
      combo: 0,
    }));
    this.volleyBall = null;
    this.balls = [this.ball()];
    this.items = [];
    this.particles = [];
    if (this.pool.length) wave(this, this.time);
    this.sound("tick");
  }
  burst(b, i, count, color = colors[i]) {
    if (this.options.motion) return;
    if (this.options.reduced) count = Math.ceil(count / 4);
    // Cosmetic settings must never change the gameplay random sequence.
    const fx = () => (this.fxSeed = (Math.imul(this.fxSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
    while (count-- && this.particles.length < 125)
      this.particles.push({
        x: b.x,
        y: b.y,
        vx: fx() * 510 - 255 + (b.dx || 0) * 180,
        vy: fx() * 510 - 255 + (b.dy || 0) * 180,
        color,
        t: 0.12 + fx() * 0.32,
      });
  }
  wall(b, post = false) {
    b.bounces = (b.bounces || 0) + 1;
    if (b.contact != null) b.bank = true;
    if (b.mini) {
      b.dead = true;
      return;
    }
    if (b.fake) return;
    if (["zig", "rocket", "stun"].includes(b.shot)) resetShot(b);
    this.sound(post ? "post" : "wall", b.speed / C.speed);
    this.burst(b, 0, 6, "#fff");
  }
  tap(i) {
    if (this.phase !== "play" || this.paused) return;
    const p = this.players[i];
    this.totals[i].attempts++;
    // Overlapping split contacts share one timing opportunity. Resolve the
    // most recent front hit before considering any older Sticky launches.
    const pending = this.balls.find(
      (b) =>
        b.id === p.pending &&
        b.owner === i &&
        !b.automatic &&
        !b.boosted &&
        b.contact != null &&
        this.clock <= p.deadline + 1e-8,
    );
    if (pending && !p.cool) return this.boost(pending, i);
    const held = this.balls.filter((b) => b.owner === i && b.hold === "sticky" && b.wait > 0);
    if (held.length) {
      const ready = (b) => b.wait <= C.stickyHold - C.stickyDelay + 1e-8;
      const caught = held.find((b) => b.boosted && ready(b)) ?? held.find(ready);
      if (caught) {
        caught.wait = 0;
        if (!caught.boosted && !p.cool) this.boost(caught, i);
      } else {
        const fresh = held.find((b) => !b.boosted && !b.autoArm && this.clock - b.contact <= C.window);
        if (fresh && !p.cool) this.boost(fresh, i);
      }
      return;
    }
    if (p.cool) return;
    p.cool = C.cooldown;
    const eligible = (b) =>
      b.owner === i &&
      this.clock - b.contact <= C.window + 1e-8 &&
      !b.boosted &&
      !b.mini &&
      !b.fake &&
      !b.autoArm;
    const recent = this.balls.find(eligible);
    if (recent) this.boost(recent, i);
    else p.tap = C.window;
  }
  boost(b, i) {
    const p = this.players[i];
    b.bonus = Math.max(b.shieldHit ? 1.65 : C.boost, b.bonus);
    // Only the pending physical front contact may extend a streak. A
    // delayed Sticky launch or an automatic defense can still boost.
    if (!b.automatic && p.pending === b.id && this.clock <= p.deadline + 1e-8) {
      p.combo++;
      p.pending = null;
      this.totals[i].bestCombo = Math.max(this.totals[i].bestCombo, p.combo);
      this.totals[i].perfect++;
      b.combo = p.combo;
      b.bonus *= 1 + comboBonus(p.combo);
    }
    b.boosted = true;
    p.boostCombo = b.combo || 0;
    p.boost = 0.48;
    p.tap = 0;
    p.cool = C.cooldown;
    if (b.stunContact && p.stun && this.clock - b.contact <= C.window) p.stun = 0;
    this.stats.boosts++;
    this.totals[i].boosts++;
    this.burst({ ...b, x: b.hitX ?? b.x, y: b.hitY ?? b.y }, i, 32 + Math.min(20, (b.combo || 0) * 3));
    this.sound("boost", 1 + comboBonus(b.combo || 0) * 2);
    if (b.combo === 5 || b.combo === 9) this.sound("milestone");
  }
  hit(b, i, sword, shieldHit = false, autoArm = false) {
    b.automatic = !!(sword || shieldHit || autoArm || b.mini);
    b.shieldHit = shieldHit;
    b.autoArm = autoArm;
    b.combo = 0;
    if (b.fake) return;
    const p = this.players[i];
    b.bounces = 0;
    b.stickyShot = false;
    if (b.mini) {
      if (i !== b.origin) b.defended = true;
    } else {
      if (p.grow) p.grow--;
      if (b.decoyTarget === i) {
        b.blocked = true;
        const prior = this.balls.find((o) => o !== b && o.decoyTarget === i && o.blocked);
        if (prior) {
          prior.dead = true;
          b.extra = b.origin = b.decoyTarget = undefined;
          b.blocked = false;
          p.grow = 3;
          p.notice = "Double save!";
          p.pulse = 1;
          p.pickup = "fake";
          p.collectX = b.x;
          p.collectY = b.y;
          p.banked = false;
          this.burst(b, i, 22, defs.fake.color);
        }
      }
    }
    if (b.shot === "rush") {
      b.owner = i;
      b.contact = undefined;
      b.bank = false;
      this.burst(b, i, 8);
      this.sound("hit");
      return;
    }
    if (!b.mini && !b.fake) {
      this.totals[i].returns++;
      if (b.onGoal) this.totals[i].saves++;
      this.hits++;
    }
    b.hitX = b.x - dir(i) * b.r;
    b.hitY = b.y;
    b.bank = false;
    b.enhanced = false;
    this.stats.longest = Math.max(this.hits, this.stats.longest);
    if (b.shot === "rocket" && !protectedPlayer(p)) p.broken = tuning.broken;
    b.stunContact = b.shot === "stun";
    if (b.stunContact && !p.tap && !protectedPlayer(p)) {
      p.stun = tuning.stun;
      this.burst(b, i, 35, "#fffa47");
    }
    resetShot(b);
    if (!b.mini) b.r = b.big ? tuning.big : C.radius;
    b.owner = i;
    b.contact = this.clock;
    b.boosted = false;
    b.base = Math.min(C.max * 0.76, b.base * C.growth);
    b.bonus = sword ? defs.swords.speed : 1;
    b.fire = !b.mini && p.fire > 0;
    b.fireOwner = b.fire ? i : undefined;
    if (b.fire) {
      p.fire--;
      b.bonus = defs.fire.speed;
    }
    this.burst(
      { x: b.hitX, y: b.hitY, dx: b.dx, dy: b.dy },
      i,
      b.fire ? 22 : 10,
      b.fire ? "#ff7222" : colors[i],
    );
    this.sound("hit", b.base / C.speed);
    p.impact = 0.13;
    if (!b.automatic) {
      if (p.pending != null && this.clock > p.deadline + 1e-8) p.combo = 0;
      p.pending = b.id;
      p.deadline = this.clock + C.window;
    }
    if (p.tap && !b.mini && !autoArm) this.boost(b, i);
    if (!b.mini) {
      // Blades and the arm return misses automatically. Sticky catches at the paddle or shield.
      if (p.sticky && !sword && !autoArm) {
        b.hold = "sticky";
        b.wait = tuning.hold;
      } else if (p.curve) {
        p.curve = false;
        b.shot = "curve";
        b.mult = defs.curve.speed;
      } else if (p.queue.length) {
        const next = p.queue.findIndex((id) => activate(this, b, id, true));
        if (next >= 0) p.queue.splice(next, 1);
      }
    }
  }
  scoreGoal(i, b) {
    if (this.phase !== "play" || b.fake) return;
    for (const p of this.players) {
      p.combo = 0;
      p.pending = null;
    }
    this.score[1 - i]++;
    this.stats.rallies++;
    this.stats.goals++;
    const scorer = this.totals[1 - i];
    scorer.goals++;
    if (b.bank && b.owner === 1 - i && !b.mini) scorer.banks++;
    this.scorerId = b.id;
    this.replayGoal =
      this.options.replay && (this.options.replay !== "winning" || this.score[1 - i] >= this.target);
    this.side = i;
    this.goalY = b.y;
    this.phase = "goal";
    this.time = C.celebration;
    this.volleyBall = null;
    for (const player of this.players) player.linked = false;
    this.balls = [b];
    this.burst(b, 1 - i, 75);
    this.sound("goal");
    if (this.replayGoal) this.history.record(this);
  }
  skip() {
    if (this.phase !== "replay" && this.phase !== "goal") return;
    const win = this.score[0] >= this.target;
    if (win || this.score[1] >= this.target) {
      if (win && this.mode === "endless") {
        this.level++;
        this.phase = "level";
        this.time = 1.65;
        this.sound("level");
        return;
      }
      this.phase = "done";
      this.sound(win || this.mode === "local" ? "win" : "lose");
      this.finish(this);
      return;
    }
    this.reset();
  }
  resolveVolley(dt) {
    const original = this.volleyBall;
    const defender = this.players[1 - original.owner];
    if (original.big) original.big = Math.max(0, original.big - dt);
    // The linked guard lasts through the incoming wave only.
    if (!this.balls.some((b) => !b.dead && !b.defended)) defender.linked = false;
    const live = this.balls.filter((b) => !b.dead);
    if (!live.length || (live.length === 1 && live[0].defended)) {
      const last = live[0] ?? this.balls.find((b) => b.defended && b.life <= 0);
      if (last) {
        Object.assign(original, {
          x: last.x,
          y: last.y,
          dx: last.dx,
          dy: last.dy,
          owner: last.owner,
          base: last.base,
        });
      } else {
        // With no surviving return, restart in open space away from the last block.
        original.x = this.w / 2;
        original.y = C.height / 2;
        const block = this.balls.find((b) => b.defended);
        if (block) original.owner = block.owner;
        aim(original, original.owner, 0.18);
      }
      original.trail = [];
      original.contact = undefined;
      original.bounces = original.rearHits = original.combo = 0;
      original.bank = original.stickyShot = original.armBlocked = false;
      original.shieldHit = original.stunContact = false;
      original.bonus = 1;
      original.fire = original.boosted = false;
      resetShot(original);
      original.r = original.big ? tuning.big : C.radius;
      this.balls = [original];
      this.volleyBall = null;
      defender.linked = false;
      collide(this, original);
    }
  }
  step(dt = C.step) {
    if (this.paused || this.phase === "done") return;
    this.clock += dt;
    for (const o of this.particles) {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.t -= dt;
    }
    if (this.particles.length) this.particles = this.particles.filter((o) => o.t > 0);
    if (this.phase !== "play") {
      this.time -= dt;
      if (this.phase === "count") {
        movePlayers(this, dt);
        if (this.time <= 0) {
          this.phase = "play";
          this.sound("serve");
        } else if (Math.ceil(this.time) !== Math.ceil(this.time + dt)) this.sound("tick");
      } else if (this.phase === "goal") {
        const elapsed = C.celebration - this.time;
        const stretch = Math.min(1, elapsed / 0.14);
        const depth =
          26 + 25 * Math.exp(-Math.max(0, elapsed - 0.14) * 6) * Math.cos(Math.max(0, elapsed - 0.14) * 19);
        this.balls[0].x = (this.side ? this.w : 0) + (this.side ? 1 : -1) * stretch * depth;
        if (this.replayGoal && ++this.history.tick % 2 === 0) this.history.record(this);
        if (this.time <= 0) {
          if (this.replayGoal) {
            this.phase = "replay";
            this.time = this.duration = this.history.duration;
          } else this.skip();
        }
      } else if (this.time <= 0) {
        if (this.phase === "level") {
          this.score = [0, 0];
          this.reset();
        } else this.skip();
      }
      return;
    }
    this.stats.seconds += dt;
    for (const p of this.players)
      if (p.pending != null && this.clock > p.deadline + 1e-8) {
        p.pending = null;
        p.combo = 0;
      }
    for (const p of this.players)
      for (const key of timers) {
        if (p[key] > 0) {
          p[key] = Math.max(0, p[key] - dt);
          if (!p[key] && ["ice", "broken", "stun"].includes(key)) p.recovery = C.recovery;
          if (!p[key] && defs[key]) {
            this.sound("expire");
            this.burst({ x: p === this.players[0] ? 60 : this.w - 60, y: p.y }, 0, 10, defs[key].color);
          }
        }
      }
    this.long = Math.max(0, this.long - dt);
    const old = this.w;
    this.w += (C.width * (this.long ? C.stretch : 1) - old) * Math.min(1, dt * 6);
    if (Math.abs(this.w - old) > 0.00001) {
      for (const o of [...this.balls, ...this.items]) o.x *= this.w / old;
      for (const b of this.balls) b.trail = b.trail.map(([x, y]) => [(x * this.w) / old, y]);
    }
    movePlayers(this, dt);
    if (this.pool.length && (this.respawn -= dt) <= 1e-9) {
      wave(this);
      this.respawn = C.waveSeconds;
    }
    for (const b of this.balls) {
      if (b.dead) continue;
      if (b.life > 0 && (b.life -= dt) <= 0) {
        b.dead = true;
        continue;
      }
      if (!updateShot(this, b, dt)) {
        items(this, b, dt);
        continue;
      }
      const travel = Math.max(Math.abs(this.players[0].velocity), Math.abs(this.players[1].velocity));
      const n = Math.ceil(((b.speed + travel) * dt) / 3);
      for (let j = 0; j < n && !b.dead; j++) {
        b.x += (b.dx * b.speed * dt) / n;
        b.y += (b.dy * b.speed * dt) / n;
        collide(this, b, dt * (1 - (j + 1) / n));
        if (b.mini && !b.defended && b.dx * dir(b.origin) < 0) b.dead = true;
        if (b.hold || this.volleyBall === b) break;
        if (this.phase !== "play") return;
      }
      if (!b.dead && this.volleyBall !== b) {
        const radius = b.r;
        items(this, b, dt);
        // A pickup can grow the ball after the last movement substep.
        if (b.r > radius) {
          collide(this, b);
          if (this.phase !== "play") return;
        }
      }
      if (Math.floor(this.clock * 120) % 2 === 0) {
        b.trail.unshift([b.x, b.y]);
        b.trail.length = Math.min(9, b.trail.length);
      }
    }
    if (this.volleyBall) {
      this.resolveVolley(dt);
      if (this.phase !== "play") return;
    }
    if (this.balls.some((b) => b.dead)) this.balls = this.balls.filter((b) => !b.dead);
    if (
      this.options.replay &&
      (this.options.replay !== "winning" || this.score.some((n) => n === this.target - 1)) &&
      ++this.history.tick % 2 === 0
    )
      this.history.record(this);
  }
}
