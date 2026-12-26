// Type Defense: words fall on the city; type one to lock on and shoot it down.
// Pure game logic in a 100 × 140 world, with the ground at GROUND.
import { seededRandom } from "../../lib/gameLoop";

export const WORLD_W = 100;
export const WORLD_H = 140;
export const GROUND = 128;
export const CITY_HP = 5;
export const MAX_CITY_HP = 8;
export const WAVE_BREAK = 2.5; // seconds between waves
export const FREEZE_TIME = 5;
export const BOSS_EVERY = 5;

const SHORT = "ash ark bay bell bolt bow cap cave cog cove dawn dew dune dusk elk fang fern fig fin fog fox gale gem glow gust hail haze hill hive ice ink isle jade jet keel kelp kite lake lamp lark leaf lime loom lynx mast mist moon moss moth nest nova oak oar orb owl peak pine plum pond quay rain reef ring rook rose rune sail salt sand seal silk snow star sun surf tide toad tusk vale vane vine wasp wave wick wind wing wolf wren yak yew zinc".split(" ");
const MEDIUM = "acorn amber anchor arrow aspen badger beacon birch blaze bramble breeze candle canyon cedar cinder cloud comet copper coral cosmos crater cricket cypress dragon drift ember falcon feather fjord flint forest frost galaxy garnet geyser glacier granite harbor hazel heron horizon island jasper jungle kernel lagoon lantern lichen lotus magnet maple marble meadow meteor mirror nebula nectar orchid otter oyster parrot pebble pepper planet plume prism quartz quiver radar raven ripple rocket saddle salmon shadow signal silver sparrow spiral spruce summit thunder timber tundra tunnel turtle velvet violet voyage walnut willow winter zephyr".split(" ");
const LONG = "albatross asteroid avalanche butterfly carnival cathedral chameleon chocolate compass constellation crescent crystalline daydream dragonfly eclipse evergreen firefly flamingo footprint gemstone glimmering hurricane jellyfish kaleidoscope labyrinth lighthouse marigold midnight moonlight mountain nightfall northern orchestra overgrown peppermint porcupine rainstorm satellite seashell skylight snowflake starlight stingray sunflower telescope thunderbolt tornado treasure twilight underground volcano waterfall whirlpool wildfire windmill".split(" ");
const BOSS = "thunderstorm constellation kaleidoscope electromagnetic extraordinary photosynthesis unbelievable transcontinental microscopically incomprehensible".split(" ");
export const WORDS = { SHORT, MEDIUM, LONG, BOSS };

// Special words do something extra when they are shot down
export const SPECIALS = {
  bomb: { label: "Bomb", color: "#ffd23f", about: "clears every word on screen" },
  freeze: { label: "Freeze", color: "#7fdcff", about: "slows the storm for a few seconds" },
  repair: { label: "Repair", color: "#4dff9e", about: "rebuilds a block of the city" },
};

export function waveSize(wave) {
  return 6 + wave * 2;
}

// How fast words fall on a wave, in world units a second
export function fallSpeed(wave) {
  return Math.min(5 + wave * 0.9, 16);
}

// Which word pool a new word on this wave comes from
export function poolFor(wave, roll) {
  if (wave <= 1) return roll < 0.8 ? SHORT : MEDIUM;
  if (wave <= 3) return roll < 0.45 ? SHORT : roll < 0.9 ? MEDIUM : LONG;
  if (wave <= 6) return roll < 0.25 ? SHORT : roll < 0.7 ? MEDIUM : LONG;
  return roll < 0.15 ? SHORT : roll < 0.55 ? MEDIUM : LONG;
}

