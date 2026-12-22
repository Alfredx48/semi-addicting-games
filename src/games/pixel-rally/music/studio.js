// A small, shared bank of periodic stereo waves and synthesized drum hits.
// Integer cycles per buffer make the detuned layers loop without a seam.
const instruments = {
  // level, attack, decay, sustain, release, cutoff, harmonic strengths
  round: [0.22, 0.005, 0.12, 0.67, 0.065, 590, [1, 0.52, 0.22, 0.09, 0.08]],
  drive: [0.215, 0.004, 0.08, 0.76, 0.047, 900, [1, 0.56, 0.38, 0.22, 0.13, 0.08, 0.1, 0.05]],
  rubber: [0.21, 0.003, 0.075, 0.59, 0.045, 1150, [1, 0.45, 0.5, 0.12, 0.23, 0.05, 0.09]],
  grit: [0.2, 0.003, 0.085, 0.74, 0.048, 1080, [1, 0.73, 0.47, 0.32, 0.26, 0.18, 0.19, 0.11, 0.09]],
  pad: [0.072, 0.13, 0.38, 0.7, 0.39, 1380, [1, 0.35, 0.19, 0.16, 0.08, 0.06]],
  stab: [0.077, 0.009, 0.085, 0.29, 0.104, 2100, [1, 0.52, 0.27, 0.19, 0.16, 0.095, 0.06]],
  glass: [0.149, 0.012, 0.27, 0.41, 0.32, 3600, [1, 0.35, 0.11, 0.04, 0.16, 0.03, 0.09]],
  sun: [0.156, 0.018, 0.16, 0.69, 0.134, 2850, [1, 0.62, 0.35, 0.24, 0.16, 0.12, 0.09, 0.055]],
  pulse: [0.145, 0.009, 0.094, 0.53, 0.115, 3150, [1, 0.24, 0.46, 0.2, 0.08, 0.15, 0.06]],
  mallet: [0.175, 0.005, 0.21, 0.29, 0.17, 3500, [1, 0.51, 0.14, 0.12, 0.025, 0.13, 0.05]],
  brass: [0.155, 0.024, 0.18, 0.63, 0.152, 2550, [1, 0.78, 0.44, 0.23, 0.11, 0.09, 0.08]],
  bell: [0.087, 0.006, 0.13, 0.23, 0.16, 3450, [1, 0.17, 0.31, 0.02, 0.12]],
  tension: [0.081, 0.065, 0.12, 0.58, 0.14, 1450, [1, 0.56, 0.21, 0.32, 0.23, 0.08]],
};
const basses = new Set(["round", "drive", "rubber", "grit"]);
const leads = new Set(["glass", "sun", "pulse", "mallet", "brass"]);
const percussion = {
  swell: 1,
  kick: 0.42,
  snare: 0.29,
  clap: 0.29,
  hat: 0.08,
  open: 0.34,
  crash: 1.65,
  shaker: 0.11,
  tom: 0.32,
  lowTom: 0.38,
};
const tau = 2 * Math.PI;
function drum(ctx, id) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(percussion[id] * rate), rate);
  const data = buffer.getChannelData(0);
  let seed = 1729,
    slow = 0,
    fast = 0,
    phase = 0;
  const smoothing = (hz) => 1 - Math.exp((-tau * hz) / rate);
  const lo = smoothing(id === "snare" ? 1100 : id === "clap" ? 720 : 5300);
  const hi = smoothing(id === "clap" ? 5200 : 10500);
  for (let j = 0; j < data.length; j++) {
    const t = j / rate;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    slow += lo * (noise - slow);
    fast += hi * (noise - fast);
    const air = fast - slow;
    let v;
    if (id === "kick") {
      phase += (tau * (51 + 118 * Math.exp(-t * 36) + 143 * Math.exp(-t * 199))) / rate;
      v = 0.49 * Math.tanh(1.55 * Math.sin(phase)) * Math.exp(-t * 10) + 0.12 * noise * Math.exp(-t * 490);
    } else if (id === "swell") {
      v = (0.34 * air + 0.08 * slow) * t * t;
    } else if (id === "snare") {
      phase += (tau * (184 + 65 * Math.exp(-t * 45))) / rate;
      v = 0.19 * Math.sin(phase) * Math.exp(-t * 27) + air * 0.47 * Math.exp(-t * 15);
    } else if (id === "clap") {
      const age = t < 0.034 ? t % 0.011 : t - 0.033;
      v = 0.55 * air * Math.exp(-age * (t < 0.034 ? 220 : 15));
    } else if (id === "tom" || id === "lowTom") {
      phase += (tau * ((id === "tom" ? 149 : 103) + 92 * Math.exp(-t * 35))) / rate;
      v = 0.3 * Math.sin(phase) * Math.exp(-t * 14) + 0.09 * noise * Math.exp(-t * 74);
    } else {
      const metal = (Math.sin(5471 * tau * t) + Math.sin(6637 * tau * t) + Math.sin(8411 * tau * t)) * 0.013;
      v = (0.39 * air + metal) * Math.exp(-t * { hat: 67, open: 13, crash: 3.5, shaker: 37 }[id]);
      if (id === "shaker") v *= Math.min(1, t * 50);
    }
    data[j] = v * Math.min(1, t * 1900, (data.length - j) / 90);
  }
  return buffer;
}
function wave(ctx, id) {
  const harmonics = instruments[id][6],
    bass = basses.has(id);
  const base = bass ? 55 : 220;
  const buffer = ctx.createBuffer(bass ? 1 : 2, ctx.sampleRate, ctx.sampleRate);
  const norm = Math.sqrt(harmonics.reduce((sum, x) => sum + x * x, 0));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    const side = ch ? 1 : -1;
    // Synthesize one period, then resample the center and detuned oscillators.
    const table = new Float32Array(2048);
    for (let i = 0; i < table.length; i++)
      for (let k = 0; k < harmonics.length; k++)
        table[i] += (harmonics[k] * Math.sin((tau * (k + 1) * i) / table.length + 0.4 * k * k)) / norm;
    for (let i = 0; i < data.length; i++) {
      const t = (i * table.length) / data.length;
      const center = table[Math.floor(t * base) & 2047];
      const width = id === "pad" ? 0.43 : 0.23;
      data[i] = bass
        ? center
        : center * (1 - width) + width * table[Math.floor(t * (base + side) + (ch ? 117 : 0)) & 2047];
    }
  }
  return { buffer, base };
}
export function gain(ctx, value = 1) {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}
function filter(ctx, type, freq) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = 0.68;
  return f;
}
export function studio(ctx) {
  const bank = new Map();
  const master = gain(ctx),
    duck = gain(ctx);
  const compressor = ctx.createDynamicsCompressor();
  for (const [k, v] of Object.entries({ threshold: -13, knee: 9, ratio: 4, attack: 0.004, release: 0.16 }))
    compressor[k].value = v;
  const high = filter(ctx, "highpass", 31),
    low = filter(ctx, "lowpass", 11800);
  high.connect(low).connect(compressor).connect(duck).connect(master).connect(ctx.destination);
  // Short stereo room with no external impulse file. A dark repeat gives
  // lead notes space without washing out paddle sounds.
  const room = ctx.createConvolver(),
    echo = ctx.createDelay(1),
    send = gain(ctx, 0.18),
    feedback = gain(ctx, 0.24);
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.63), ctx.sampleRate);
  let seed = 4321;
  for (let ch = 0; ch < 2; ch++) {
    let smooth = 0;
    const data = impulse.getChannelData(ch);
    for (let j = 0; j < data.length; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      smooth += 0.42 * (seed / 2147483648 - 1 - smooth);
      data[j] = smooth * (1 - j / data.length) ** 3;
    }
  }
  room.buffer = impulse;
  room.connect(gain(ctx, 0.21)).connect(high);
  echo.delayTime.value = 0.305;
  echo.connect(filter(ctx, "lowpass", 2900)).connect(feedback);
  feedback.connect(echo);
  feedback.connect(high);
  send.connect(room);
  const sources = new Map();
  function channel() {
    const dry = gain(ctx),
      wet = gain(ctx),
      delayed = gain(ctx);
    dry.connect(high);
    wet.connect(send);
    delayed.connect(echo);
    const bus = { dry, wet, delayed };
    sources.set(bus, new Set());
    return bus;
  }
  function dispose(bus) {
    for (const source of sources.get(bus) ?? []) {
      source.stop();
      source.disconnect();
    }
    sources.delete(bus);
    for (const n of Object.values(bus)) n.disconnect();
  }
  function play(bus, event, origin, bpm, scale = 1) {
    const { voice: id, midi, beats, offset, pan, velocity } = event;
    const time = origin + (offset * 60) / bpm;
    const source = ctx.createBufferSource(),
      env = gain(ctx);
    const active = sources.get(bus);
    active.add(source);
    let end,
      tail = env;
    const patch = instruments[id];
    if (patch) {
      const [vol, a, d, s, r, cutoff] = patch;
      if (!bank.has(id)) bank.set(id, wave(ctx, id));
      const { buffer, base } = bank.get(id);
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = (440 * 2 ** ((midi - 69) / 12)) / base;
      const duration = (beats * 60) / bpm,
        attack = Math.min(a, duration * 0.42),
        decay = Math.min(d, duration - attack);
      const peak = vol * velocity * scale;
      env.gain.setValueAtTime(0, time);
      env.gain.linearRampToValueAtTime(peak, time + attack);
      env.gain.exponentialRampToValueAtTime(peak * s, time + attack + decay);
      env.gain.setValueAtTime(peak * s, time + duration);
      env.gain.exponentialRampToValueAtTime(0.00001, time + duration + r);
      const tone = filter(ctx, "lowpass", cutoff);
      tone.frequency.setValueAtTime(cutoff, time);
      tone.frequency.exponentialRampToValueAtTime(cutoff * (base === 55 ? 0.34 : 0.68), time + duration);
      source.connect(tone).connect(env);
      end = time + duration + r + 0.002;
    } else {
      if (!bank.has(id)) bank.set(id, drum(ctx, id));
      source.buffer = bank.get(id);
      if (id === "swell") source.playbackRate.value = bpm / (60 * beats);
      env.gain.value = velocity * scale;
      source.connect(env);
      end = time + source.buffer.duration / source.playbackRate.value;
    }
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      tail = env.connect(p);
    }
    tail.connect(bus.dry);
    if (id === "snare" || id === "clap" || (patch && !basses.has(id))) tail.connect(bus.wet);
    if (leads.has(id)) tail.connect(bus.delayed);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      env.disconnect();
      tail.disconnect();
    };
    source.start(time);
    source.stop(end);
  }
  return { master, duck, channel, dispose, play };
}
