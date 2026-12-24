// Volley targets and the cosmetics they unlock. In simulated
// play, about half of casual, average and skilled players meet goals 1, 2 and 3.
export const targets = [
  [8, 6, 5],
  [11, 8, 6],
  [11, 9, 7],
  [17, 11, 9],
  [17, 11, 9],
  [17, 12, 10],
  [20, 13, 11],
  [25, 15, 11],
  [29, 16, 12],
  [28, 16, 12],
  [32, 19, 13],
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