export function newGame({ seed = (Math.random() * 2 ** 32) >>> 0 } = {}) {
  const game = {
    rng: seededRandom(seed),
    wave: 0,
    toSpawn: 0,
    spawnClock: 0,
    breakClock: 0.8,
    words: [],
    target: null, // the word being typed
    keys: [], // letters pressed since locking on: { ch, start }, start = could begin a word
    lastHit: null, // the word the latest correct letter went to
    city: CITY_HP,
    score: 0,
    combo: 0,
    bestCombo: 0,
    typed: 0, // correct letters
    mistakes: 0,
    killed: 0,
    freeze: 0,
    time: 0,
    nextId: 1,
    over: false,
    shots: [], // for drawing: { x, y, life }
  };
  return game;
}

function pickText(game, pool) {
  const taken = new Set(game.words.map((w) => w.text[0]));
  const onScreen = new Set(game.words.map((w) => w.text));
  // Prefer words starting with a letter nothing else starts with, so the first key picks one word
  // Never "star" beside "starlight": typing the short one could go to the long one instead
  const clashes = (text) => [...onScreen].some((t) => t.startsWith(text) || text.startsWith(t));
  for (let tries = 0; tries < 12; tries++) {
    const text = pool[Math.floor(game.rng() * pool.length)];
    if (!clashes(text) && (!taken.has(text[0]) || tries > 8)) return text;
  }
  const free = pool.filter((text) => !clashes(text));
  const from = free.length ? free : pool;
  return from[Math.floor(game.rng() * from.length)];
}

// Half a word's width on screen, box included, at the size phones draw it
export const halfWidth = (word) => Math.min(48, (word.text.length * 1.45 + 2) * (word.boss ? 1.25 : 1));

// Whether a new word would cover another one, now or by catching it up on the way down
function covers(word, x, other) {
  if (Math.abs(x - other.x) >= halfWidth(word) + halfWidth(other)) return false;
  const gap = other.y - word.y - 7;
  if (gap <= 0) return true;
  const closing = word.speed - other.speed;
  return closing > 0 && gap / closing < (GROUND - other.y) / other.speed;
}

export function spawnWord(game, { text, special = null, boss = false, x } = {}) {
  const pool = boss ? BOSS : poolFor(game.wave, game.rng());
  const word = {
    id: game.nextId++,
    text: text ?? pickText(game, pool),
    typed: 0,
    x: 0,
    y: -4,
    speed: fallSpeed(game.wave) * (boss ? 0.45 : 0.85 + game.rng() * 0.3),
    special,
    boss,
  };
  // Keep the whole word inside the screen, and clear of the others when there's room
  const half = halfWidth(word);
  let fewest = Infinity;
  for (let tries = 0; x === undefined && tries < 12 && fewest > 0; tries++) {
    const at = half + game.rng() * (WORLD_W - half * 2);
    const covered = game.words.filter((other) => covers(word, at, other)).length;
    if (covered < fewest) {
      fewest = covered;
      word.x = at;
    }
  }
  if (x !== undefined) word.x = x;
  game.words.push(word);
  return word;
}

function startWave(game, events) {
  game.wave++;
  game.toSpawn = waveSize(game.wave);
  game.spawnClock = 0;
  if (game.wave % BOSS_EVERY === 0) spawnWord(game, { boss: true, x: WORLD_W / 2 });
  events.push("wave");
}

function rollSpecial(game) {
  if (game.wave < 2) return null;
  const r = game.rng();
  if (r < 0.04) return "bomb";
  if (r < 0.08) return "freeze";
  if (r < 0.11 && game.city < MAX_CITY_HP) return "repair";
  return null;
}

function destroy(game, word, events) {
  game.words = game.words.filter((w) => w !== word);
  if (game.target === word) game.target = null;
  game.killed++;
  game.combo++;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const mult = 1 + Math.min(game.combo, 20) * 0.1;
  game.score += Math.round(word.text.length * 10 * mult * (word.boss ? 3 : 1));
  events.push(word.boss ? "boss" : "kill");
  if (word.special === "bomb") {
    for (const other of [...game.words]) {
      game.words = game.words.filter((w) => w !== other);
      game.killed++;
      game.score += other.text.length * 5;
    }
    game.target = null;
    events.push("bomb");
  } else if (word.special === "freeze") {
    game.freeze = FREEZE_TIME;
    events.push("freeze");
  } else if (word.special === "repair") {
    game.city = Math.min(MAX_CITY_HP, game.city + 1);
    events.push("repair");
  }
}

