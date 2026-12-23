import { player } from "./music/player";
const notes = {
  select: [523, 784],
  press: [390, 620],
  tick: [392],
  serve: [440, 880],
  hit: [210, 340],
  wall: [155],
  post: [740, 493],
  boost: [270, 540, 810, 1080],
  milestone: [784, 1047, 1319, 1568],
  rare: [659, 988, 1319, 1976],
  item: [587, 880, 1175],
  expire: [523, 349],
  goal: [392, 523, 659, 784],
  win: [523, 659, 784, 1047, 784, 1047, 1319],
  lose: [392, 330, 247, 196, 147],
  level: [494, 659, 988],
};
export function synth(prefs, changed = () => {}) {
  let ctx;
  const music = player(prefs, changed);
  const last = {};
  function tone(freq, time, length, volume, type) {
    if (!volume || ctx.state !== "running") return;
    const oscillator = ctx.createOscillator(),
      gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = freq;
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(time);
    oscillator.stop(time + length);
  }
  function resume() {
    if (!ctx || document.hidden || ctx.state === "closed") return;
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  }
  function visibility(event) {
    if (!ctx) return;
    if (document.hidden || event?.type === "pagehide") ctx.suspend().catch(() => {});
    else resume();
  }
  function unlock() {
    if (ctx) return resume();
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context || document.hidden) return;
    try {
      ctx = new Context();
    } catch {
      return;
    }
    ctx.onstatechange = () => {
      if (ctx?.state === "running") music.update();
    };
    resume();
    music.attach(ctx);
  }
  function sound(key, pitch = 1) {
    if (!ctx || document.hidden || !prefs.sound || !prefs.soundVolume || ctx.currentTime - last[key] < 0.045)
      return;
    last[key] = ctx.currentTime;
    music.duck(key);
    if (key === "boost" || key === "goal")
      tone(key === "boost" ? 126 : 98, ctx.currentTime, 0.29, prefs.soundVolume * 0.16, "triangle");
    const short = ["wall", "post", "hit"].includes(key);
    // Fit the same two notes inside the score buttons’ 85 ms repeat interval.
    const repeat = key === "repeatPress";
    const notesToPlay = repeat ? notes.press : notes[key];
    const spacing = repeat ? 0.022 : short ? 0.028 : 0.065;
    const length = repeat ? 0.055 : short ? 0.095 : 0.16;
    notesToPlay.forEach((n, i) =>
      tone(
        n * pitch,
        ctx.currentTime + i * spacing,
        length,
        prefs.soundVolume * (short ? 0.05 : 0.062),
        key === "wall" ? "triangle" : "square",
      ),
    );
  }
  return {
    unlock,
    visibility,
    music,
    sound,
    close() {
      music.close();
      if (ctx) {
        ctx.onstatechange = null;
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
