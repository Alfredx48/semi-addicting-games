import { menu } from "./scores";

const major = [0, 2, 4, 5, 7, 9, 11],
  minor = [0, 2, 3, 5, 7, 8, 10];
function note(score, degree) {
  const n = degree - 1;
  return score.tonic + (score.major ? major : minor)[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7);
}
function low(n) {
  while (n > 45) n -= 12;
  return n;
}
export function intensity(returns) {
  return returns >= 25 ? 3 : returns >= 15 ? 2 : returns >= 8 ? 1 : 0;
}
// Generate just one beat of sixteenth-note events. The offline renderer and
// the live scheduler use the same score, voicings, swing and mix.
export function arrange(score, beat, level = 0, point = false) {
  const bar = Math.floor(beat / 4),
    block = Math.floor(bar / 8),
    i = bar % 8;
  const { part, changes, melody } = score.sections[block];
  const lounge = score === menu,
    air = part === "break" || part === "dusk",
    build = part === "build",
    peak = part === "return",
    intro = part === "intro",
    half = air || (build && i < 4),
    last = part === "exit" && i === 7;
  const root = changes[i],
    next = changes[i + 1] ?? score.sections[(block + 1) % score.sections.length].changes[0];
  const pitch = (d) => note(score, d);
  const result = [],
    first = (beat % 4) * 4;
  const emit = (voice, midi, at, length, velocity, pan = 0) => {
    const delay = at % 2 ? score.swing : 0;
    result.push({ voice, midi, offset: (at - first + delay) / 4, beats: length / 4, velocity, pan });
  };
  const pattern = (i + (i % 4 === 3 ? block : 0)) % score.kicks.length;
  const groove = score.bassLine[(block + (i % 2) + Number(i === 7)) % score.bassLine.length];
  // Compact inversions keep the top of the pad below the foreground lead.
  const chord = [root, root + (build && i % 2 === 0 ? 3 : 2), root + 4, root + 6]
    .map((d) => {
      let n = pitch(d);
      while (n > 67) n -= 12;
      return n;
    })
    .sort((a, b) => a - b);
  for (let s = first; s < first + 4; s++) {
    // A reverse cymbal bridges the space left by the final bass pickup.
    if (i === 7 && s === 8 && (last || build || intro)) emit("swell", 60, s, 8, 0.64, -0.13);
    if (last && s >= 12) continue;
    const drum = (name, v, pan = 0) => emit(name, 60, s, 1, v * (lounge ? 0.61 : 1), pan);
    const mark = s.toString(16);
    const fill = i === 7 && s >= 10 && !air && !last;
    const kick = half ? s === 0 || (i % 2 && s === 10) : score.kicks[pattern].includes(mark);
    const snare = half ? s === 8 : score.snares[pattern].includes(mark);
    if (kick && !(build && i === 7 && s >= 8)) drum("kick", s === 0 ? 1 : 0.86);
    if (snare && !fill) {
      drum("snare", s === 4 || s === 12 || half ? 0.86 : 0.43);
      if ((!half && s === 12) || (peak && s === 4) || (score.id === "sunset" && s === 4))
        drum("clap", 0.49, 0.14);
    }
    if ((s % 2 === 0 && (!half || s % 4 === 2)) || (s === 15 && i % 2)) {
      const open = s % 4 === 2 && !half && (s === 14 || peak || (score.id === "circuit" && s === 6));
      drum(open ? "open" : "hat", open ? 0.64 : s % 4 === 2 ? 0.82 : 0.5, s % 4 === 2 ? 0.26 : -0.16);
    }
    if (i === 0 && s === 0 && !air) drum("crash", intro ? 0.65 : 0.9);
    if (fill || (build && i >= 6 && s >= 8)) {
      if (s % 2 === 0 || s >= 13 || build)
        drum(
          s >= 13 && !build ? (s === 15 ? "lowTom" : "tom") : "snare",
          0.25 + 0.075 * (s - 10),
          (s - 12) * 0.09,
        );
    } else if (i % 4 === 3 && s === 15 && !half) drum("snare", 0.33, -0.15);
    if (!half && (peak || score.id === "sunset") && s % 4 === 3) drum("shaker", 0.6, -0.35);
    if (level >= 1 && s % 4 === 1) drum("shaker", s % 8 === 1 ? 0.78 : 0.52, 0.33);
    if (level === 3 && s % 8 === 5) drum("tom", 0.38, 0.27);
    if (level === 3 && s === 0) emit("pad", chord[2] + 12, s, 7, 0.42, 0.41);
    const line = half ? "R-----..5--.o..." : groove;
    const bass = line[s],
      fundamental = low(pitch(root));
    if (bass !== "." && bass !== "-") {
      const approach = low(pitch(next));
      const n = {
        R: fundamental,
        o: fundamental + 12,
        5: fundamental + pitch(root + 4) - pitch(root),
        p: approach + (approach > fundamental ? -1 : 1),
      }[bass];
      let len = 1;
      while (line[s + len] === "-") len++;
      emit(
        score.bass,
        n,
        s,
        len - (bass === "p" ? 0.3 : 0.12),
        (bass === "p" ? 0.58 : kick ? 0.78 : 0.98) * (lounge ? 0.76 : 1),
      );
    }
    if (s === 0) {
      chord.forEach((n, j) => {
        if (j === 3 && !lounge && !half && i % 2 === 0) return;
        emit(
          "pad",
          n,
          s,
          half || lounge ? 15 : part === "answer" ? 12 : 8,
          half ? 0.94 : lounge ? 0.8 : 0.58,
          (j % 2 ? 1 : -1) * (0.25 + j * 0.11),
        );
      });
    }
    if (!half && score.stabs.includes(s) && (!intro || i >= 3) && (!lounge || i % 2)) {
      chord
        .slice(1, peak || lounge ? 4 : 3)
        .forEach((n) => emit("stab", n, s, score.id === "sunset" ? 1.8 : 1.2, 0.69, -0.24));
    }
    const index = s / 2,
      cell = melody[i][index];
    if (cell && cell !== "." && cell !== "-") {
      let len = 1;
      while (melody[i][index + len] === "-") len++;
      const n = pitch(parseInt(cell, 16));
      emit(score.lead, n, s, 2 * len - 0.28, half ? 0.72 : s % 4 === 0 ? 1 : 0.87, 0.07);
      if (peak && len > 1) emit("glass", n - 12, s, 2 * len - 0.3, 0.56, -0.22);
    }
    // Answer in the rests. At high intensity switch to a single interlocking
    // line instead of adding three more voices on every note.
    const answering = part === "answer" || part === "variation" || level >= 2;
    if (
      answering &&
      [3, 7, 11, 15].includes(s) &&
      (level >= 2 || melody[i][Math.floor(index)] === "." || (i % 2 === 1 && s > 8))
    ) {
      const tone = chord[[1, 3, 2, 0][Math.floor(s / 4)]];
      emit("bell", tone + (tone < 60 ? 12 : 0), s, 1.7, level >= 2 ? 0.68 : 0.52, 0.44);
    }
    // A short rising run answers the snare fill at the end of a phrase.
    if ((part === "variation" || part === "build") && i === 3 && s >= 12)
      emit("glass", chord[s - 12] + 12, s, 0.94, 0.46, 0.33);
    if ((point || level === 3 || build) && s % 4 === 2) {
      const n = point ? pitch(root + 4) : chord[(i + Math.floor(s / 4)) % 4];
      emit(point ? "tension" : "stab", n, s, point ? 3 : 1.5, point ? 0.64 : 0.5, -0.35);
    }
  }
  return result;
}