// The word the player is really typing, when a letter doesn't fit the locked one: another
// word that starts with the letters just pressed. Covers two words with the same first
// letter, and starting a new word while still locked on to one picked by a slip.
function meantWord(game) {
  for (let i = 0; i < game.keys.length - 1; i++) {
    if (!game.keys[i].start) continue;
    const letters = game.keys.slice(i).map((k) => k.ch).join("");
    const word = game.words
      .filter((w) => w !== game.target && w.text.startsWith(letters))
      .sort((a, b) => b.y - a.y)[0];
    if (word) return { word, from: i };
  }
  return null;
}

// One key press: a letter. Returns events ("hit", "kill", "miss", ...).
export function typeKey(game, key) {
  const events = [];
  if (game.over) return events;
  const ch = key.toLowerCase();
  if (!/^[a-z]$/.test(ch)) return events;
  let word = game.target;
  if (!word) {
    // Lock on to the lowest word whose first letter matches
    const candidates = game.words.filter((w) => w.text[0] === ch).sort((a, b) => b.y - a.y);
    word = candidates[0] ?? null;
    if (word) game.target = word;
    game.keys = [];
  }
  const fits = word?.text[word.typed] === ch;
  if (word) game.keys.push({ ch, start: !fits || !game.keys.length });
  const meant = word && !fits ? meantWord(game) : null;
  if (meant) {
    word.typed = 0;
    word = game.target = meant.word;
    game.keys = game.keys.slice(meant.from);
    game.keys[0].start = true;
    word.typed = game.keys.length - 1; // this key adds the last letter below
  } else if (!fits) {
    game.mistakes++;
    game.combo = 0;
    events.push("miss");
    return events;
  }
  word.typed++;
  game.typed++;
  game.lastHit = word;
  game.shots.push({ x: word.x, y: word.y, life: 0.15 });
  events.push("hit");
  if (word.typed === word.text.length) destroy(game, word, events);
  return events;
}

// Lets go of the word being typed, so a different one can be picked
export function release(game) {
  if (game.target) game.target.typed = 0;
  game.target = null;
}

export function update(game, dt) {
  const events = [];
  if (game.over) return events;
  game.time += dt;
  for (const s of game.shots) s.life -= dt;
  game.shots = game.shots.filter((s) => s.life > 0);
  game.freeze = Math.max(0, game.freeze - dt);
  const pace = game.freeze > 0 ? 0.3 : 1;

  if (game.toSpawn > 0) {
    game.spawnClock -= dt;
    if (game.spawnClock <= 0) {
      spawnWord(game, { special: rollSpecial(game) });
      game.toSpawn--;
      game.spawnClock = Math.max(0.7, 2.4 - game.wave * 0.12);
    }
  } else if (!game.words.length) {
    game.breakClock -= dt;
    if (game.breakClock <= 0) {
      startWave(game, events);
      game.breakClock = WAVE_BREAK;
    }
  }

  for (const word of [...game.words]) {
    word.y += word.speed * pace * dt;
    if (word.y >= GROUND) {
      game.words = game.words.filter((w) => w !== word);
      if (game.target === word) game.target = null;
      game.city -= word.boss ? 3 : 1;
      game.combo = 0;
      events.push("crash");
    }
  }
  if (game.city <= 0) {
    game.city = 0;
    game.over = true;
    events.push("over");
  }
  return events;
}

// Words a minute, counting five letters as a word
export function wpm(game) {
  return game.time > 3 ? Math.round(game.typed / 5 / (game.time / 60)) : 0;
}

export function accuracy(game) {
  const total = game.typed + game.mistakes;
  return total ? Math.round((game.typed / total) * 100) : 100;
}
