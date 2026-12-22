export const C = {
  step: 1 / 120,
  width: 1000,
  height: 500,
  top: 0.86,
  goal: 85,
  paddle: 55,
  depth: 9,
  rearGap: 4,
  escapeY: 0.42,
  inset: 65,
  radius: 14,
  speed: 490,
  paddleSpeed: 1250,
  celebration: 0.55,
  replaySeconds: 3.5,
  replayRate: 0.5,
  replayHold: 0.35,
  max: 1580,
  minX: 0.16,
  angle: (80 * Math.PI) / 180,
  growth: 1.05,
  window: 0.12,
  cooldown: 0.65,
  boost: 1.5,
  stretch: 2,
  maxBalls: 14,
  maxQueue: 2,
  maxEffects: 4,
  waveSeconds: 6.5,
  waveFade: 0.125,
  waveMin: 2,
  pickupLimit: 13,
  placementAttempts: 64,
  spacing: 103,
  ballClearance: 70,
  lookAhead: 0.21,
  shrinkSeconds: 5,
  shrinkRatio: 0.54,
  shrinkEase: 0.18,
  stickyWindow: 4,
  stickyDelay: 0.6,
  stickyHold: 3,
  comboStep: 0.025,
  comboLimit: 0.2,
  recovery: 1.6,
};
export const levels = ["Easy", "Normal", "Hard", "Expert"];
export const ai = [
  // reaction, speed, prediction error, boost chance, mistake chance
  [0.34, 270, 80, 0.03, 0.25],
  [0.23, 400, 52, 0.14, 0.16],
  [0.16, 515, 30, 0.28, 0.09],
  [0.1, 640, 17, 0.43, 0.04],
];
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const random = (n = 1) => Math.random() * n;
export const colors = ["#19f5ff", "#ff427e"];

// Independent per-wave inclusion probabilities for the unrestricted pool.
export const chances = {
  boom: 0.3,
  cloud: 0.35,
  corner: 0.29,
  curve: 0.38,
  fake: 0.33,
  fire: 0.42,
  flash: 0.38,
  ice: 0.34,
  big: 0.36,
  rush: 0.33,
  zig: 0.26,
  dark: 0.24,
  long: 0.1,
  magnet: 0.005,
  mega: 0.005,
  moving: 0.31,
  shrink: 0.34,
  power: 0.26,
  shield: 0.38,
  arm: 0.06,
  rocket: 0.28,
  sticky: 0.38,
  stun: 0.28,
  swarm: 0.1,
  tiny: 0.3,
  slow: 0.36,
  swords: 0.06,
  split: 0.15,
};
export const rarity = (chance) =>
  chance < 0.01
    ? "Legendary"
    : chance < 0.1
      ? "Epic"
      : chance < 0.2
        ? "Rare"
        : chance < 0.3
          ? "Uncommon"
          : "Common";
export const comboBonus = (n) => clamp((n - 1) * C.comboStep, 0, C.comboLimit);
