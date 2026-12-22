import { menu, tracks } from "./scores";
import { arrange, intensity, jingle } from "./arrange";
import { studio } from "./studio";

const lookAhead = 0.14;
const intervalMs = 40;

// Shuffle only the music deck. Drawing a song must not advance gameplay RNG.
function random() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}
export function playlist(prefs, roll = random) {
  let bag = [],
    history = [],
    cursor = -1,
    shuffle;
  function draw(first = false) {
    if (shuffle !== prefs.shuffle) {
      bag = [];
      shuffle = prefs.shuffle;
    }
    const last = history[cursor];
    if (bag.length === 1 && bag[0] === last) bag = [];
    if (!bag.length) {
      bag = tracks.slice();
      if (shuffle !== false) {
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(roll() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      } else if (last) {
        const n = (tracks.indexOf(last) + 1) % tracks.length;
        bag.push(...bag.splice(0, n));
      }
    }
    if (bag[0] === last) bag.push(bag.shift());
    const wanted = first ? bag.findIndex((t) => t.id === prefs.preferred && t !== last) : -1;
    if (wanted > 0 && shuffle === false) bag.push(...bag.splice(0, wanted));
    const [song] = bag.splice(wanted < 0 || shuffle === false ? 0 : wanted, 1);
    history.splice(cursor + 1, Infinity, song);
    if (history.length > 16) history.shift();
    cursor = history.length - 1;
    return song;
  }
  return {
    start: () => draw(true),
    next: () => (cursor + 1 < history.length ? history[++cursor] : draw()),
    previous() {
      if (cursor > 0) return history[--cursor];
      const prev = tracks[(tracks.indexOf(history[0]) + tracks.length - 1) % tracks.length];
      bag = bag.filter((t) => t !== prev);
      history.unshift(prev);
      if (history.length > 16) history.pop();
      return prev;
    },
  };
}
export function ramp(param, value, time, duration) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(time);
  else {
    const current = param.value;
    param.cancelScheduledValues(time);
    param.setValueAtTime(current, time);
  }
  param.linearRampToValueAtTime(value, time + duration);
}
export function player(prefs, changed, deck = playlist(prefs)) {
  let ctx,
    mix,
    timer,
    bus,
    fading,
    retireAt,
    game,
    screen = "home",
    current = menu,
    preview = null;
  let beat = 0,
    epoch = 0,
    level = 0,
    point = false,
    baseReturns = 0,
    result = null,
    lastDuck = -1,
    volume = -1;
  const song = () => preview ?? current;
  function volumeTarget() {
    const focus = preview
      ? 1
      : screen === "results" && !result
        ? 0.48
        : game && screen !== "play" && !result
          ? 0.58
          : 1;
    return prefs.music ? focus * prefs.musicVolume * 0.42 : 0;
  }
  function fadeOut(at, seconds) {
    if (fading) {
      mix.dispose(fading);
      fading = null;
    }
    if (!bus) return;
    fading = bus;
    bus = null;
    for (const node of Object.values(fading)) ramp(node.gain, 0, at, seconds);
    retireAt = at + seconds + 0.01;
  }
  function startBus(at, seconds) {
    bus = mix.channel();
    for (const node of Object.values(bus)) {
      node.gain.setValueAtTime(0, at);
      node.gain.linearRampToValueAtTime(1, at + seconds);
    }
  }
  function change(seconds = 0.45) {
    if (bus) fadeOut(ctx.currentTime, seconds);
    update();
    changed();
  }
  function schedule() {
    if (!ctx || document.hidden || ctx.state !== "running" || !volumeTarget()) return;
    const now = ctx.currentTime;
    if (fading && now >= retireAt) {
      mix.dispose(fading);
      fading = null;
    }
    if (result) {
      if (!bus) {
        startBus(now, 0.1);
        const cue = jingle(result.win);
        const start = now + 0.52;
        for (const event of cue.events) mix.play(bus, event, start, cue.bpm);
        result.end = start + cue.seconds;
      }
      if (now < result.end) return;
      result = null;
      beat = 0;
      fadeOut(now, 0.32);
      update();
      return;
    }
    const score = song(),
      period = 60 / score.bpm;
    if (!bus) {
      startBus(now, fading ? Math.max(0.08, retireAt - now) : 0.16);
      epoch = now + 0.05 - beat * period;
    }
    // Absolute beat numbers avoid drift. After a main-thread stall skip
    // missed notes instead of emitting a burst of stale percussion.
    beat = Math.max(beat, Math.ceil((now - epoch) / period));
    while (epoch + beat * period < now + lookAhead) {
      const at = epoch + beat * period;
      if (beat >= score.sections.length * 32) {
        if (preview || score === menu) {
          beat = 0;
          epoch = at;
          continue;
        }
        current = deck.next();
        beat = 0;
        fadeOut(at, 0.28);
        startBus(at, 0.28);
        epoch = at;
        changed();
        schedule();
        return;
      }
      const active = !preview && score !== menu;
      const tier = active ? level : 0,
        tension = active && point;
      const trim = 1 - tier * 0.032 - (tension ? 0.04 : 0);
      for (const event of arrange(score, beat, tier, tension)) mix.play(bus, event, at, score.bpm, trim);
      beat++;
    }
  }
  function stopScheduling() {
    clearInterval(timer);
    timer = null;
    if (bus) mix.dispose(bus);
    if (fading) mix.dispose(fading);
    bus = fading = null;
  }
  let muteTimeout;
  function update() {
    if (!ctx) return;
    clearTimeout(muteTimeout);
    const target = volumeTarget();
    if (!mix && target) {
      mix = studio(ctx);
      mix.master.gain.value = 0;
    }
    if (!mix) {
      result = null;
      return;
    }
    if (volume !== target) {
      ramp(mix.master.gain, target, ctx.currentTime, target ? 0.14 : 0.035);
      volume = target;
    }
    if (!target) {
      result = null;
      clearInterval(timer);
      timer = null;
      if (bus || fading) muteTimeout = setTimeout(stopScheduling, 55);
      return;
    }
    if (!timer) timer = setInterval(schedule, intervalMs);
    schedule();
  }
  function scene(next, match, won) {
    const newGame = match && match !== game;
    const leaving = !match && game;
    const ended = next === "results" && screen !== "results";
    const stopPreview = preview && next !== "settings";
    screen = next;
    game = match;
    if (stopPreview) {
      preview = null;
      beat = savedBeat;
    }
    if (newGame || leaving || ended) {
      current = match && !ended ? deck.start() : menu;
      level = baseReturns = beat = 0;
      point = false;
      result = ended && volumeTarget() ? { win: won } : null;
      change(ended ? 0.18 : 0.52);
    } else if (stopPreview) change();
    else update();
  }
  function follow(g) {
    if (g.phase === "count") {
      baseReturns = g.totals[0].returns + g.totals[1].returns;
    }
    const returns = g.guest ? g.totals[0].returns + g.totals[1].returns - baseReturns : g.hits;
    level = g.phase === "play" ? intensity(returns) : 0;
    point =
      (g.phase === "play" || g.phase === "count") &&
      (g.score[0] === g.target - 1 || g.score[1] === g.target - 1);
  }
  function duck(key) {
    if (!mix || !volumeTarget()) return;
    const now = ctx.currentTime,
      goal = key === "goal";
    if (!goal && now - lastDuck < 0.32) return;
    const amount = { goal: 0.28, boost: 0.63, hit: 0.75, item: 0.83, rare: 0.77 }[key];
    if (!amount) return;
    lastDuck = now;
    const p = mix.duck.gain;
    ramp(p, amount, now, 0.018);
    p.setValueAtTime(amount, now + (goal ? 0.32 : 0.06));
    p.linearRampToValueAtTime(1, now + (goal ? 0.93 : 0.27));
  }
  let savedBeat = 0;
  return {
    attach(context) {
      ctx = context;
      update();
    },
    update,
    scene,
    follow,
    duck,
    track: () => song(),
    previewing: () => !!preview,
    skip(direction) {
      current = direction < 0 ? deck.previous() : deck.next();
      beat = 0;
      change(0.32);
    },
    preview() {
      if (preview) {
        preview = null;
        beat = savedBeat;
      } else {
        savedBeat = beat;
        preview = tracks.find((t) => t.id === prefs.preferred) ?? tracks[0];
        beat = 0;
      }
      change(0.3);
    },
    close() {
      clearTimeout(muteTimeout);
      stopScheduling();
      ctx = mix = null;
      volume = -1;
    },
  };
}
