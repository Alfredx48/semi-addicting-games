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
export function synth(prefs) {
  let ctx,
    interval,
    beat = 0;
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
    oscillator.start(time);
    oscillator.stop(time + length);
  }
  function unlock() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return;
    }
    if (!window.AudioContext) return;
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    interval = setInterval(() => {
      if (!prefs.music || document.hidden) return;
      const base = [110, 87.31, 130.81, 98][(beat >> 3) % 4],
        note = [2, 3, 4, 6, 4, 3, 4, 5][beat % 8];
      tone(base * note, ctx.currentTime, 0.16, prefs.musicVolume * 0.027, "square");
      if (beat % 2 === 0) tone(base, ctx.currentTime, 0.32, prefs.musicVolume * 0.085, "triangle");
      beat++;
    }, 156);
  }
  function sound(key, pitch = 1) {
    if (!ctx || !prefs.sound || ctx.currentTime - last[key] < 0.045) return;
    last[key] = ctx.currentTime;
    if (key === "boost" || key === "goal")
      tone(key === "boost" ? 126 : 98, ctx.currentTime, 0.29, prefs.soundVolume * 0.16, "triangle");
    const short = ["wall", "post", "hit"].includes(key);
    notes[key].forEach((n, i) =>
      tone(
        n * pitch,
        ctx.currentTime + i * (short ? 0.028 : 0.065),
        short ? 0.095 : 0.16,
        prefs.soundVolume * (short ? 0.05 : 0.062),
        key === "wall" ? "triangle" : "square",
      ),
    );
  }
  return {
    unlock,
    sound,
    close() {
      clearInterval(interval);
      ctx?.close().catch(() => {});
    },
  };
}
