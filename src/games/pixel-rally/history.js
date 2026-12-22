import { C, clamp } from "./config";

// Capture every other physics tick. The final frames include the follow-through
// into the mesh. Replaying a frame never invokes movement or collision code.
export const sampleRate = 1 / (2 * C.step);
const capacity = Math.round(3 * sampleRate);
export class History {
  constructor() {
    this.clear();
  }
  clear() {
    this.frames = [];
    this.size = this.tick = this.index = 0;
  }
  record(g) {
    const copy = (a) => a.map((o) => ({ ...o }));
    this.frames[this.index] = {
      clock: g.clock,
      w: g.w,
      long: g.long,
      impact: g.phase === "goal" ? C.celebration - g.time : null,
      players: g.players.map((p) => ({ ...p, queue: p.queue.slice() })),
      items: copy(g.items),
      particles: copy(g.particles),
      balls: g.balls.map((b) => ({ ...b, trail: b.trail.slice() })),
    };
    this.index = (this.index + 1) % capacity;
    this.size = Math.min(capacity, this.size + 1);
  }
  get duration() {
    return Math.min(C.replaySeconds, (this.size - 1) / sampleRate / C.replayRate) + C.replayHold;
  }
  read(time) {
    const offset = clamp(Math.round((time - C.replayHold) * sampleRate * C.replayRate), 0, this.size - 1);
    return this.frames[(this.index + capacity - 1 - offset) % capacity];
  }
}
