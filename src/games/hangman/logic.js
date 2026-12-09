export const MAX_WRONG = 6;

export const CATEGORIES = {
  classic: {
    label: "Classic 2022",
    words: [
      "application", "programming", "interface", "wizard", "librarian", "granite", "trampoline",
      "garage", "retraction", "reminiscing", "rattling", "summon", "jumping", "entangle", "euphoric",
      "caramel", "dreaming", "responsible", "raspberry", "lemonade", "classified", "rabbit",
      "repeating", "mentioned", "provide", "established", "democracy", "renting", "liberty",
      "construction", "trembling", "salmon", "laughter", "serpentine", "retirement", "attraction", "rebel",
    ],
  },
  animals: {
    label: "Animals",
    words: [
      "armadillo", "platypus", "flamingo", "porcupine", "chameleon", "kangaroo", "octopus", "narwhal",
      "hedgehog", "pelican", "salamander", "wolverine", "jellyfish", "chinchilla", "tortoise", "meerkat",
    ],
  },
  food: {
    label: "Snacks",
    words: [
      "pretzel", "quesadilla", "pancake", "burrito", "dumpling", "nachos", "popcorn", "cheesecake",
      "spaghetti", "waffle", "croissant", "milkshake", "pepperoni", "guacamole", "cinnamon", "brownie",
    ],
  },
  computer: {
    label: "Computer Lab",
    words: [
      "keyboard", "joystick", "download", "screensaver", "pixel", "browser", "dialup", "highscore",
      "cartridge", "password", "desktop", "firewall", "bookmark", "printer", "webcam", "loading",
    ],
  },
};

export const ALL_WORDS = Object.values(CATEGORIES).flatMap((c) => c.words);

export function pickWord(category, rng = Math.random, avoid) {
  const words = CATEGORIES[category]?.words ?? ALL_WORDS;
  let word;
  do word = words[Math.floor(rng() * words.length)];
  while (words.length > 1 && word === avoid);
  return word;
}

// Day number in local time, so the daily word flips at the player's midnight.
export const dayNumber = (date = new Date()) =>
  Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);

export function dailyWord(date = new Date()) {
  // Multiply by a large prime so consecutive days aren't neighbouring words.
  return ALL_WORDS[(dayNumber(date) * 7919) % ALL_WORDS.length];
}

export const wrongGuesses = (word, guessed) => guessed.filter((l) => !word.includes(l));

export function gameStatus(word, guessed) {
  if (wrongGuesses(word, guessed).length >= MAX_WRONG) return "lose";
  return [...word].every((l) => guessed.includes(l)) ? "win" : "playing";
}
