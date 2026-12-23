import { afterEach, expect, it, vi } from "vitest";
import { synth } from "./audio";
import { menu, tracks, duration } from "./music/scores";
import { arrange, intensity, jingle } from "./music/arrange";
import { playlist } from "./music/player";
import { studio } from "./music/studio";

vi.mock("./music/studio", () => ({ studio: vi.fn() }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function setup(overrides = {}) {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const prefs = {
    music: true,
    musicVolume: 0.35,
    sound: false,
    soundVolume: 0.65,
    shuffle: false,
    ...overrides,
  };
  const start = vi.fn(),
    close = vi.fn(async () => {}),
    channels = new Set();
  const param = () => ({
    value: 0,
    cancelAndHoldAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const gain = () => ({ gain: param(), connect: vi.fn() });
  class Context {
    state = "running";
    close = close;
    get currentTime() {
      return Date.now() / 1000;
    }
    suspend = vi.fn(async () => {
      this.state = "suspended";
    });
    resume = vi.fn(async () => {
      this.state = "running";
      this.onstatechange();
    });
    createOscillator() {
      return { frequency: {}, connect: (g) => g, start, stop: vi.fn() };
    }
    createGain = gain;
  }
  const mix = {
    master: gain(),
    duck: gain(),
    play: vi.fn(),
    channel: vi.fn(() => {
      const bus = { dry: gain(), wet: gain(), delayed: gain() };
      channels.add(bus);
      return bus;
    }),
    dispose: vi.fn((bus) => channels.delete(bus)),
  };
  studio.mockReturnValue(mix);
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("window", { AudioContext: Context });
  const audio = synth(prefs);
  audio.unlock();
  const g = { phase: "play", score: [0, 0], target: 5, hits: 0, totals: [{ returns: 0 }, { returns: 0 }] };
  return { prefs, start, close, audio, m: audio.music, mix, channels, g, ctx: studio.mock.calls.at(-1)?.[0] };
}
it("separates music, effects and mute and closes audio on exit", () => {
  const { prefs, start, close, audio, mix, channels } = setup();
  audio.unlock();
  audio.sound("tick");
  expect(start).not.toHaveBeenCalled();
  expect(mix.play).toHaveBeenCalled();
  expect(studio).toHaveBeenCalledOnce();
  const count = mix.play.mock.calls.length;
  prefs.music = false;
  audio.music.update();
  prefs.sound = true;
  audio.sound("hit");
  vi.advanceTimersByTime(600);
  expect(start).toHaveBeenCalledTimes(2);
  expect(mix.play).toHaveBeenCalledTimes(count);
  expect(channels.size).toBe(0);
  prefs.soundVolume = 0;
  audio.sound("goal");
  expect(start).toHaveBeenCalledTimes(2);
  prefs.music = true;
  audio.music.update();
  expect(mix.play.mock.calls.length).toBeGreaterThan(count);
  audio.close();
  expect(close).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
it("uses four-track shuffle bags without replacing or repeating a track", () => {
  const deck = playlist({ shuffle: true }, () => 0.61);
  let prev;
  for (let n = 0; n < 12; n++) {
    const songs = tracks.map(() => deck.start());
    expect(songs[0]).not.toBe(prev);
    expect(new Set(songs)).toEqual(new Set(tracks));
    prev = songs[3];
  }
});
it("honors a preferred opening and navigates history while avoiding consecutive rematches", () => {
  const deck = playlist({ preferred: "sunset", shuffle: false });
  expect(deck.start()).toBe(tracks[2]);
  const second = deck.start();
  expect(second).not.toBe(tracks[2]);
  expect(deck.previous()).toBe(tracks[2]);
  expect(deck.next()).toBe(second);
});
it.each([menu, ...tracks])("validates every bar, note and section of $name", (score) => {
  expect(duration(score)).toBeGreaterThanOrEqual(score === menu ? 60 : 90);
  expect(duration(score)).toBeLessThanOrEqual(score === menu ? 90 : 120);
  expect(new Set(score.sections.map((s) => s.melody.join())).size).toBe(score.sections.length);
  for (const part of score.sections) {
    expect(part.changes.length).toBe(8);
    expect(part.melody.length).toBe(8);
    for (const m of part.melody) expect(m).toMatch(/^[1-9a-d.-]{8}$/);
  }
  for (let i = 0; i < score.sections.length * 32; i++) {
    const events = arrange(score, i, 3, true);
    if (
      !events.every(
        (e) =>
          Number.isFinite(e.midi + e.velocity + e.offset + e.beats) &&
          e.offset >= 0 &&
          e.offset < 1 &&
          e.beats > 0 &&
          e.velocity > 0,
      )
    )
      throw Error("Invalid beat " + i);
  }
});
it("distinguishes harmony, lead, bass, drums and hooks across the playlist", () => {
  for (const field of [
    (t) => t.sections.map((s) => s.changes).join(),
    (t) => t.lead,
    (t) => t.bassLine.join(),
    (t) => t.kicks.join(),
    (t) => t.sections[1].melody.join(),
  ]) {
    expect(new Set(tracks.map(field)).size).toBe(4);
  }
});
it("adds distinct beat-aligned layers without changing tempo or lead", () => {
  expect([0, 7, 8, 14, 15, 24, 25, 60].map(intensity)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  for (const score of tracks) {
    const bar = (tier, point = false) => [32, 33, 34, 35].flatMap((n) => arrange(score, n, tier, point));
    const count = (tier, voice, point) => bar(tier, point).filter((e) => e.voice === voice).length;
    expect(count(1, "shaker")).toBeGreaterThan(count(0, "shaker"));
    expect(count(2, "bell")).toBeGreaterThan(count(1, "bell"));
    expect(count(3, "tom")).toBeGreaterThan(count(2, "tom"));
    expect(count(3, "tension", true)).toBeGreaterThan(0);
    expect(bar(3, true).filter((e) => e.voice === score.lead)).toEqual(
      bar(0).filter((e) => e.voice === score.lead),
    );
  }
});
it("fades both sends and dry output, keeps the playhead through goals, pauses and settings", () => {
  const { m, mix, g, channels, audio } = setup();
  const [old] = channels;
  m.scene("play", g);
  expect(m.track()).toBe(tracks[0]);
  for (const node of Object.values(old))
    expect(node.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 0.52);
  vi.advanceTimersByTime(1300);
  expect(channels.size).toBe(1);
  const [song] = channels;
  m.scene("pause", g);
  m.scene("settings", g);
  m.scene("play", g);
  m.duck("hit");
  m.duck("hit");
  expect(mix.duck.gain.cancelAndHoldAtTime).toHaveBeenCalledOnce();
  m.duck("goal");
  expect(mix.duck.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(1, 2.23);
  g.phase = "goal";
  m.follow(g);
  vi.advanceTimersByTime(1300);
  expect([...channels]).toEqual([song]);
  audio.close();
});
it("keeps guest thresholds relative to the most recent countdown", () => {
  const { m, mix, g, audio } = setup();
  m.scene("play", g);
  g.guest = true;
  g.phase = "count";
  g.totals[0].returns = 50;
  m.follow(g);
  mix.play.mockClear();
  g.phase = "play";
  m.follow(g);
  vi.advanceTimersByTime(800);
  const voices = () => mix.play.mock.calls.map((c) => c[1].voice);
  expect(voices()).not.toContain("bell");
  g.totals[1].returns = 15;
  g.score[1] = 4;
  m.follow(g);
  vi.advanceTimersByTime(600);
  expect(voices()).toContain("bell");
  expect(voices()).toContain("tension");
  audio.close();
});
it.each([true, false])("plays one result cadence then a quieter menu (won = %s)", (won) => {
  const { audio, m, g, mix, channels } = setup();
  m.scene("play", g);
  mix.play.mockClear();
  m.scene("results", g, won);
  m.scene("results", g, won);
  expect(mix.play.mock.calls.map((c) => c[1])).toEqual(jingle(won).events);
  vi.advanceTimersByTime(5500);
  expect(channels.size).toBe(1);
  expect(mix.play.mock.calls.at(-1)[3]).toBe(menu.bpm);
  expect(mix.master.gain.linearRampToValueAtTime.mock.calls.at(-1)[0]).toBeLessThan(0.1);
  audio.close();
});
it("suspends in the background and recovers from interruption on user input", () => {
  const { ctx, mix, audio } = setup();
  document.hidden = true;
  audio.visibility();
  const n = mix.play.mock.calls.length;
  vi.advanceTimersByTime(4000);
  expect(mix.play.mock.calls.length).toBe(n);
  expect(ctx.suspend).toHaveBeenCalledOnce();
  document.hidden = false;
  audio.visibility();
  ctx.state = "interrupted";
  audio.unlock();
  expect(ctx.resume).toHaveBeenCalledTimes(2);
  audio.close();
});
it("bounds channel lifetimes on rapid rematches and returns to the selected song after preview", () => {
  const { m, g, channels, audio, prefs } = setup();
  for (let i = 0; i < 100; i++) {
    const fresh = { ...g };
    m.scene("play", fresh);
    vi.advanceTimersByTime(70);
    expect(channels.size).toBeLessThanOrEqual(2);
  }
  m.scene("play", g);
  const selected = m.track();
  prefs.preferred = "velocity";
  m.scene("settings", g);
  m.preview();
  expect(m.track()).toBe(tracks[3]);
  m.scene("pause", g);
  expect(m.track()).toBe(selected);
  vi.advanceTimersByTime(600);
  expect(channels.size).toBe(1);
  audio.close();
  expect(channels.size).toBe(0);
});
it("advances through long matches on the absolute audio grid without accumulating timer error", () => {
  const { m, g, mix, audio, channels } = setup();
  m.scene("play", g);
  mix.play.mockClear();
  vi.advanceTimersByTime(20 * 60 * 1000);
  const scheduled = [...new Map(mix.play.mock.calls.map(([bus, , time, bpm]) => [bus, bpm])).entries()];
  expect(scheduled.length).toBeGreaterThan(10);
  for (const [bus, bpm] of scheduled) {
    const beats = [...new Set(mix.play.mock.calls.filter((c) => c[0] === bus).map((c) => c[2]))];
    for (const [i, t] of beats.entries())
      if (Math.abs(t - beats[0] - (i * 60) / bpm) > 1e-7) throw Error("drift");
  }
  expect(channels.size).toBeLessThanOrEqual(2);
  audio.close();
  expect(vi.getTimerCount()).toBe(0);
});

it("plays both notes of each quick score step and respects muted effects", () => {
  const { audio, start, prefs } = setup({ sound: true });
  audio.sound("repeatPress");
  expect(start.mock.calls).toEqual([[0], [0.022]]);
  vi.advanceTimersByTime(85);
  audio.sound("repeatPress");
  expect(start).toHaveBeenCalledTimes(4);
  prefs.sound = false;
  vi.advanceTimersByTime(85);
  audio.sound("repeatPress");
  expect(start).toHaveBeenCalledTimes(4);
  audio.close();
});