// A cadence in D major and a descending B minor reply. Positions in beats.
export function jingle(win) {
  const bpm = win ? 132 : 112;
  const tune = win
    ? [
        [0, 62, 0.4],
        [0.5, 66, 0.4],
        [1, 69, 0.65],
        [1.75, 74, 0.8],
        [3, 73, 0.4],
        [3.5, 76, 0.4],
        [4, 78, 1],
        [5, 76, 0.45],
        [5.5, 73, 0.4],
        [6, 74, 2],
      ]
    : [
        [0, 71, 0.62],
        [0.75, 69, 0.48],
        [1.5, 66, 0.7],
        [2.5, 62, 0.4],
        [3, 64, 0.7],
        [4, 59, 1.4],
      ];
  const changes = win
    ? [
        [50, 57, 62, 66],
        [55, 59, 62, 67],
        [45, 57, 61, 64],
        [50, 57, 62, 66],
      ]
    : [
        [47, 54, 59, 62],
        [43, 55, 59, 62],
        [47, 54, 59, 62],
      ];
  const events = [];
  const push = (voice, midi, at, len, velocity, pan = 0) =>
    events.push({ voice, midi, offset: at, beats: len, velocity, pan });
  for (const [at, n, len] of tune) push(win ? "brass" : "glass", n, at, len, 0.88);
  changes.forEach(([bass, ...chord], i) => {
    push("round", bass, i * 2, 1.6, 0.85);
    chord.forEach((n, j) => push("pad", n, i * 2, 1.6, 0.86, (j - 1) * 0.38));
    push("kick", 60, i * 2, 1, win ? 0.93 : 0.58);
    if (win) push(i === 3 ? "crash" : "snare", 60, i === 3 ? 6 : i * 2 + 1, 1, 0.7);
  });
  return { bpm, events, seconds: win ? 4.2 : 3.45 };
}
