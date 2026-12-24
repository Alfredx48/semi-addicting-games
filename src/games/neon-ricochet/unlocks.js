// Volley targets and the cosmetics they unlock. Targets are the median results
// of 100,000 simulated games: a casual, an average and a skilled player.
export const targets = [
  [8, 6, 5],
  [10, 7, 6],
  [11, 8, 7],
  [15, 9, 7],
  [16, 10, 8],
  [17, 11, 9],
  [19, 12, 10],
  [24, 14, 11],
  [28, 15, 11],
  [28, 16, 12],
  [32, 18, 13],
  [33, 18, 13],
  [34, 19, 14],
  [34, 19, 14],
  [39, 23, 17],
];

// Star 1 unlocks the level's ball, star 2 its aim line, star 3 its flight trail.
export const slots = ["ball", "aim", "trail"];
export const slotNames = { ball: "Ball", aim: "Aim line", trail: "Trail" };

export const starsFor = (index, volleys) =>
  volleys == null ? 0 : targets[index].filter((most) => volleys <= most).length;

// Style 0 is the starter set. Style n comes from level n.
export const isUnlocked = (slot, style, best, all = false) =>
  all || style === 0 || starsFor(style - 1, best[style - 1]) > slots.indexOf(slot);

export function validStyle(saved, best, all = false) {
  const valid = (slot) => {
    const n = saved?.[slot];
    return Number.isInteger(n) && n >= 0 && n <= targets.length && isUnlocked(slot, n, best, all) ? n : 0;
  };
  return { ball: valid("ball"), aim: valid("aim"), trail: valid("trail") };
}

// Stars still possible if the current shot, or the next one, clears the board.
export const starsInReach = (g) => starsFor(g.index, g.shots + (g.phase === "aim" ? 1 : 0));
